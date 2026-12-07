-- =============================================================================
-- GymOS · 0002 · Training
-- Exercise library, workout templates, assignments, logged sessions and progress.
-- Every tenant-owned row carries gym_id; composite foreign keys guarantee that
-- referenced rows belong to the same gym (cross-tenant references are impossible).
-- =============================================================================

-- gym_id NULL = global GymOS library (read-only for gyms, managed by platform admins).
create table public.exercises (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid references public.gyms (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 100),
  description   text check (description is null or char_length(description) <= 2000),
  instructions  text check (instructions is null or char_length(instructions) <= 4000),
  category      text not null default 'strength' check (category in ('strength', 'cardio', 'mobility', 'core', 'plyometrics', 'other')),
  muscle_group  text check (muscle_group is null or char_length(muscle_group) <= 60),
  equipment     text check (equipment is null or char_length(equipment) <= 60),
  image_url     text check (image_url is null or char_length(image_url) <= 1024),
  video_url     text check (video_url is null or char_length(video_url) <= 1024),
  is_archived   boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index exercises_gym_idx on public.exercises (gym_id, is_archived, name);

create table public.workout_templates (
  id                 uuid primary key default gen_random_uuid(),
  gym_id             uuid not null references public.gyms (id) on delete cascade,
  name               text not null check (char_length(name) between 2 and 100),
  description        text check (description is null or char_length(description) <= 2000),
  level              text not null default 'intermediate' check (level in ('beginner', 'intermediate', 'advanced')),
  goal               text check (goal is null or char_length(goal) <= 60),
  estimated_minutes  integer check (estimated_minutes is null or estimated_minutes between 5 and 300),
  is_archived        boolean not null default false,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (gym_id, id)
);
create index workout_templates_gym_idx on public.workout_templates (gym_id, is_archived);

create table public.workout_template_exercises (
  id                uuid primary key default gen_random_uuid(),
  gym_id            uuid not null,
  template_id       uuid not null,
  exercise_id       uuid not null references public.exercises (id) on delete restrict,
  position          integer not null default 0 check (position >= 0),
  sets              integer not null default 3 check (sets between 1 and 20),
  reps_min          integer check (reps_min is null or reps_min between 1 and 200),
  reps_max          integer check (reps_max is null or reps_max between 1 and 200),
  rest_seconds      integer check (rest_seconds is null or rest_seconds between 0 and 900),
  target_weight_kg  numeric(6, 2) check (target_weight_kg is null or target_weight_kg between 0 and 1000),
  duration_seconds  integer check (duration_seconds is null or duration_seconds between 1 and 14400),
  notes             text check (notes is null or char_length(notes) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (reps_max is null or reps_min is null or reps_max >= reps_min),
  foreign key (gym_id, template_id) references public.workout_templates (gym_id, id) on delete cascade
);
create index workout_template_exercises_template_idx on public.workout_template_exercises (template_id, position);

create table public.assigned_workouts (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null,
  template_id   uuid not null,
  member_id     uuid not null,
  assigned_by   uuid references public.profiles (id) on delete set null,
  starts_on     date not null default current_date,
  ends_on       date,
  days_of_week  smallint[] not null default '{}' check (days_of_week <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  notes         text check (notes is null or char_length(notes) <= 1000),
  status        text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (gym_id, id),
  check (ends_on is null or ends_on >= starts_on),
  foreign key (gym_id, template_id) references public.workout_templates (gym_id, id) on delete cascade,
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index assigned_workouts_member_idx on public.assigned_workouts (gym_id, member_id, status);

create table public.workout_sessions (
  id                   uuid primary key default gen_random_uuid(),
  gym_id               uuid not null,
  member_id            uuid not null,
  template_id          uuid,
  assigned_workout_id  uuid,
  title                text not null check (char_length(title) between 1 and 100),
  status               text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  started_at           timestamptz not null default now(),
  completed_at         timestamptz,
  perceived_effort     smallint check (perceived_effort is null or perceived_effort between 1 and 10),
  notes                text check (notes is null or char_length(notes) <= 2000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (gym_id, id),
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade,
  foreign key (gym_id, template_id) references public.workout_templates (gym_id, id) on delete set null (template_id),
  foreign key (gym_id, assigned_workout_id) references public.assigned_workouts (gym_id, id) on delete set null (assigned_workout_id)
);
create index workout_sessions_member_idx on public.workout_sessions (gym_id, member_id, started_at desc);

-- One row per performed set.
create table public.workout_session_sets (
  id                uuid primary key default gen_random_uuid(),
  gym_id            uuid not null,
  session_id        uuid not null,
  exercise_id       uuid not null references public.exercises (id) on delete restrict,
  set_number        integer not null check (set_number between 1 and 50),
  reps              integer check (reps is null or reps between 0 and 1000),
  weight_kg         numeric(6, 2) check (weight_kg is null or weight_kg between 0 and 1000),
  duration_seconds  integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  created_at        timestamptz not null default now(),
  foreign key (gym_id, session_id) references public.workout_sessions (gym_id, id) on delete cascade
);
create index workout_session_sets_session_idx on public.workout_session_sets (session_id, exercise_id, set_number);

-- Body weight and measurements.
create table public.body_metrics (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null,
  member_id     uuid not null,
  recorded_on   date not null default current_date,
  weight_kg     numeric(5, 2) check (weight_kg is null or weight_kg between 20 and 400),
  body_fat_pct  numeric(4, 1) check (body_fat_pct is null or body_fat_pct between 2 and 70),
  chest_cm      numeric(5, 1) check (chest_cm is null or chest_cm between 30 and 250),
  waist_cm      numeric(5, 1) check (waist_cm is null or waist_cm between 30 and 250),
  hips_cm       numeric(5, 1) check (hips_cm is null or hips_cm between 30 and 250),
  arm_cm        numeric(5, 1) check (arm_cm is null or arm_cm between 10 and 100),
  thigh_cm      numeric(5, 1) check (thigh_cm is null or thigh_cm between 20 and 150),
  notes         text check (notes is null or char_length(notes) <= 500),
  created_at    timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);
create index body_metrics_member_idx on public.body_metrics (gym_id, member_id, recorded_on desc);

create table public.member_goals (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null,
  member_id     uuid not null,
  title         text not null check (char_length(title) between 2 and 120),
  target_value  numeric(8, 2),
  unit          text check (unit is null or char_length(unit) <= 20),
  due_on        date,
  status        text not null default 'active' check (status in ('active', 'achieved', 'abandoned')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.gym_memberships (gym_id, user_id) on delete cascade
);

create trigger exercises_touch before update on public.exercises for each row execute function private.touch_updated_at();
create trigger workout_templates_touch before update on public.workout_templates for each row execute function private.touch_updated_at();
create trigger workout_template_exercises_touch before update on public.workout_template_exercises for each row execute function private.touch_updated_at();
create trigger assigned_workouts_touch before update on public.assigned_workouts for each row execute function private.touch_updated_at();
create trigger workout_sessions_touch before update on public.workout_sessions for each row execute function private.touch_updated_at();
create trigger member_goals_touch before update on public.member_goals for each row execute function private.touch_updated_at();
