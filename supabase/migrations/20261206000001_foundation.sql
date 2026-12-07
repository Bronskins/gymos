-- =============================================================================
-- GymOS · 0001 · Foundation
-- Identity, tenancy (gyms + memberships) and SaaS billing tables.
-- Security policies live in 0004_security.sql so they can be reviewed together.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Private schema: helper functions and secrets. Never exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.gym_role as enum ('owner', 'admin', 'trainer', 'member');
create type public.membership_status as enum ('active', 'inactive', 'suspended', 'pending');
create type public.gym_status as enum ('trial', 'active', 'suspended', 'archived');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');

-- Generic updated_at maintenance.
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Identity
-- -----------------------------------------------------------------------------

-- Public-facing profile (name + avatar). Visible to people who share a gym.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 1024),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Private personal data. Visible to the user, gym managers and assigned trainers.
create table public.profile_details (
  user_id             uuid primary key references public.profiles (id) on delete cascade,
  email               text,
  phone               text check (phone is null or char_length(phone) <= 40),
  birth_date          date,
  gender              text check (gender is null or gender in ('female', 'male', 'non_binary', 'prefer_not_to_say')),
  height_cm           numeric(5, 1) check (height_cm is null or height_cm between 50 and 260),
  fitness_goals       text check (fitness_goals is null or char_length(fitness_goals) <= 1000),
  notification_prefs  jsonb not null default '{"announcements": true, "challenges": true, "workouts": true}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- GymOS staff (super admins). Rows are only ever inserted with the service role / SQL.
create table public.platform_admins (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- SaaS plans and gyms (tenants)
-- -----------------------------------------------------------------------------
create table public.subscription_plans (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique check (code ~ '^[a-z0-9_]{2,32}$'),
  name              text not null check (char_length(name) between 2 and 60),
  description       text,
  price_cents       integer not null default 0 check (price_cents >= 0),
  currency          char(3) not null default 'USD',
  billing_interval  text not null default 'month' check (billing_interval in ('month', 'year')),
  max_members       integer check (max_members is null or max_members > 0),
  max_trainers      integer check (max_trainers is null or max_trainers > 0),
  features          text[] not null default '{}',
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.gyms (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46})[a-z0-9]$'),
  name             text not null check (char_length(name) between 2 and 80),
  status           public.gym_status not null default 'trial',
  description      text check (description is null or char_length(description) <= 1000),
  logo_url         text,
  cover_url        text,
  brand_primary    text not null default '#8B5CF6' check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  brand_secondary  text not null default '#A78BFA' check (brand_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  email            text,
  phone            text,
  website          text,
  address          text,
  city             text,
  country          text,
  timezone         text not null default 'UTC',
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.gym_settings (
  gym_id                   uuid primary key references public.gyms (id) on delete cascade,
  inactivity_warning_days  integer not null default 7 check (inactivity_warning_days between 1 and 365),
  inactivity_alert_days    integer not null default 14 check (inactivity_alert_days between 1 and 365),
  weekly_visit_target      integer not null default 3 check (weekly_visit_target between 1 and 7),
  qr_token_ttl_seconds     integer not null default 60 check (qr_token_ttl_seconds between 15 and 600),
  units                    text not null default 'metric' check (units in ('metric', 'imperial')),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint inactivity_thresholds_ordered check (inactivity_alert_days > inactivity_warning_days)
);

-- Per-gym HMAC secret used to sign check-in QR tokens. Lives in the private schema.
create table private.gym_secrets (
  gym_id      uuid primary key references public.gyms (id) on delete cascade,
  qr_secret   bytea not null default extensions.gen_random_bytes(32),
  rotated_at  timestamptz not null default now()
);

create table public.subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  gym_id                    uuid not null unique references public.gyms (id) on delete cascade,
  plan_id                   uuid not null references public.subscription_plans (id),
  status                    public.subscription_status not null default 'trialing',
  trial_ends_at             timestamptz,
  current_period_start      timestamptz,
  current_period_end        timestamptz,
  cancel_at_period_end      boolean not null default false,
  -- Payment gateway integration points (Stripe, Mercado Pago, ...). Unused until a provider is wired.
  provider                  text,
  provider_customer_id      text,
  provider_subscription_id  text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- Plans a gym sells to its own members (not GymOS plans).
create table public.membership_plans (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references public.gyms (id) on delete cascade,
  name           text not null check (char_length(name) between 2 and 60),
  description    text,
  price_cents    integer not null default 0 check (price_cents >= 0),
  currency       char(3) not null default 'USD',
  duration_days  integer not null default 30 check (duration_days between 1 and 3650),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (gym_id, id)
);

-- -----------------------------------------------------------------------------
-- Memberships: the user <-> gym relationship and the source of every gym role.
-- -----------------------------------------------------------------------------
create table public.gym_memberships (
  id                  uuid primary key default gen_random_uuid(),
  gym_id              uuid not null references public.gyms (id) on delete cascade,
  user_id             uuid not null references public.profiles (id) on delete cascade,
  role                public.gym_role not null default 'member',
  status              public.membership_status not null default 'active',
  -- Fine-grained permissions, only meaningful for role = 'admin'. Owners implicitly hold all.
  permissions         text[] not null default '{}' check (permissions <@ array[
                        'members.manage', 'trainers.manage', 'workouts.manage', 'attendance.manage',
                        'challenges.manage', 'rewards.manage', 'community.manage', 'analytics.view',
                        'settings.manage']::text[]),
  membership_plan_id  uuid,
  joined_at           timestamptz not null default now(),
  expires_at          timestamptz,
  notes               text check (notes is null or char_length(notes) <= 2000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (gym_id, user_id),
  foreign key (gym_id, membership_plan_id) references public.membership_plans (gym_id, id) on delete set null (membership_plan_id)
);
create index gym_memberships_user_idx on public.gym_memberships (user_id);
create index gym_memberships_gym_role_idx on public.gym_memberships (gym_id, role, status);

create table public.gym_invites (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references public.gyms (id) on delete cascade,
  code        text not null unique default upper(encode(extensions.gen_random_bytes(6), 'hex')),
  role        public.gym_role not null default 'member',
  label       text check (label is null or char_length(label) <= 80),
  max_uses    integer check (max_uses is null or max_uses > 0),
  use_count   integer not null default 0 check (use_count >= 0),
  expires_at  timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index gym_invites_gym_idx on public.gym_invites (gym_id);

create table public.trainer_profiles (
  id                    uuid primary key default gen_random_uuid(),
  gym_id                uuid not null,
  user_id               uuid not null,
  bio                   text check (bio is null or char_length(bio) <= 2000),
  specialties           text[] not null default '{}',
  certifications        text check (certifications is null or char_length(certifications) <= 1000),
  is_accepting_clients  boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (gym_id, user_id),
  foreign key (gym_id, user_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);

create table public.trainer_assignments (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null,
  trainer_id   uuid not null,
  member_id    uuid not null,
  assigned_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (gym_id, trainer_id, member_id),
  check (trainer_id <> member_id),
  foreign key (gym_id, trainer_id) references public.gym_memberships (gym_id, user_id) on delete cascade,
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index trainer_assignments_member_idx on public.trainer_assignments (gym_id, member_id);

-- -----------------------------------------------------------------------------
-- Audit log (append-only; written by triggers and security-definer functions)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid references public.gyms (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_gym_created_idx on public.audit_logs (gym_id, created_at desc);

-- updated_at triggers
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger profile_details_touch before update on public.profile_details for each row execute function private.touch_updated_at();
create trigger subscription_plans_touch before update on public.subscription_plans for each row execute function private.touch_updated_at();
create trigger gyms_touch before update on public.gyms for each row execute function private.touch_updated_at();
create trigger gym_settings_touch before update on public.gym_settings for each row execute function private.touch_updated_at();
create trigger subscriptions_touch before update on public.subscriptions for each row execute function private.touch_updated_at();
create trigger membership_plans_touch before update on public.membership_plans for each row execute function private.touch_updated_at();
create trigger gym_memberships_touch before update on public.gym_memberships for each row execute function private.touch_updated_at();
create trigger trainer_profiles_touch before update on public.trainer_profiles for each row execute function private.touch_updated_at();

-- Default GymOS plans (configuration, not demo data). Editable by platform admins.
insert into public.subscription_plans (code, name, description, price_cents, max_members, max_trainers, features, sort_order) values
  ('starter',    'Starter',    'For boutique studios getting started.',        4900,  150,  3,    array['Member app', 'QR attendance', 'Workout builder'], 1),
  ('pro',        'Pro',        'For growing gyms that run challenges.',        9900,  500,  10,   array['Everything in Starter', 'Challenges & rewards', 'Analytics'], 2),
  ('premium',    'Premium',    'For established gyms with large communities.', 19900, 2000, 40,   array['Everything in Pro', 'Custom branding', 'Priority support'], 3),
  ('enterprise', 'Enterprise', 'Multi-location operators. Custom pricing.',    0,     null, null, array['Everything in Premium', 'Dedicated success manager', 'Custom integrations'], 4);
