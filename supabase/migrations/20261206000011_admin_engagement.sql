-- =============================================================================
-- GymOS · 0011 · Admin engagement tooling
--   * Guards so challenge/participant/reward management can't bypass business rules.
--   * Manual group challenges complete (and award points) when staff reach the target.
--   * gym_analytics(): read model for the admin analytics page.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Challenges: completion is system-owned; metric/scope are fixed once people joined.
-- -----------------------------------------------------------------------------
create or replace function private.guard_challenge_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.completed_at := null;
    return new;
  end if;
  if new.completed_at is distinct from old.completed_at then
    raise exception 'Challenge completion is tracked automatically' using errcode = 'P0001';
  end if;
  if (new.metric is distinct from old.metric or new.scope is distinct from old.scope)
     and exists (select 1 from public.challenge_participants where challenge_id = old.id) then
    raise exception 'The goal type can''t change after members have joined' using errcode = 'P0001';
  end if;
  if new.created_by is distinct from old.created_by then
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;
create trigger challenges_guard before insert or update on public.challenges
  for each row execute function private.guard_challenge_write();

-- Staff may only move progress, and only on manually tracked challenges.
create or replace function private.guard_participant_update()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_metric text;
begin
  if private.is_privileged() then
    return new;
  end if;
  if new.gym_id is distinct from old.gym_id or new.challenge_id is distinct from old.challenge_id
     or new.member_id is distinct from old.member_id or new.completed_at is distinct from old.completed_at
     or new.joined_at is distinct from old.joined_at then
    raise exception 'Only progress can be updated' using errcode = 'P0001';
  end if;
  select metric into v_metric from public.challenges where id = new.challenge_id;
  if new.progress is distinct from old.progress and v_metric <> 'manual' then
    raise exception 'Progress for this challenge is tracked automatically' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger challenge_participants_guard before update on public.challenge_participants
  for each row execute function private.guard_participant_update();

-- Manual challenges: individual and group completion, with notifications.
create or replace function private.after_participant_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c       public.challenges;
  v_total integer;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.metric <> 'manual' then
    return null;
  end if;

  if c.scope = 'individual' then
    if new.progress >= c.target_value and old.completed_at is null then
      update public.challenge_participants set completed_at = now() where id = new.id and completed_at is null;
      perform private.award_points(new.gym_id, new.member_id, 'challenge_completed',
                                   'challenge:' || c.id || ':' || new.member_id, c.id, nullif(c.points_reward, 0));
      insert into public.notifications (gym_id, user_id, type, title, body)
      values (new.gym_id, new.member_id, 'challenge_completed', 'Challenge completed', 'You completed "' || c.title || '".');
    end if;
  elsif c.completed_at is null then
    select coalesce(sum(progress), 0) into v_total from public.challenge_participants where challenge_id = c.id;
    if v_total >= c.target_value then
      update public.challenges set completed_at = now() where id = c.id;
      update public.challenge_participants set completed_at = now() where challenge_id = c.id and completed_at is null;
      perform private.award_points(c.gym_id, cp.member_id, 'challenge_completed', 'challenge:' || c.id || ':' || cp.member_id, c.id, nullif(c.points_reward, 0))
         from public.challenge_participants cp where cp.challenge_id = c.id;
      insert into public.notifications (gym_id, user_id, type, title, body)
      select c.gym_id, cp.member_id, 'challenge_completed', 'Group challenge completed', 'Your gym completed "' || c.title || '".'
        from public.challenge_participants cp where cp.challenge_id = c.id;
    end if;
  end if;
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Rewards: deleting one would cascade-delete redemptions without refunds.
-- -----------------------------------------------------------------------------
create or replace function private.guard_reward_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_privileged() then
    return old;
  end if;
  if exists (select 1 from public.reward_redemptions where reward_id = old.id) then
    raise exception 'This reward has redemptions. Archive it instead of deleting it.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger rewards_guard_delete before delete on public.rewards
  for each row execute function private.guard_reward_delete();

-- -----------------------------------------------------------------------------
-- Analytics read model (same access rule as gym_overview).
-- Every figure is a plain count over recorded activity; no estimates or predictions.
-- -----------------------------------------------------------------------------
create or replace function public.gym_analytics(p_gym uuid, p_days integer default 90)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_days  integer := greatest(7, least(coalesce(p_days, 90), 365));
  v_today date;
  v_from  date;
  v_tz    text;
begin
  if not (private.has_permission(p_gym, 'analytics.view') or private.has_permission(p_gym, 'members.manage')) then
    raise exception 'You do not have access to analytics' using errcode = '42501';
  end if;
  v_today := private.gym_today(p_gym);
  v_from := v_today - (v_days - 1);
  select timezone into v_tz from public.gyms where id = p_gym;

  return jsonb_build_object(
    'days', v_days,
    'from', v_from,
    'to', v_today,
    'visits', (select count(*) from public.attendance_records where gym_id = p_gym and local_date >= v_from),
    'unique_visitors', (select count(distinct member_id) from public.attendance_records where gym_id = p_gym and local_date >= v_from),
    'workouts', (select count(*) from public.workout_sessions where gym_id = p_gym and status = 'completed'
                   and (completed_at at time zone v_tz)::date >= v_from),
    'new_members', (select count(*) from public.gym_memberships where gym_id = p_gym and role = 'member'
                      and (joined_at at time zone v_tz)::date >= v_from),
    'by_weekday', (
      select jsonb_agg(jsonb_build_object('dow', d, 'visits',
               (select count(*) from public.attendance_records a
                 where a.gym_id = p_gym and a.local_date >= v_from and extract(isodow from a.local_date) = d)) order by d)
        from generate_series(1, 7) d),
    'by_hour', (
      select jsonb_agg(jsonb_build_object('hour', h, 'visits',
               (select count(*) from public.attendance_records a
                 where a.gym_id = p_gym and a.local_date >= v_from
                   and extract(hour from a.checked_in_at at time zone v_tz) = h)) order by h)
        from generate_series(0, 23) h),
    'weekly', (
      select jsonb_agg(jsonb_build_object(
               'week', w::date,
               'visits', (select count(*) from public.attendance_records a where a.gym_id = p_gym and a.local_date between w::date and w::date + 6),
               'visitors', (select count(distinct a.member_id) from public.attendance_records a where a.gym_id = p_gym and a.local_date between w::date and w::date + 6),
               'workouts', (select count(*) from public.workout_sessions s where s.gym_id = p_gym and s.status = 'completed'
                              and (s.completed_at at time zone v_tz)::date between w::date and w::date + 6))
             order by w)
        from generate_series(date_trunc('week', v_today)::date - 7 * 11, date_trunc('week', v_today)::date, interval '7 days') w),
    'points', jsonb_build_object(
      'earned', (select coalesce(sum(amount), 0) from public.points_transactions
                  where gym_id = p_gym and amount > 0 and event_type not in ('reward_refund', 'manual_adjustment')
                    and (created_at at time zone v_tz)::date >= v_from),
      'adjusted', (select coalesce(sum(amount), 0) from public.points_transactions
                    where gym_id = p_gym and event_type = 'manual_adjustment' and (created_at at time zone v_tz)::date >= v_from),
      'spent', (select coalesce(-sum(amount), 0) from public.points_transactions
                 where gym_id = p_gym and event_type in ('reward_redemption', 'reward_refund') and (created_at at time zone v_tz)::date >= v_from)
    ),
    'redemptions', (
      select jsonb_build_object(
               'pending', count(*) filter (where status = 'pending'),
               'approved', count(*) filter (where status = 'approved'),
               'fulfilled', count(*) filter (where status = 'fulfilled'),
               'rejected', count(*) filter (where status = 'rejected'))
        from public.reward_redemptions where gym_id = p_gym and (created_at at time zone v_tz)::date >= v_from),
    'challenges', jsonb_build_object(
      'running', (select count(*) from public.challenges where gym_id = p_gym and is_published and starts_on <= v_today and ends_on >= v_today),
      'joins', (select count(*) from public.challenge_participants
                 where gym_id = p_gym and (joined_at at time zone v_tz)::date >= v_from),
      'completions', (select count(*) from public.challenge_participants
                       where gym_id = p_gym and completed_at is not null and (completed_at at time zone v_tz)::date >= v_from)
    ),
    'top_visitors', (
      select coalesce(jsonb_agg(t order by t.visits desc, t.full_name), '[]'::jsonb) from (
        select a.member_id, p.full_name, p.avatar_url, count(*) as visits
          from public.attendance_records a
          join public.profiles p on p.id = a.member_id
         where a.gym_id = p_gym and a.local_date >= v_from
         group by a.member_id, p.full_name, p.avatar_url
         order by count(*) desc, p.full_name
         limit 10) t)
  );
end;
$$;

revoke execute on function public.gym_analytics(uuid, integer) from public, anon;
grant execute on function public.gym_analytics(uuid, integer) to authenticated, service_role;
-- Trigger functions need no EXECUTE grant to fire; keep them uncallable directly.
revoke execute on function private.guard_challenge_write(), private.guard_participant_update(), private.guard_reward_delete() from public;
