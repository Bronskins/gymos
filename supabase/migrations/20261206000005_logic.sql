-- =============================================================================
-- GymOS · 0005 · Business logic
-- Triggers (guards, derived fields, points, challenges, audit) and RPC functions.
--
-- Conventions
--   * User-facing errors use SQLSTATE P0001 with a human-readable message.
--   * Authorization errors use SQLSTATE 42501.
--   * Guard triggers are SECURITY INVOKER so private.is_privileged() sees the real caller.
--   * Functions that write protected tables (ledger, attendance via QR) are SECURITY DEFINER
--     and re-check authorization themselves.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Auth -> profiles
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
                                split_part(coalesce(new.email, ''), '@', 1)), 120));
  insert into public.profile_details (user_id, email) values (new.id, new.email);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profile_details set email = new.email where user_id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function private.sync_user_email();

-- -----------------------------------------------------------------------------
-- Audit
-- -----------------------------------------------------------------------------
create or replace function private.log_audit(p_gym uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_gym, (select auth.uid()), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row     jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_gym     uuid  := case when tg_table_name = 'gyms' then (v_row ->> 'id')::uuid else (v_row ->> 'gym_id')::uuid end;
  v_changes jsonb := '{}'::jsonb;
begin
  -- During a cascading gym delete the gym row is already gone: nothing to audit against.
  if v_gym is not null and not exists (select 1 from public.gyms where id = v_gym) then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into v_changes
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key <> 'updated_at';
    if v_changes is null then
      return null;
    end if;
  end if;
  insert into public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_gym, (select auth.uid()), lower(tg_op), tg_table_name,
          coalesce((v_row ->> 'id')::uuid, v_gym), v_changes);
  return null;
end;
$$;

create trigger gyms_audit after update on public.gyms for each row execute function private.audit_row();
create trigger gym_settings_audit after update on public.gym_settings for each row execute function private.audit_row();
create trigger gym_memberships_audit after insert or update or delete on public.gym_memberships for each row execute function private.audit_row();
create trigger subscriptions_audit after insert or update on public.subscriptions for each row execute function private.audit_row();
create trigger point_rules_audit after update on public.point_rules for each row execute function private.audit_row();

-- -----------------------------------------------------------------------------
-- Guards (SECURITY INVOKER)
-- -----------------------------------------------------------------------------
create or replace function private.guard_gym_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if new.status is distinct from old.status then
    raise exception 'Only GymOS administrators can change a gym''s status' using errcode = '42501';
  end if;
  if new.slug is distinct from old.slug or new.created_by is distinct from old.created_by then
    raise exception 'The gym URL cannot be changed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger gyms_guard before update on public.gyms for each row execute function private.guard_gym_update();

create or replace function private.guard_membership_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if new.gym_id <> old.gym_id or new.user_id <> old.user_id then
    raise exception 'Membership owner and gym cannot be changed' using errcode = 'P0001';
  end if;
  if old.role = 'owner' or new.role = 'owner' then
    raise exception 'Gym ownership can only be changed by GymOS support' using errcode = '42501';
  end if;
  if old.user_id = (select auth.uid()) then
    raise exception 'You cannot change your own membership' using errcode = '42501';
  end if;
  if (new.role is distinct from old.role or new.permissions is distinct from old.permissions)
     and private.gym_role(new.gym_id) is distinct from 'owner' then
    raise exception 'Only the gym owner can change roles or permissions' using errcode = '42501';
  end if;
  if old.role = 'member' and not private.has_permission(old.gym_id, 'members.manage') then
    raise exception 'You do not have permission to manage members' using errcode = '42501';
  end if;
  if old.role = 'trainer' and not private.has_permission(old.gym_id, 'trainers.manage') then
    raise exception 'You do not have permission to manage trainers' using errcode = '42501';
  end if;
  if old.role = 'admin' and private.gym_role(old.gym_id) is distinct from 'owner' then
    raise exception 'Only the gym owner can manage administrators' using errcode = '42501';
  end if;
  if new.role <> 'admin' then
    new.permissions := '{}';
  end if;
  return new;
end;
$$;
create trigger gym_memberships_guard before update on public.gym_memberships
  for each row execute function private.guard_membership_update();

create or replace function private.after_membership_role_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'trainer' then
    insert into public.trainer_profiles (gym_id, user_id) values (new.gym_id, new.user_id)
    on conflict (gym_id, user_id) do nothing;
  end if;
  return null;
end;
$$;
create trigger gym_memberships_role_change after insert or update of role on public.gym_memberships
  for each row execute function private.after_membership_role_change();

create or replace function private.guard_invite()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Codes are always server-generated (unguessable).
    new.code := upper(encode(extensions.gen_random_bytes(6), 'hex'));
    new.use_count := 0;
  elsif new.code <> old.code or new.gym_id <> old.gym_id or new.role <> old.role or new.use_count <> old.use_count then
    raise exception 'Only label, limits, expiry and revocation can be changed on an invite' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger gym_invites_guard before insert or update on public.gym_invites
  for each row execute function private.guard_invite();

-- Exercises referenced by a gym must be global or belong to that gym.
create or replace function private.check_exercise_tenant()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.exercises e
                 where e.id = new.exercise_id and (e.gym_id is null or e.gym_id = new.gym_id)) then
    raise exception 'Exercise not found in this gym' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger workout_template_exercises_tenant before insert or update on public.workout_template_exercises
  for each row execute function private.check_exercise_tenant();
create trigger workout_session_sets_tenant before insert or update on public.workout_session_sets
  for each row execute function private.check_exercise_tenant();

create or replace function private.check_trainer_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gym_memberships where gym_id = new.gym_id and user_id = new.trainer_id
                   and role in ('trainer', 'admin', 'owner') and status = 'active') then
    raise exception 'The selected trainer is not active staff in this gym' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.gym_memberships where gym_id = new.gym_id and user_id = new.member_id and role = 'member') then
    raise exception 'The selected person is not a member of this gym' using errcode = 'P0001';
  end if;
  new.assigned_by := coalesce(new.assigned_by, (select auth.uid()));
  return new;
end;
$$;
create trigger trainer_assignments_check before insert on public.trainer_assignments
  for each row execute function private.check_trainer_assignment();

-- -----------------------------------------------------------------------------
-- Points ledger
-- -----------------------------------------------------------------------------
create or replace function private.award_points(p_gym uuid, p_member uuid, p_event text, p_key text, p_source uuid, p_amount integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_points   integer := p_amount;
  v_inserted integer;
begin
  if v_points is null then
    select points into v_points from public.point_rules
     where gym_id = p_gym and event_type = p_event and is_active;
  end if;
  if coalesce(v_points, 0) <= 0 then
    return 0;
  end if;
  insert into public.points_transactions (gym_id, member_id, amount, event_type, source_id, idempotency_key)
  values (p_gym, p_member, v_points, p_event, p_source, p_key)
  on conflict (gym_id, idempotency_key) do nothing;
  get diagnostics v_inserted = row_count;
  return case when v_inserted > 0 then v_points else 0 end;
end;
$$;

create or replace function private.gym_today(p_gym uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select timezone from public.gyms where id = p_gym), 'UTC'))::date;
$$;

-- -----------------------------------------------------------------------------
-- Challenges: progress is recomputed from real activity (idempotent).
-- -----------------------------------------------------------------------------
create or replace function private.refresh_challenge_progress(p_gym uuid, p_member uuid, p_metric text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r        record;
  v_tz     text := coalesce((select timezone from public.gyms where id = p_gym), 'UTC');
  v_prog   integer;
  v_total  integer;
  v_points integer;
begin
  for r in
    select cp.id as participant_id, cp.completed_at as participant_completed_at, c.*
      from public.challenge_participants cp
      join public.challenges c on c.id = cp.challenge_id
     where cp.gym_id = p_gym and cp.member_id = p_member
       and c.metric = p_metric and c.is_published and c.completed_at is null
       and c.ends_on >= private.gym_today(p_gym) - 1
  loop
    if p_metric = 'attendance' then
      select count(*) into v_prog from public.attendance_records a
       where a.gym_id = p_gym and a.member_id = p_member and a.local_date between r.starts_on and r.ends_on;
    else
      select count(distinct (s.completed_at at time zone v_tz)::date) into v_prog from public.workout_sessions s
       where s.gym_id = p_gym and s.member_id = p_member and s.status = 'completed'
         and (s.completed_at at time zone v_tz)::date between r.starts_on and r.ends_on;
    end if;

    update public.challenge_participants set progress = v_prog where id = r.participant_id;
    v_points := nullif(r.points_reward, 0);

    if r.scope = 'individual' then
      if v_prog >= r.target_value and r.participant_completed_at is null then
        update public.challenge_participants set completed_at = now() where id = r.participant_id;
        perform private.award_points(p_gym, p_member, 'challenge_completed', 'challenge:' || r.id || ':' || p_member, r.id, v_points);
        insert into public.notifications (gym_id, user_id, type, title, body)
        values (p_gym, p_member, 'challenge_completed', 'Challenge completed', 'You completed "' || r.title || '".');
      end if;
    else
      select coalesce(sum(progress), 0) into v_total from public.challenge_participants where challenge_id = r.id;
      if v_total >= r.target_value then
        update public.challenges set completed_at = now() where id = r.id;
        update public.challenge_participants set completed_at = now() where challenge_id = r.id and completed_at is null;
        perform private.award_points(p_gym, cp.member_id, 'challenge_completed', 'challenge:' || r.id || ':' || cp.member_id, r.id, v_points)
           from public.challenge_participants cp where cp.challenge_id = r.id;
        insert into public.notifications (gym_id, user_id, type, title, body)
        select p_gym, cp.member_id, 'challenge_completed', 'Group challenge completed', 'Your gym completed "' || r.title || '".'
          from public.challenge_participants cp where cp.challenge_id = r.id;
      end if;
    end if;
  end loop;
end;
$$;

create or replace function private.after_challenge_join()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_metric text;
begin
  select metric into v_metric from public.challenges where id = new.challenge_id;
  if v_metric in ('attendance', 'workouts') then
    perform private.refresh_challenge_progress(new.gym_id, new.member_id, v_metric);
  end if;
  return null;
end;
$$;
create trigger challenge_participants_after_join after insert on public.challenge_participants
  for each row execute function private.after_challenge_join();

-- Staff manually completing a 'manual' challenge participant.
create or replace function private.after_participant_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.metric = 'manual' and c.scope = 'individual' and new.progress >= c.target_value and old.completed_at is null then
    update public.challenge_participants set completed_at = now() where id = new.id and completed_at is null;
    perform private.award_points(new.gym_id, new.member_id, 'challenge_completed',
                                 'challenge:' || c.id || ':' || new.member_id, c.id, nullif(c.points_reward, 0));
  end if;
  return null;
end;
$$;
create trigger challenge_participants_after_update after update of progress on public.challenge_participants
  for each row when (new.progress is distinct from old.progress)
  execute function private.after_participant_update();

-- -----------------------------------------------------------------------------
-- Attendance
-- -----------------------------------------------------------------------------
create or replace function private.attendance_before_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.is_privileged() then
    -- Staff manual entries: no future dates, at most 7 days back.
    if new.checked_in_at > now() + interval '5 minutes' or new.checked_in_at < now() - interval '7 days' then
      raise exception 'Manual check-ins must be within the last 7 days' using errcode = 'P0001';
    end if;
  end if;
  new.local_date := (new.checked_in_at at time zone
                     coalesce((select timezone from public.gyms where id = new.gym_id), 'UTC'))::date;
  return new;
end;
$$;
create trigger attendance_before_insert before insert on public.attendance_records
  for each row execute function private.attendance_before_insert();

create or replace function private.attendance_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_target     integer;
  v_week_start date := date_trunc('week', new.local_date)::date;
  v_visits     integer;
begin
  perform private.award_points(new.gym_id, new.member_id, 'attendance', 'attendance:' || new.id, new.id);

  select weekly_visit_target into v_target from public.gym_settings where gym_id = new.gym_id;
  select count(*) into v_visits from public.attendance_records
   where gym_id = new.gym_id and member_id = new.member_id and local_date between v_week_start and v_week_start + 6;
  if v_visits >= coalesce(v_target, 3) then
    perform private.award_points(new.gym_id, new.member_id, 'weekly_streak',
                                 'weekly_streak:' || new.member_id || ':' || v_week_start, null);
  end if;

  perform private.refresh_challenge_progress(new.gym_id, new.member_id, 'attendance');
  return null;
end;
$$;
create trigger attendance_after_insert after insert on public.attendance_records
  for each row execute function private.attendance_after_insert();

-- Removing an erroneous check-in reverses its attendance points in the ledger (never deletes rows).
create or replace function private.attendance_after_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_amount integer;
begin
  if not exists (select 1 from public.gym_memberships where gym_id = old.gym_id and user_id = old.member_id) then
    return null;  -- membership deleted (cascade); ledger rows are gone too
  end if;
  select amount into v_amount from public.points_transactions
   where gym_id = old.gym_id and idempotency_key = 'attendance:' || old.id;
  if v_amount is not null then
    insert into public.points_transactions (gym_id, member_id, amount, event_type, source_id, idempotency_key, note, created_by)
    values (old.gym_id, old.member_id, -v_amount, 'manual_adjustment', old.id, 'attendance_reversal:' || old.id,
            'Check-in removed by staff', (select auth.uid()))
    on conflict (gym_id, idempotency_key) do nothing;
  end if;
  return null;
end;
$$;
create trigger attendance_after_delete after delete on public.attendance_records
  for each row execute function private.attendance_after_delete();

-- -----------------------------------------------------------------------------
-- Workout sessions
-- -----------------------------------------------------------------------------
create or replace function private.workout_session_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.assigned_workout_id is not null and (tg_op = 'INSERT' or new.assigned_workout_id is distinct from old.assigned_workout_id) then
    if not exists (select 1 from public.assigned_workouts a where a.id = new.assigned_workout_id and a.member_id = new.member_id) then
      raise exception 'That workout is not assigned to you' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'completed' and new.status <> 'completed' and not private.is_privileged() then
      raise exception 'A completed workout cannot be reopened' using errcode = 'P0001';
    end if;
    if new.member_id <> old.member_id or new.gym_id <> old.gym_id then
      raise exception 'Workout owner cannot be changed' using errcode = 'P0001';
    end if;
  end if;
  if new.started_at > now() + interval '5 minutes' then
    raise exception 'Workout start time cannot be in the future' using errcode = 'P0001';
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    -- Completion time is server-assigned.
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' then
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;
create trigger workout_sessions_before_write before insert or update on public.workout_sessions
  for each row execute function private.workout_session_before_write();

create or replace function private.workout_session_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_day date;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    v_day := (new.completed_at at time zone coalesce((select timezone from public.gyms where id = new.gym_id), 'UTC'))::date;
    -- At most one workout reward per member per day.
    perform private.award_points(new.gym_id, new.member_id, 'workout_completed',
                                 'workout_day:' || new.member_id || ':' || v_day, new.id);
    perform private.refresh_challenge_progress(new.gym_id, new.member_id, 'workouts');
  end if;
  return null;
end;
$$;
create trigger workout_sessions_after_write after insert or update of status on public.workout_sessions
  for each row execute function private.workout_session_after_write();

-- -----------------------------------------------------------------------------
-- Announcements -> notifications fan-out
-- -----------------------------------------------------------------------------
create or replace function private.announcement_fanout()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (gym_id, user_id, type, title, body, link)
  select new.gym_id, m.user_id, 'announcement', new.title, left(new.body, 280), null
    from public.gym_memberships m
    left join public.profile_details d on d.user_id = m.user_id
   where m.gym_id = new.gym_id and m.status = 'active'
     and m.user_id is distinct from new.created_by
     and (new.audience = 'all'
          or (new.audience = 'members' and m.role = 'member')
          or (new.audience = 'staff' and m.role in ('owner', 'admin', 'trainer')))
     and coalesce((d.notification_prefs ->> 'announcements')::boolean, true);
  return null;
end;
$$;
create trigger announcements_fanout after insert on public.announcements
  for each row execute function private.announcement_fanout();

-- -----------------------------------------------------------------------------
-- Tenant provisioning
-- -----------------------------------------------------------------------------
create or replace function private.initialize_gym(p_gym uuid, p_plan_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_plan uuid;
begin
  select id into v_plan from public.subscription_plans where code = p_plan_code and is_active;
  if v_plan is null then
    raise exception 'Unknown subscription plan' using errcode = 'P0001';
  end if;
  insert into public.gym_settings (gym_id) values (p_gym);
  insert into private.gym_secrets (gym_id) values (p_gym);
  insert into public.point_rules (gym_id, event_type, points) values
    (p_gym, 'attendance', 10), (p_gym, 'workout_completed', 15),
    (p_gym, 'weekly_streak', 25), (p_gym, 'challenge_completed', 50);
  insert into public.subscriptions (gym_id, plan_id, status, trial_ends_at, current_period_start, current_period_end)
  values (p_gym, v_plan, 'trialing', now() + interval '14 days', now(), now() + interval '14 days');
end;
$$;

create or replace function private.validate_gym_input(p_name text, p_slug text, p_timezone text)
returns void language plpgsql stable set search_path = '' as $$
begin
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Gym name is too short' using errcode = 'P0001';
  end if;
  if coalesce(p_slug, '') !~ '^[a-z0-9](?:[a-z0-9-]{1,46})[a-z0-9]$' then
    raise exception 'Gym URL may only contain lowercase letters, numbers and dashes (3-48 characters)' using errcode = 'P0001';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Unknown timezone' using errcode = 'P0001';
  end if;
end;
$$;

-- Self-serve onboarding: the caller becomes the owner of a new gym on a 14-day trial.
create or replace function public.create_gym(p_name text, p_slug text, p_timezone text default 'UTC')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_gym uuid;
  v_slug text := lower(trim(p_slug));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  perform private.validate_gym_input(p_name, v_slug, p_timezone);
  if (select count(*) from public.gym_memberships where user_id = v_uid and role = 'owner') >= 5 then
    raise exception 'You have reached the maximum number of gyms for one account' using errcode = 'P0001';
  end if;
  begin
    insert into public.gyms (slug, name, timezone, created_by)
    values (v_slug, trim(p_name), p_timezone, v_uid)
    returning id into v_gym;
  exception when unique_violation then
    raise exception 'That gym URL is already taken' using errcode = 'P0001';
  end;
  perform private.initialize_gym(v_gym, 'starter');
  insert into public.gym_memberships (gym_id, user_id, role, status) values (v_gym, v_uid, 'owner', 'active');
  perform private.log_audit(v_gym, 'gym.created', 'gym', v_gym, jsonb_build_object('slug', v_slug));
  return v_gym;
end;
$$;

-- Platform onboarding: a GymOS admin provisions a gym and receives a single-use owner invite.
create or replace function public.platform_create_gym(p_name text, p_slug text, p_plan_code text, p_timezone text default 'UTC')
returns table (gym_id uuid, invite_code text) language plpgsql security definer set search_path = '' as $$
declare
  v_gym  uuid;
  v_code text;
  v_slug text := lower(trim(p_slug));
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  perform private.validate_gym_input(p_name, v_slug, p_timezone);
  begin
    insert into public.gyms (slug, name, timezone, status) values (v_slug, trim(p_name), p_timezone, 'trial')
    returning id into v_gym;
  exception when unique_violation then
    raise exception 'That gym URL is already taken' using errcode = 'P0001';
  end;
  perform private.initialize_gym(v_gym, p_plan_code);
  insert into public.gym_invites (gym_id, role, label, max_uses, expires_at, created_by)
  values (v_gym, 'owner', 'Owner onboarding', 1, now() + interval '14 days', auth.uid())
  returning code into v_code;
  perform private.log_audit(v_gym, 'gym.provisioned', 'gym', v_gym, jsonb_build_object('plan', p_plan_code));
  return query select v_gym, v_code;
end;
$$;

-- -----------------------------------------------------------------------------
-- Invites
-- -----------------------------------------------------------------------------
create or replace function public.preview_invite(p_code text)
returns table (gym_name text, gym_slug text, logo_url text, role public.gym_role, is_valid boolean)
language sql stable security definer set search_path = '' as $$
  select g.name, g.slug, g.logo_url, i.role,
         (i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
          and (i.max_uses is null or i.use_count < i.max_uses) and g.status in ('trial', 'active'))
    from public.gym_invites i
    join public.gyms g on g.id = i.gym_id
   where i.code = upper(trim(p_code));
$$;

create or replace function public.join_gym(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_inv      public.gym_invites;
  v_gym      public.gyms;
  v_existing public.gym_memberships;
  v_plan     public.subscription_plans;
  v_count    integer;
  v_perms    text[] := '{}';
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_inv from public.gym_invites where code = upper(trim(p_code)) for update;
  if not found or v_inv.revoked_at is not null
     or (v_inv.expires_at is not null and v_inv.expires_at < now())
     or (v_inv.max_uses is not null and v_inv.use_count >= v_inv.max_uses) then
    raise exception 'This invite code is invalid or has expired' using errcode = 'P0001';
  end if;

  select * into v_gym from public.gyms where id = v_inv.gym_id;
  if v_gym.status not in ('trial', 'active') then
    raise exception 'This gym is not accepting new members right now' using errcode = 'P0001';
  end if;

  select * into v_existing from public.gym_memberships where gym_id = v_gym.id and user_id = v_uid;
  if found then
    if v_existing.status = 'active' then
      return v_gym.id;  -- idempotent: already in
    end if;
    raise exception 'Your membership at this gym is not active. Please contact the gym.' using errcode = 'P0001';
  end if;

  select p.* into v_plan from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.gym_id = v_gym.id;
  if v_inv.role = 'member' and v_plan.max_members is not null then
    select count(*) into v_count from public.gym_memberships where gym_id = v_gym.id and role = 'member' and status = 'active';
    if v_count >= v_plan.max_members then
      raise exception 'This gym has reached its member limit' using errcode = 'P0001';
    end if;
  elsif v_inv.role = 'trainer' and v_plan.max_trainers is not null then
    select count(*) into v_count from public.gym_memberships where gym_id = v_gym.id and role = 'trainer' and status = 'active';
    if v_count >= v_plan.max_trainers then
      raise exception 'This gym has reached its trainer limit' using errcode = 'P0001';
    end if;
  elsif v_inv.role = 'owner' and exists (select 1 from public.gym_memberships where gym_id = v_gym.id and role = 'owner') then
    raise exception 'This gym already has an owner' using errcode = 'P0001';
  end if;

  if v_inv.role = 'admin' then
    v_perms := array['members.manage', 'trainers.manage', 'workouts.manage', 'attendance.manage',
                     'challenges.manage', 'rewards.manage', 'community.manage', 'analytics.view'];
  end if;

  insert into public.gym_memberships (gym_id, user_id, role, status, permissions)
  values (v_gym.id, v_uid, v_inv.role, 'active', v_perms);
  update public.gym_invites set use_count = use_count + 1 where id = v_inv.id;
  if v_inv.role = 'owner' and v_gym.created_by is null then
    update public.gyms set created_by = v_uid where id = v_gym.id;
  end if;

  insert into public.notifications (gym_id, user_id, type, title, body)
  values (v_gym.id, v_uid, 'welcome', 'Welcome to ' || v_gym.name, 'Your membership is active. Let''s get to work.');
  perform private.log_audit(v_gym.id, 'membership.joined', 'gym_membership', v_inv.id, jsonb_build_object('role', v_inv.role));
  return v_gym.id;
end;
$$;

-- -----------------------------------------------------------------------------
-- QR attendance
--   Token = "<gym_id>.<expires_epoch>.<nonce>.<hmac>" where hmac = HMAC-SHA256 with the
--   gym's private secret (truncated to 128 bits). Issued by staff screens (kiosk), redeemed
--   by members. Replay is bounded by the short TTL and the one-check-in-per-day constraint.
-- -----------------------------------------------------------------------------
create or replace function private.sign_checkin_payload(p_gym uuid, p_payload text)
returns text language sql stable security definer set search_path = '' as $$
  select left(encode(extensions.hmac(convert_to(p_payload, 'UTF8'), s.qr_secret, 'sha256'), 'hex'), 32)
    from private.gym_secrets s where s.gym_id = p_gym;
$$;

create or replace function public.issue_checkin_token(p_gym uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ttl     integer;
  v_exp     bigint;
  v_payload text;
begin
  if not (private.is_gym_staff(p_gym) or private.has_permission(p_gym, 'attendance.manage')) then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  select qr_token_ttl_seconds into v_ttl from public.gym_settings where gym_id = p_gym;
  v_exp := extract(epoch from now())::bigint + coalesce(v_ttl, 60);
  v_payload := p_gym::text || '.' || v_exp || '.' || encode(extensions.gen_random_bytes(8), 'hex');
  return jsonb_build_object(
    'token', v_payload || '.' || private.sign_checkin_payload(p_gym, v_payload),
    'expires_at', to_timestamp(v_exp),
    'ttl_seconds', coalesce(v_ttl, 60));
end;
$$;

create or replace function public.check_in(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_parts  text[] := string_to_array(trim(coalesce(p_token, '')), '.');
  v_gym    uuid;
  v_exp    bigint;
  v_id     uuid;
  v_at     timestamptz;
  v_points integer := 0;
  v_slug   text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if coalesce(array_length(v_parts, 1), 0) <> 4 then
    raise exception 'Invalid check-in code' using errcode = 'P0001';
  end if;
  begin
    v_gym := v_parts[1]::uuid;
    v_exp := v_parts[2]::bigint;
  exception when others then
    raise exception 'Invalid check-in code' using errcode = 'P0001';
  end;
  if private.sign_checkin_payload(v_gym, v_parts[1] || '.' || v_parts[2] || '.' || v_parts[3]) is distinct from v_parts[4] then
    raise exception 'Invalid check-in code' using errcode = 'P0001';
  end if;
  if v_exp < extract(epoch from now()) then
    raise exception 'This check-in code has expired. Scan the code at reception again.' using errcode = 'P0001';
  end if;
  if not private.is_gym_member(v_gym) then
    raise exception 'You are not an active member of this gym' using errcode = '42501';
  end if;

  insert into public.attendance_records (gym_id, member_id, method, token_nonce)
  values (v_gym, v_uid, 'qr', v_parts[3])
  on conflict (gym_id, member_id, local_date) do nothing
  returning id, checked_in_at into v_id, v_at;

  select slug into v_slug from public.gyms where id = v_gym;
  if v_id is null then
    select checked_in_at into v_at from public.attendance_records
     where gym_id = v_gym and member_id = v_uid and local_date = private.gym_today(v_gym);
    return jsonb_build_object('status', 'already_checked_in', 'gym_slug', v_slug, 'checked_in_at', v_at, 'points', 0);
  end if;

  select coalesce(sum(amount), 0) into v_points from public.points_transactions
   where gym_id = v_gym and member_id = v_uid
     and (idempotency_key = 'attendance:' || v_id or source_id = v_id
          or idempotency_key = 'weekly_streak:' || v_uid || ':' || date_trunc('week', private.gym_today(v_gym))::date)
     and created_at >= v_at;
  return jsonb_build_object('status', 'checked_in', 'gym_slug', v_slug, 'checked_in_at', v_at, 'points', v_points);
end;
$$;

-- -----------------------------------------------------------------------------
-- Points & rewards RPCs
-- -----------------------------------------------------------------------------
create or replace function public.adjust_points(p_gym uuid, p_member uuid, p_amount integer, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id      uuid;
  v_balance integer;
begin
  if not private.has_permission(p_gym, 'rewards.manage') then
    raise exception 'You do not have permission to adjust points' using errcode = '42501';
  end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000 then
    raise exception 'Adjustment must be a non-zero amount up to 100,000' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Please provide a reason for the adjustment' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.gym_memberships where gym_id = p_gym and user_id = p_member) then
    raise exception 'Member not found in this gym' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_gym::text || p_member::text, 0));
  select coalesce(sum(amount), 0) into v_balance from public.points_transactions where gym_id = p_gym and member_id = p_member;
  if v_balance + p_amount < 0 then
    raise exception 'Adjustment would make the balance negative' using errcode = 'P0001';
  end if;
  insert into public.points_transactions (gym_id, member_id, amount, event_type, idempotency_key, note, created_by)
  values (p_gym, p_member, p_amount, 'manual_adjustment', 'manual:' || gen_random_uuid(), trim(p_note), auth.uid())
  returning id into v_id;
  perform private.log_audit(p_gym, 'points.adjusted', 'points_transaction', v_id,
                            jsonb_build_object('member_id', p_member, 'amount', p_amount, 'note', p_note));
  return v_id;
end;
$$;

create or replace function public.redeem_reward(p_reward uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_reward  public.rewards;
  v_balance integer;
  v_id      uuid;
begin
  select * into v_reward from public.rewards where id = p_reward for update;
  if not found or not v_reward.is_active or not private.is_gym_member(v_reward.gym_id) then
    raise exception 'This reward is not available' using errcode = 'P0001';
  end if;
  if v_reward.stock is not null and v_reward.stock <= 0 then
    raise exception 'This reward is out of stock' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_reward.gym_id::text || v_uid::text, 0));
  select coalesce(sum(amount), 0) into v_balance from public.points_transactions
   where gym_id = v_reward.gym_id and member_id = v_uid;
  if v_balance < v_reward.points_cost then
    raise exception 'You do not have enough points for this reward' using errcode = 'P0001';
  end if;
  insert into public.reward_redemptions (gym_id, reward_id, member_id, points_cost)
  values (v_reward.gym_id, v_reward.id, v_uid, v_reward.points_cost)
  returning id into v_id;
  insert into public.points_transactions (gym_id, member_id, amount, event_type, source_id, idempotency_key, created_by)
  values (v_reward.gym_id, v_uid, -v_reward.points_cost, 'reward_redemption', v_id, 'redemption:' || v_id, v_uid);
  if v_reward.stock is not null then
    update public.rewards set stock = stock - 1 where id = v_reward.id;
  end if;
  return v_id;
end;
$$;

create or replace function public.review_redemption(p_redemption uuid, p_status text, p_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_r public.reward_redemptions;
begin
  select * into v_r from public.reward_redemptions where id = p_redemption for update;
  if not found or not private.has_permission(v_r.gym_id, 'rewards.manage') then
    raise exception 'Redemption not found' using errcode = 'P0001';
  end if;
  if not ((v_r.status = 'pending' and p_status in ('approved', 'fulfilled', 'rejected'))
       or (v_r.status = 'approved' and p_status in ('fulfilled', 'rejected'))) then
    raise exception 'Invalid status change' using errcode = 'P0001';
  end if;
  update public.reward_redemptions
     set status = p_status, reviewed_by = auth.uid(), reviewed_at = now(), notes = coalesce(p_notes, notes)
   where id = v_r.id;
  if p_status = 'rejected' then
    insert into public.points_transactions (gym_id, member_id, amount, event_type, source_id, idempotency_key, created_by, note)
    values (v_r.gym_id, v_r.member_id, v_r.points_cost, 'reward_refund', v_r.id, 'refund:' || v_r.id, auth.uid(), p_notes)
    on conflict (gym_id, idempotency_key) do nothing;
    update public.rewards set stock = stock + 1 where id = v_r.reward_id and stock is not null;
  end if;
  insert into public.notifications (gym_id, user_id, type, title, body)
  values (v_r.gym_id, v_r.member_id, 'redemption_' || p_status, 'Reward ' || p_status,
          case p_status when 'rejected' then 'Your redemption was declined and your points were refunded.'
                        when 'fulfilled' then 'Your reward has been delivered. Enjoy!'
                        else 'Your reward is approved. Pick it up at reception.' end);
  perform private.log_audit(v_r.gym_id, 'redemption.' || p_status, 'reward_redemption', v_r.id, '{}'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- Read models (SECURITY DEFINER with explicit authorization)
-- -----------------------------------------------------------------------------
create or replace function private.week_streak(p_gym uuid, p_member uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  v_target integer := coalesce((select weekly_visit_target from public.gym_settings where gym_id = p_gym), 3);
  v_week   date := date_trunc('week', private.gym_today(p_gym))::date;
  v_streak integer := 0;
  v_count  integer;
begin
  -- The current week counts once the target is reached; an unfinished week doesn't break the streak.
  select count(*) into v_count from public.attendance_records
   where gym_id = p_gym and member_id = p_member and local_date between v_week and v_week + 6;
  if v_count >= v_target then
    v_streak := 1;
  end if;
  loop
    v_week := v_week - 7;
    select count(*) into v_count from public.attendance_records
     where gym_id = p_gym and member_id = p_member and local_date between v_week and v_week + 6;
    exit when v_count < v_target or v_streak >= 520;
    v_streak := v_streak + 1;
  end loop;
  return v_streak;
end;
$$;

create or replace function public.my_gym_stats(p_gym uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_today date;
  v_week  date;
  v_tz    text;
begin
  if not private.is_gym_member(p_gym) then
    raise exception 'Not a member of this gym' using errcode = '42501';
  end if;
  v_today := private.gym_today(p_gym);
  v_week := date_trunc('week', v_today)::date;
  select timezone into v_tz from public.gyms where id = p_gym;
  return jsonb_build_object(
    'today', v_today,
    'weekly_target', coalesce((select weekly_visit_target from public.gym_settings where gym_id = p_gym), 3),
    'visits_this_week', (select count(*) from public.attendance_records where gym_id = p_gym and member_id = v_uid and local_date >= v_week),
    'visits_this_month', (select count(*) from public.attendance_records where gym_id = p_gym and member_id = v_uid and local_date >= date_trunc('month', v_today)::date),
    'visits_total', (select count(*) from public.attendance_records where gym_id = p_gym and member_id = v_uid),
    'checked_in_today', exists (select 1 from public.attendance_records where gym_id = p_gym and member_id = v_uid and local_date = v_today),
    'last_visit', (select max(local_date) from public.attendance_records where gym_id = p_gym and member_id = v_uid),
    'week_streak', private.week_streak(p_gym, v_uid),
    'points_balance', (select coalesce(sum(amount), 0) from public.points_transactions where gym_id = p_gym and member_id = v_uid),
    'workouts_this_week', (select count(*) from public.workout_sessions where gym_id = p_gym and member_id = v_uid and status = 'completed'
                            and (completed_at at time zone v_tz)::date >= v_week),
    'workouts_total', (select count(*) from public.workout_sessions where gym_id = p_gym and member_id = v_uid and status = 'completed'),
    'week_days', (
      select jsonb_agg(jsonb_build_object(
               'date', d::date,
               'visited', exists (select 1 from public.attendance_records a where a.gym_id = p_gym and a.member_id = v_uid and a.local_date = d::date),
               'workout', exists (select 1 from public.workout_sessions s where s.gym_id = p_gym and s.member_id = v_uid and s.status = 'completed'
                                   and (s.completed_at at time zone v_tz)::date = d::date))
             order by d)
        from generate_series(v_week, v_week + 6, interval '1 day') d)
  );
end;
$$;

create or replace function public.gym_leaderboard(p_gym uuid, p_days integer default 30)
returns table (member_id uuid, full_name text, avatar_url text, points bigint, rank bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gym_member(p_gym) then
    raise exception 'Not a member of this gym' using errcode = '42501';
  end if;
  return query
    select t.member_id, p.full_name, p.avatar_url, sum(t.amount)::bigint as pts,
           rank() over (order by sum(t.amount) desc)
      from public.points_transactions t
      join public.gym_memberships m on m.gym_id = t.gym_id and m.user_id = t.member_id and m.status = 'active' and m.role = 'member'
      join public.profiles p on p.id = t.member_id
     where t.gym_id = p_gym and t.amount > 0 and t.event_type <> 'reward_refund'
       and t.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 3650)))
     group by t.member_id, p.full_name, p.avatar_url
     order by pts desc
     limit 50;
end;
$$;

create or replace function public.challenge_leaderboard(p_challenge uuid)
returns table (member_id uuid, full_name text, avatar_url text, progress integer, completed_at timestamptz, rank bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_gym uuid;
begin
  select gym_id into v_gym from public.challenges where id = p_challenge;
  if v_gym is null or not private.is_gym_member(v_gym) then
    raise exception 'Challenge not found' using errcode = 'P0001';
  end if;
  return query
    select cp.member_id, p.full_name, p.avatar_url, cp.progress, cp.completed_at,
           rank() over (order by cp.progress desc, cp.completed_at asc nulls last)
      from public.challenge_participants cp
      join public.profiles p on p.id = cp.member_id
     where cp.challenge_id = p_challenge
     order by cp.progress desc, cp.completed_at asc nulls last
     limit 100;
end;
$$;

-- Transparent, rule-based activity classification (no predictive claims).
create or replace function public.member_activity(p_gym uuid)
returns table (
  user_id uuid, full_name text, avatar_url text, email text, role public.gym_role,
  status public.membership_status, joined_at timestamptz, last_visit date, visits_30d bigint,
  days_since_activity integer, activity text, trainer_ids uuid[]
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_all   boolean := private.has_permission(p_gym, 'members.manage') or private.has_permission(p_gym, 'analytics.view');
  v_today date := private.gym_today(p_gym);
  v_warn  integer;
  v_alert integer;
begin
  if not v_all and not private.is_gym_staff(p_gym) then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  select inactivity_warning_days, inactivity_alert_days into v_warn, v_alert from public.gym_settings where gym_id = p_gym;
  return query
    with base as (
      select m.user_id, p.full_name, p.avatar_url, d.email, m.role, m.status, m.joined_at,
             (select max(a.local_date) from public.attendance_records a where a.gym_id = p_gym and a.member_id = m.user_id) as last_visit,
             (select count(*) from public.attendance_records a where a.gym_id = p_gym and a.member_id = m.user_id and a.local_date > v_today - 30) as visits_30d,
             (select coalesce(array_agg(t.trainer_id), '{}') from public.trainer_assignments t where t.gym_id = p_gym and t.member_id = m.user_id) as trainer_ids
        from public.gym_memberships m
        join public.profiles p on p.id = m.user_id
        left join public.profile_details d on d.user_id = m.user_id
       where m.gym_id = p_gym and m.role = 'member'
         and (v_all or private.trains_member(p_gym, m.user_id))
    )
    select b.user_id, b.full_name, b.avatar_url, b.email, b.role, b.status, b.joined_at, b.last_visit, b.visits_30d,
           (v_today - coalesce(b.last_visit, (b.joined_at at time zone 'UTC')::date))::integer as days_since,
           case
             when b.status <> 'active' then 'inactive_membership'
             when b.last_visit is null and v_today - (b.joined_at at time zone 'UTC')::date < v_warn then 'new'
             when v_today - coalesce(b.last_visit, (b.joined_at at time zone 'UTC')::date) >= v_alert then 'follow_up'
             when v_today - coalesce(b.last_visit, (b.joined_at at time zone 'UTC')::date) >= v_warn then 'at_risk'
             else 'active'
           end,
           b.trainer_ids
      from base b
     order by b.full_name;
end;
$$;

create or replace function public.gym_overview(p_gym uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date;
  v_warn  integer;
  v_alert integer;
begin
  if not (private.has_permission(p_gym, 'analytics.view') or private.has_permission(p_gym, 'members.manage')) then
    raise exception 'You do not have access to analytics' using errcode = '42501';
  end if;
  v_today := private.gym_today(p_gym);
  select inactivity_warning_days, inactivity_alert_days into v_warn, v_alert from public.gym_settings where gym_id = p_gym;
  return (
    with members as (
      select m.user_id, m.status, m.joined_at,
             (select max(a.local_date) from public.attendance_records a where a.gym_id = p_gym and a.member_id = m.user_id) as last_visit
        from public.gym_memberships m
       where m.gym_id = p_gym and m.role = 'member'
    ), classified as (
      select *, v_today - coalesce(last_visit, (joined_at at time zone 'UTC')::date) as idle_days from members
    )
    select jsonb_build_object(
      'today', v_today,
      'warning_days', v_warn,
      'alert_days', v_alert,
      'members_total', (select count(*) from classified),
      'members_active_membership', (select count(*) from classified where status = 'active'),
      'members_engaged', (select count(*) from classified where status = 'active' and idle_days < v_warn),
      'members_at_risk', (select count(*) from classified where status = 'active' and idle_days >= v_warn and idle_days < v_alert),
      'members_follow_up', (select count(*) from classified where status = 'active' and idle_days >= v_alert),
      'members_inactive_membership', (select count(*) from classified where status <> 'active'),
      'new_members_30d', (select count(*) from classified where joined_at >= now() - interval '30 days'),
      'trainers', (select count(*) from public.gym_memberships where gym_id = p_gym and role = 'trainer' and status = 'active'),
      'attendance_today', (select count(*) from public.attendance_records where gym_id = p_gym and local_date = v_today),
      'attendance_month', (select count(*) from public.attendance_records where gym_id = p_gym and local_date >= date_trunc('month', v_today)::date),
      'attendance_30d', (select count(*) from public.attendance_records where gym_id = p_gym and local_date > v_today - 30),
      'workouts_30d', (select count(*) from public.workout_sessions where gym_id = p_gym and status = 'completed' and completed_at >= now() - interval '30 days'),
      -- Retention indicator: share of members who joined 30+ days ago and visited in the last 30 days.
      'retention_30d', (
        select case when count(*) = 0 then null
                    else round(100.0 * count(*) filter (where last_visit > v_today - 30) / count(*), 1) end
          from classified where status = 'active' and joined_at < now() - interval '30 days'),
      'daily_attendance', (
        select jsonb_agg(jsonb_build_object('date', d::date,
                 'visits', (select count(*) from public.attendance_records a where a.gym_id = p_gym and a.local_date = d::date))
               order by d)
          from generate_series(v_today - 29, v_today, interval '1 day') d),
      'weekly_signups', (
        select jsonb_agg(jsonb_build_object('week', w::date,
                 'signups', (select count(*) from members m where (m.joined_at at time zone 'UTC')::date between w::date and w::date + 6))
               order by w)
          from generate_series(date_trunc('week', v_today)::date - 7 * 11, date_trunc('week', v_today)::date, interval '7 days') w)
    )
    from (select 1) one
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Platform (super admin) read models
-- -----------------------------------------------------------------------------
create or replace function public.platform_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'gyms_total', (select count(*) from public.gyms),
    'gyms_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.gyms group by status) s),
    'gyms_new_30d', (select count(*) from public.gyms where created_at >= now() - interval '30 days'),
    'members_total', (select count(*) from public.gym_memberships where role = 'member' and status = 'active'),
    'trainers_total', (select count(*) from public.gym_memberships where role = 'trainer' and status = 'active'),
    'checkins_30d', (select count(*) from public.attendance_records where checked_in_at >= now() - interval '30 days'),
    'workouts_30d', (select count(*) from public.workout_sessions where status = 'completed' and completed_at >= now() - interval '30 days'),
    'mrr_cents', (select coalesce(sum(case p.billing_interval when 'year' then p.price_cents / 12 else p.price_cents end), 0)
                    from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.status = 'active'),
    'subscriptions_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.subscriptions group by status) s)
  );
end;
$$;

create or replace function public.platform_gyms()
returns table (
  id uuid, name text, slug text, status public.gym_status, created_at timestamptz,
  plan_id uuid, plan_code text, plan_name text, subscription_status public.subscription_status, trial_ends_at timestamptz,
  current_period_end timestamptz, member_count bigint, trainer_count bigint, checkins_30d bigint,
  owner_name text, owner_email text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  return query
    select g.id, g.name, g.slug, g.status, g.created_at,
           p.id, p.code, p.name, s.status, s.trial_ends_at, s.current_period_end,
           (select count(*) from public.gym_memberships m where m.gym_id = g.id and m.role = 'member' and m.status = 'active'),
           (select count(*) from public.gym_memberships m where m.gym_id = g.id and m.role = 'trainer' and m.status = 'active'),
           (select count(*) from public.attendance_records a where a.gym_id = g.id and a.checked_in_at >= now() - interval '30 days'),
           op.full_name, od.email
      from public.gyms g
      left join public.subscriptions s on s.gym_id = g.id
      left join public.subscription_plans p on p.id = s.plan_id
      left join lateral (select m.user_id from public.gym_memberships m where m.gym_id = g.id and m.role = 'owner' order by m.created_at limit 1) o on true
      left join public.profiles op on op.id = o.user_id
      left join public.profile_details od on od.user_id = o.user_id
     order by g.created_at desc;
end;
$$;

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.preview_invite(text) to anon;

revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to service_role;
-- Only the side-effect-free authorization helpers used inside RLS policies / invoker triggers.
grant execute on function
  private.is_platform_admin(), private.is_privileged(), private.gym_role(uuid), private.is_gym_member(uuid),
  private.is_gym_staff(uuid), private.has_permission(uuid, text), private.trains_member(uuid, uuid),
  private.can_view_member(uuid, uuid), private.can_manage_training(uuid), private.shares_gym_with(uuid),
  private.can_view_person(uuid), private.can_invite(uuid, public.gym_role), private.touch_updated_at()
to authenticated;
