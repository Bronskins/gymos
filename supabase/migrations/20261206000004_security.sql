-- =============================================================================
-- GymOS · 0004 · Security
-- Authorization helpers + Row Level Security for every table.
--
-- Model
--   * A user's power inside a gym comes ONLY from an ACTIVE gym_memberships row
--     in a gym whose status is 'trial' or 'active'.
--   * owner  -> every permission in their gym.
--   * admin  -> the permissions listed in gym_memberships.permissions.
--   * trainer-> training data for the gym + data of members assigned to them.
--   * member -> their own data + gym-wide "social" data (challenges, posts...).
--   * Platform admins manage tenants/billing. They do NOT get blanket access to
--     members' personal or training data (least privilege).
--   * Points, attendance via QR, invites and redemptions are written only through
--     SECURITY DEFINER functions (0005), never by direct table writes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER so they can read memberships without recursing into
-- RLS; every one of them is scoped to auth.uid() and returns booleans/roles only.
-- -----------------------------------------------------------------------------
create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;

-- True for the service role / migrations, for code running inside SECURITY DEFINER
-- functions (current_user = owner), and for platform admins. Must stay SECURITY INVOKER.
create or replace function private.is_privileged()
returns boolean language sql stable set search_path = '' as $$
  select current_user not in ('authenticated', 'anon') or private.is_platform_admin();
$$;

create or replace function private.gym_role(p_gym uuid)
returns public.gym_role language sql stable security definer set search_path = '' as $$
  select m.role
  from public.gym_memberships m
  join public.gyms g on g.id = m.gym_id
  where m.gym_id = p_gym
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and g.status in ('trial', 'active');
$$;

create or replace function private.is_gym_member(p_gym uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.gym_role(p_gym) is not null;
$$;

create or replace function private.is_gym_staff(p_gym uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.gym_role(p_gym) in ('owner', 'admin', 'trainer'), false);
$$;

create or replace function private.has_permission(p_gym uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.gym_memberships m
    join public.gyms g on g.id = m.gym_id
    where m.gym_id = p_gym
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and g.status in ('trial', 'active')
      and (m.role = 'owner' or (m.role = 'admin' and p_permission = any (m.permissions)))
  );
$$;

-- Trainer (any staff role) explicitly assigned to the member.
create or replace function private.trains_member(p_gym uuid, p_member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_gym_staff(p_gym) and exists (
    select 1 from public.trainer_assignments a
    where a.gym_id = p_gym and a.trainer_id = (select auth.uid()) and a.member_id = p_member
  );
$$;

-- Who may see a member's private data inside a gym.
create or replace function private.can_view_member(p_gym uuid, p_member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (p_member = (select auth.uid()) and private.is_gym_member(p_gym))
      or private.has_permission(p_gym, 'members.manage')
      or private.trains_member(p_gym, p_member);
$$;

-- Who may build training plans: trainers, plus owners/admins with workouts.manage.
create or replace function private.can_manage_training(p_gym uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.gym_role(p_gym) = 'trainer' or private.has_permission(p_gym, 'workouts.manage');
$$;

-- Users who share an active gym with the caller (for names/avatars in community, leaderboards).
create or replace function private.shares_gym_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.gym_memberships mine
    join public.gym_memberships theirs on theirs.gym_id = mine.gym_id
    join public.gyms g on g.id = mine.gym_id
    where mine.user_id = (select auth.uid()) and mine.status = 'active'
      and theirs.user_id = p_user
      and g.status in ('trial', 'active')
  );
$$;

-- Personal data visibility across all gyms a user belongs to.
create or replace function private.can_view_person(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or exists (
    select 1 from public.gym_memberships m
    where m.user_id = p_user
      and (private.has_permission(m.gym_id, 'members.manage')
           or private.has_permission(m.gym_id, 'trainers.manage')
           or private.trains_member(m.gym_id, p_user))
  );
$$;

-- Which invite roles the caller may issue.
create or replace function private.can_invite(p_gym uuid, p_role public.gym_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_role
    when 'member'  then private.has_permission(p_gym, 'members.manage')
    when 'trainer' then private.has_permission(p_gym, 'trainers.manage')
    when 'admin'   then private.gym_role(p_gym) = 'owner'
    else false  -- owner invites are created only by platform admins via platform_create_gym()
  end;
$$;

-- -----------------------------------------------------------------------------
-- Grants. RLS below decides which rows; anon gets nothing.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
revoke all on all tables in schema private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Enable RLS everywhere.
-- -----------------------------------------------------------------------------
alter table public.profiles                   enable row level security;
alter table public.profile_details            enable row level security;
alter table public.platform_admins            enable row level security;
alter table public.subscription_plans         enable row level security;
alter table public.gyms                       enable row level security;
alter table public.gym_settings               enable row level security;
alter table public.subscriptions              enable row level security;
alter table public.membership_plans           enable row level security;
alter table public.gym_memberships            enable row level security;
alter table public.gym_invites                enable row level security;
alter table public.trainer_profiles           enable row level security;
alter table public.trainer_assignments        enable row level security;
alter table public.audit_logs                 enable row level security;
alter table public.exercises                  enable row level security;
alter table public.workout_templates          enable row level security;
alter table public.workout_template_exercises enable row level security;
alter table public.assigned_workouts          enable row level security;
alter table public.workout_sessions           enable row level security;
alter table public.workout_session_sets       enable row level security;
alter table public.body_metrics               enable row level security;
alter table public.member_goals               enable row level security;
alter table public.attendance_records         enable row level security;
alter table public.point_rules                enable row level security;
alter table public.points_transactions        enable row level security;
alter table public.challenges                 enable row level security;
alter table public.challenge_participants     enable row level security;
alter table public.rewards                    enable row level security;
alter table public.reward_redemptions         enable row level security;
alter table public.announcements              enable row level security;
alter table public.community_posts            enable row level security;
alter table public.notifications              enable row level security;

-- -----------------------------------------------------------------------------
-- Identity
-- -----------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_gym_with(id) or private.is_platform_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy profile_details_select on public.profile_details for select to authenticated
  using (private.can_view_person(user_id));
create policy profile_details_update_self on public.profile_details for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy platform_admins_select_self on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- SaaS / tenants
-- -----------------------------------------------------------------------------
create policy subscription_plans_select on public.subscription_plans for select to authenticated
  using (is_active or private.is_platform_admin());
create policy subscription_plans_admin on public.subscription_plans for all to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());

-- Any membership (even suspended gyms) lets the user see the gym row, so the UI can explain why.
create policy gyms_select on public.gyms for select to authenticated
  using (
    exists (select 1 from public.gym_memberships m where m.gym_id = gyms.id and m.user_id = (select auth.uid()))
    or private.is_platform_admin()
  );
create policy gyms_update on public.gyms for update to authenticated
  using (private.has_permission(id, 'settings.manage') or private.is_platform_admin())
  with check (private.has_permission(id, 'settings.manage') or private.is_platform_admin());
-- Gyms are created through create_gym()/platform_create_gym(); no direct INSERT policy.

create policy gym_settings_select on public.gym_settings for select to authenticated
  using (private.is_gym_member(gym_id));
create policy gym_settings_update on public.gym_settings for update to authenticated
  using (private.has_permission(gym_id, 'settings.manage'))
  with check (private.has_permission(gym_id, 'settings.manage'));

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (exists (select 1 from public.gym_memberships m
                 where m.gym_id = subscriptions.gym_id and m.user_id = (select auth.uid()) and m.role = 'owner')
         or private.is_platform_admin());
create policy subscriptions_admin_update on public.subscriptions for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());

create policy membership_plans_select on public.membership_plans for select to authenticated
  using (private.is_gym_member(gym_id));
create policy membership_plans_write on public.membership_plans for all to authenticated
  using (private.has_permission(gym_id, 'settings.manage'))
  with check (private.has_permission(gym_id, 'settings.manage'));

-- -----------------------------------------------------------------------------
-- Memberships, invites, trainers
-- -----------------------------------------------------------------------------
create policy gym_memberships_select on public.gym_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_permission(gym_id, 'members.manage')
    or private.has_permission(gym_id, 'trainers.manage')
    or (role in ('owner', 'admin', 'trainer') and private.is_gym_member(gym_id))
    or private.trains_member(gym_id, user_id)
  );
-- Role/permission changes are further restricted by the guard trigger in 0005.
create policy gym_memberships_update on public.gym_memberships for update to authenticated
  using (private.has_permission(gym_id, 'members.manage') or private.has_permission(gym_id, 'trainers.manage'))
  with check (private.has_permission(gym_id, 'members.manage') or private.has_permission(gym_id, 'trainers.manage'));
create policy gym_memberships_delete on public.gym_memberships for delete to authenticated
  using (private.gym_role(gym_id) = 'owner' and role <> 'owner');

create policy gym_invites_select on public.gym_invites for select to authenticated
  using (private.can_invite(gym_id, role));
create policy gym_invites_insert on public.gym_invites for insert to authenticated
  with check (private.can_invite(gym_id, role) and created_by = (select auth.uid()) and use_count = 0);
create policy gym_invites_update on public.gym_invites for update to authenticated
  using (private.can_invite(gym_id, role)) with check (private.can_invite(gym_id, role));
create policy gym_invites_delete on public.gym_invites for delete to authenticated
  using (private.can_invite(gym_id, role));

create policy trainer_profiles_select on public.trainer_profiles for select to authenticated
  using (private.is_gym_member(gym_id));
create policy trainer_profiles_update on public.trainer_profiles for update to authenticated
  using ((user_id = (select auth.uid()) and private.is_gym_staff(gym_id)) or private.has_permission(gym_id, 'trainers.manage'))
  with check ((user_id = (select auth.uid()) and private.is_gym_staff(gym_id)) or private.has_permission(gym_id, 'trainers.manage'));
create policy trainer_profiles_insert on public.trainer_profiles for insert to authenticated
  with check (private.has_permission(gym_id, 'trainers.manage'));

create policy trainer_assignments_select on public.trainer_assignments for select to authenticated
  using (trainer_id = (select auth.uid()) or member_id = (select auth.uid())
         or private.has_permission(gym_id, 'trainers.manage') or private.has_permission(gym_id, 'members.manage'));
create policy trainer_assignments_insert on public.trainer_assignments for insert to authenticated
  with check (private.has_permission(gym_id, 'trainers.manage'));
create policy trainer_assignments_delete on public.trainer_assignments for delete to authenticated
  using (private.has_permission(gym_id, 'trainers.manage'));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((gym_id is not null and private.gym_role(gym_id) = 'owner') or private.is_platform_admin());

-- -----------------------------------------------------------------------------
-- Training
-- -----------------------------------------------------------------------------
create policy exercises_select on public.exercises for select to authenticated
  using (gym_id is null or private.is_gym_member(gym_id));
create policy exercises_insert on public.exercises for insert to authenticated
  with check ((gym_id is not null and private.can_manage_training(gym_id)) or (gym_id is null and private.is_platform_admin()));
create policy exercises_update on public.exercises for update to authenticated
  using ((gym_id is not null and private.can_manage_training(gym_id)) or (gym_id is null and private.is_platform_admin()))
  with check ((gym_id is not null and private.can_manage_training(gym_id)) or (gym_id is null and private.is_platform_admin()));
create policy exercises_delete on public.exercises for delete to authenticated
  using ((gym_id is not null and private.has_permission(gym_id, 'workouts.manage')) or (gym_id is null and private.is_platform_admin()));

create policy workout_templates_select on public.workout_templates for select to authenticated
  using (
    private.is_gym_staff(gym_id)
    or exists (select 1 from public.assigned_workouts a
               where a.template_id = workout_templates.id and a.member_id = (select auth.uid()))
  );
create policy workout_templates_insert on public.workout_templates for insert to authenticated
  with check (private.can_manage_training(gym_id));
create policy workout_templates_update on public.workout_templates for update to authenticated
  using (private.has_permission(gym_id, 'workouts.manage') or (created_by = (select auth.uid()) and private.can_manage_training(gym_id)))
  with check (private.can_manage_training(gym_id));
create policy workout_templates_delete on public.workout_templates for delete to authenticated
  using (private.has_permission(gym_id, 'workouts.manage') or (created_by = (select auth.uid()) and private.can_manage_training(gym_id)));

create policy workout_template_exercises_select on public.workout_template_exercises for select to authenticated
  using (exists (select 1 from public.workout_templates t where t.id = workout_template_exercises.template_id));  -- inherits template RLS
create policy workout_template_exercises_write on public.workout_template_exercises for all to authenticated
  using (private.has_permission(gym_id, 'workouts.manage')
         or exists (select 1 from public.workout_templates t
                    where t.id = workout_template_exercises.template_id and t.created_by = (select auth.uid()) and private.can_manage_training(t.gym_id)))
  with check (private.has_permission(gym_id, 'workouts.manage')
         or exists (select 1 from public.workout_templates t
                    where t.id = workout_template_exercises.template_id and t.created_by = (select auth.uid()) and private.can_manage_training(t.gym_id)));

create policy assigned_workouts_select on public.assigned_workouts for select to authenticated
  using (member_id = (select auth.uid())
         or private.has_permission(gym_id, 'workouts.manage')
         or private.has_permission(gym_id, 'members.manage')
         or private.trains_member(gym_id, member_id));
create policy assigned_workouts_write on public.assigned_workouts for all to authenticated
  using (private.has_permission(gym_id, 'workouts.manage') or private.trains_member(gym_id, member_id))
  with check (private.has_permission(gym_id, 'workouts.manage') or private.trains_member(gym_id, member_id));

create policy workout_sessions_select on public.workout_sessions for select to authenticated
  using (member_id = (select auth.uid()) or private.can_view_member(gym_id, member_id));
create policy workout_sessions_insert on public.workout_sessions for insert to authenticated
  with check (member_id = (select auth.uid()) and private.is_gym_member(gym_id));
create policy workout_sessions_update on public.workout_sessions for update to authenticated
  using (member_id = (select auth.uid()) and private.is_gym_member(gym_id))
  with check (member_id = (select auth.uid()) and private.is_gym_member(gym_id));
create policy workout_sessions_delete on public.workout_sessions for delete to authenticated
  using (member_id = (select auth.uid()) and status = 'in_progress');

create policy workout_session_sets_select on public.workout_session_sets for select to authenticated
  using (exists (select 1 from public.workout_sessions s where s.id = workout_session_sets.session_id));  -- inherits session RLS
create policy workout_session_sets_write on public.workout_session_sets for all to authenticated
  using (exists (select 1 from public.workout_sessions s
                 where s.id = workout_session_sets.session_id and s.member_id = (select auth.uid()) and private.is_gym_member(s.gym_id)))
  with check (exists (select 1 from public.workout_sessions s
                 where s.id = workout_session_sets.session_id and s.gym_id = workout_session_sets.gym_id
                   and s.member_id = (select auth.uid()) and private.is_gym_member(s.gym_id)));

create policy body_metrics_select on public.body_metrics for select to authenticated
  using (member_id = (select auth.uid()) or private.can_view_member(gym_id, member_id));
create policy body_metrics_write on public.body_metrics for all to authenticated
  using (member_id = (select auth.uid()) and private.is_gym_member(gym_id))
  with check (member_id = (select auth.uid()) and private.is_gym_member(gym_id));

create policy member_goals_select on public.member_goals for select to authenticated
  using (member_id = (select auth.uid()) or private.can_view_member(gym_id, member_id));
create policy member_goals_write on public.member_goals for all to authenticated
  using (member_id = (select auth.uid()) and private.is_gym_member(gym_id))
  with check (member_id = (select auth.uid()) and private.is_gym_member(gym_id));

-- -----------------------------------------------------------------------------
-- Engagement
-- -----------------------------------------------------------------------------
create policy attendance_select on public.attendance_records for select to authenticated
  using (member_id = (select auth.uid())
         or private.has_permission(gym_id, 'attendance.manage')
         or private.has_permission(gym_id, 'analytics.view')
         or private.can_view_member(gym_id, member_id));
-- Manual check-in by staff. Members check in only through check_in(token).
create policy attendance_insert_staff on public.attendance_records for insert to authenticated
  with check (private.has_permission(gym_id, 'attendance.manage') and method = 'manual' and recorded_by = (select auth.uid()));
create policy attendance_delete_staff on public.attendance_records for delete to authenticated
  using (private.has_permission(gym_id, 'attendance.manage'));

create policy point_rules_select on public.point_rules for select to authenticated
  using (private.is_gym_member(gym_id));
create policy point_rules_update on public.point_rules for update to authenticated
  using (private.has_permission(gym_id, 'rewards.manage')) with check (private.has_permission(gym_id, 'rewards.manage'));

-- Ledger: read-only for users. No INSERT/UPDATE/DELETE policies exist on purpose.
create policy points_transactions_select on public.points_transactions for select to authenticated
  using (member_id = (select auth.uid()) or private.has_permission(gym_id, 'rewards.manage') or private.has_permission(gym_id, 'members.manage'));

create policy challenges_select on public.challenges for select to authenticated
  using ((is_published and private.is_gym_member(gym_id)) or private.has_permission(gym_id, 'challenges.manage'));
create policy challenges_write on public.challenges for all to authenticated
  using (private.has_permission(gym_id, 'challenges.manage')) with check (private.has_permission(gym_id, 'challenges.manage'));

create policy challenge_participants_select on public.challenge_participants for select to authenticated
  using (private.is_gym_member(gym_id));
create policy challenge_participants_join on public.challenge_participants for insert to authenticated
  with check (
    member_id = (select auth.uid()) and progress = 0 and completed_at is null
    and private.is_gym_member(gym_id)
    and exists (select 1 from public.challenges c
                where c.id = challenge_participants.challenge_id and c.gym_id = challenge_participants.gym_id
                  and c.is_published and c.ends_on >= current_date)
  );
create policy challenge_participants_leave on public.challenge_participants for delete to authenticated
  using (member_id = (select auth.uid()) and completed_at is null);
create policy challenge_participants_manage on public.challenge_participants for update to authenticated
  using (private.has_permission(gym_id, 'challenges.manage')) with check (private.has_permission(gym_id, 'challenges.manage'));

create policy rewards_select on public.rewards for select to authenticated
  using ((is_active and private.is_gym_member(gym_id)) or private.has_permission(gym_id, 'rewards.manage'));
create policy rewards_write on public.rewards for all to authenticated
  using (private.has_permission(gym_id, 'rewards.manage')) with check (private.has_permission(gym_id, 'rewards.manage'));

-- Redemptions are created/reviewed via redeem_reward()/review_redemption().
create policy reward_redemptions_select on public.reward_redemptions for select to authenticated
  using (member_id = (select auth.uid()) or private.has_permission(gym_id, 'rewards.manage'));

create policy announcements_select on public.announcements for select to authenticated
  using (
    private.has_permission(gym_id, 'community.manage')
    or (published_at <= now() and (
          (audience = 'all' and private.is_gym_member(gym_id))
       or (audience = 'members' and private.is_gym_member(gym_id))
       or (audience = 'staff' and private.is_gym_staff(gym_id))))
  );
create policy announcements_write on public.announcements for all to authenticated
  using (private.has_permission(gym_id, 'community.manage')) with check (private.has_permission(gym_id, 'community.manage'));

create policy community_posts_select on public.community_posts for select to authenticated
  using ((not is_hidden and private.is_gym_member(gym_id))
         or author_id = (select auth.uid())
         or private.has_permission(gym_id, 'community.manage'));
create policy community_posts_insert on public.community_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and not is_hidden and private.is_gym_member(gym_id)
              and (kind <> 'event' or private.is_gym_staff(gym_id)));
create policy community_posts_update on public.community_posts for update to authenticated
  using ((author_id = (select auth.uid()) and private.is_gym_member(gym_id)) or private.has_permission(gym_id, 'community.manage'))
  with check ((author_id = (select auth.uid()) and not is_hidden and private.is_gym_member(gym_id)) or private.has_permission(gym_id, 'community.manage'));
create policy community_posts_delete on public.community_posts for delete to authenticated
  using (author_id = (select auth.uid()) or private.has_permission(gym_id, 'community.manage'));

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
