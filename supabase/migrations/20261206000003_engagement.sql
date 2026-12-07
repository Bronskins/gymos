-- =============================================================================
-- GymOS · 0003 · Engagement
-- Attendance, points ledger, challenges, rewards, community and notifications.
-- =============================================================================

create table public.attendance_records (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null,
  member_id      uuid not null,
  checked_in_at  timestamptz not null default now(),
  -- Calendar day in the gym's timezone. Set by trigger; never trusted from clients.
  local_date     date not null,
  method         text not null default 'qr' check (method in ('qr', 'manual', 'device')),
  token_nonce    text,
  recorded_by    uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  -- One attendance per member per gym per day: prevents duplicate check-ins and duplicate rewards.
  unique (gym_id, member_id, local_date),
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index attendance_gym_date_idx on public.attendance_records (gym_id, local_date desc);
create index attendance_member_idx on public.attendance_records (gym_id, member_id, local_date desc);

-- Configurable points per event type, per gym.
create table public.point_rules (
  gym_id      uuid not null references public.gyms (id) on delete cascade,
  event_type  text not null check (event_type in ('attendance', 'workout_completed', 'weekly_streak', 'challenge_completed')),
  points      integer not null check (points between 0 and 10000),
  is_active   boolean not null default true,
  updated_at  timestamptz not null default now(),
  primary key (gym_id, event_type)
);

-- Append-only ledger. Balance = SUM(amount). Rows are never updated or deleted by users.
create table public.points_transactions (
  id               uuid primary key default gen_random_uuid(),
  gym_id           uuid not null,
  member_id        uuid not null,
  amount           integer not null check (amount <> 0),
  event_type       text not null check (event_type in (
                     'attendance', 'workout_completed', 'weekly_streak', 'challenge_completed',
                     'reward_redemption', 'reward_refund', 'manual_adjustment')),
  source_id        uuid,
  -- Uniqueness of (gym_id, idempotency_key) makes every automatic award exactly-once.
  idempotency_key  text not null,
  note             text check (note is null or char_length(note) <= 300),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (gym_id, idempotency_key),
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index points_transactions_member_idx on public.points_transactions (gym_id, member_id, created_at desc);

create table public.challenges (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references public.gyms (id) on delete cascade,
  title          text not null check (char_length(title) between 3 and 100),
  description    text check (description is null or char_length(description) <= 2000),
  -- 'individual': each participant must reach target. 'group': participants reach it together.
  scope          text not null default 'individual' check (scope in ('individual', 'group')),
  -- attendance/workouts progress is computed automatically from real activity; manual is staff-updated.
  metric         text not null default 'attendance' check (metric in ('attendance', 'workouts', 'manual')),
  target_value   integer not null check (target_value between 1 and 100000),
  starts_on      date not null,
  ends_on        date not null,
  points_reward  integer not null default 0 check (points_reward between 0 and 100000),
  is_published   boolean not null default true,
  completed_at   timestamptz,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (gym_id, id),
  check (ends_on >= starts_on)
);
create index challenges_gym_dates_idx on public.challenges (gym_id, ends_on desc);

create table public.challenge_participants (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null,
  challenge_id  uuid not null,
  member_id     uuid not null,
  progress      integer not null default 0 check (progress >= 0),
  completed_at  timestamptz,
  joined_at     timestamptz not null default now(),
  unique (challenge_id, member_id),
  foreign key (gym_id, challenge_id) references public.challenges (gym_id, id) on delete cascade,
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index challenge_participants_member_idx on public.challenge_participants (gym_id, member_id);

create table public.rewards (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references public.gyms (id) on delete cascade,
  name         text not null check (char_length(name) between 2 and 80),
  description  text check (description is null or char_length(description) <= 1000),
  image_url    text,
  points_cost  integer not null check (points_cost between 1 and 1000000),
  stock        integer check (stock is null or stock >= 0),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (gym_id, id)
);

create table public.reward_redemptions (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null,
  reward_id    uuid not null,
  member_id    uuid not null,
  points_cost  integer not null check (points_cost > 0),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'fulfilled', 'rejected')),
  reviewed_by  uuid references public.profiles (id) on delete set null,
  reviewed_at  timestamptz,
  notes        text check (notes is null or char_length(notes) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (gym_id, reward_id) references public.rewards (gym_id, id) on delete cascade,
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index reward_redemptions_gym_status_idx on public.reward_redemptions (gym_id, status, created_at desc);

create table public.announcements (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references public.gyms (id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 120),
  body          text not null check (char_length(body) between 1 and 5000),
  audience      text not null default 'all' check (audience in ('all', 'members', 'staff')),
  is_pinned     boolean not null default false,
  published_at  timestamptz not null default now(),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index announcements_gym_idx on public.announcements (gym_id, published_at desc);

create table public.community_posts (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null,
  author_id   uuid not null,
  kind        text not null default 'post' check (kind in ('post', 'achievement', 'event')),
  body        text not null check (char_length(body) between 1 and 2000),
  event_at    timestamptz,
  is_hidden   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (gym_id, author_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index community_posts_gym_idx on public.community_posts (gym_id, created_at desc);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid references public.gyms (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);

create trigger point_rules_touch before update on public.point_rules for each row execute function private.touch_updated_at();
create trigger challenges_touch before update on public.challenges for each row execute function private.touch_updated_at();
create trigger rewards_touch before update on public.rewards for each row execute function private.touch_updated_at();
create trigger reward_redemptions_touch before update on public.reward_redemptions for each row execute function private.touch_updated_at();
create trigger announcements_touch before update on public.announcements for each row execute function private.touch_updated_at();
create trigger community_posts_touch before update on public.community_posts for each row execute function private.touch_updated_at();

-- Balances derived from the ledger. security_invoker => the caller's RLS applies.
create view public.member_point_balances
with (security_invoker = true) as
select
  gym_id,
  member_id,
  coalesce(sum(amount), 0)::integer                             as balance,
  coalesce(sum(amount) filter (where amount > 0 and event_type <> 'reward_refund'), 0)::integer as lifetime_earned
from public.points_transactions
group by gym_id, member_id;
