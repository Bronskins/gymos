-- =============================================================================
-- GymOS · 0012 · Platform console
--   * platform_issue_owner_invite(): re-issue the single-use owner invite of a gym
--     that has no owner yet (the original one expires after 14 days and its code is
--     only shown once).
--   * platform_gyms(): also reports whether a gym has an owner.
-- =============================================================================

create or replace function public.platform_issue_owner_invite(p_gym uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  if not private.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.gyms where id = p_gym) then
    raise exception 'Gym not found' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.gym_memberships where gym_id = p_gym and role = 'owner') then
    raise exception 'This gym already has an owner' using errcode = 'P0001';
  end if;
  -- Only one owner link is valid at a time.
  update public.gym_invites set revoked_at = now()
   where gym_id = p_gym and role = 'owner' and revoked_at is null;
  insert into public.gym_invites (gym_id, role, label, max_uses, expires_at, created_by)
  values (p_gym, 'owner', 'Owner onboarding', 1, now() + interval '14 days', auth.uid())
  returning code into v_code;
  perform private.log_audit(p_gym, 'gym.owner_invite_issued', 'gym', p_gym, '{}'::jsonb);
  return v_code;
end;
$$;

drop function public.platform_gyms();
create function public.platform_gyms()
returns table (
  id uuid, name text, slug text, status public.gym_status, created_at timestamptz,
  plan_id uuid, plan_code text, plan_name text, subscription_status public.subscription_status, trial_ends_at timestamptz,
  current_period_end timestamptz, member_count bigint, trainer_count bigint, checkins_30d bigint,
  owner_id uuid, owner_name text, owner_email text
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
           o.user_id, op.full_name, od.email
      from public.gyms g
      left join public.subscriptions s on s.gym_id = g.id
      left join public.subscription_plans p on p.id = s.plan_id
      left join lateral (select m.user_id from public.gym_memberships m where m.gym_id = g.id and m.role = 'owner' order by m.created_at limit 1) o on true
      left join public.profiles op on op.id = o.user_id
      left join public.profile_details od on od.user_id = o.user_id
     order by g.created_at desc;
end;
$$;

revoke execute on function public.platform_issue_owner_invite(uuid), public.platform_gyms() from public, anon;
grant execute on function public.platform_issue_owner_invite(uuid), public.platform_gyms() to authenticated, service_role;
