# GymOS — Development Log & Handoff

> **For a new Claude session:** read this file first, then continue from "Next steps".
> Original brief: "GymOS — Master Development Prompt" (multi-tenant gym SaaS: member app, gym admin,
> trainer interface, super-admin console, AI-ready service layer). Brand: bg #09090D, card #191923,
> primary #8B5CF6 / #A78BFA / #C4B5FD, dark mode default. Rules: no fake persistence, no fake metrics,
> no fabricated AI output, enforce permissions in DB + server, ask before destructive ops / deploys.

## Environment notes
- Node is a portable install: prefix commands with
  `$env:Path += ";$env:LOCALAPPDATA\Programs\nodejs"` (PowerShell) or
  `PATH="$PATH:/c/Users/brons/AppData/Local/Programs/nodejs"` (bash).
- No Docker → no local Supabase. DB logic is tested with PGlite running the real migrations
  (`tests/db/harness.ts`). `npx vitest run` → **54 tests passing** (as of 2026-12-07, session 4).
- **Supabase project exists** (`https://bjbfqdctxiwnqlqoztes.supabase.co`); `.env.local` has URL + publishable key
  (gitignored). The user pasted the *secret* key in chat on 2026-12-06: it was NOT stored; they were told to rotate
  it. Never ask for it; the app doesn't need it.
- ✅ **Migrations 0001–0012 applied** (session 4, 2026-12-06: all files concatenated in `begin; … commit;`, pasted in
  SQL Editor). Verified via REST: anon gets `42501 permission denied` on tables/private RPCs (by design — anon has no
  table grants), `rpc/preview_invite` returns `[]`. The user's first two "Success" reports were false; always verify.
  Future migrations: paste just the new file in SQL Editor, verify the same way. Auth → URL Configuration: Site URL `http://localhost:3000`, redirect `http://localhost:3000/auth/callback`
  (user says done); then `npm run dev`, user signs up, make them platform admin via SQL Editor:
  `insert into platform_admins (user_id) select id from auth.users where email = '<their email>';`.
  Then smoke-test admin + `/platform` pages in the browser (none verified live yet).
- **Git + GitHub** (session 4, 2026-12-07): private repo `https://github.com/Bronskins/gymos` (branch `main`),
  `core.autocrlf=false`, global `credential.helper manager`. Deploy target: **Vercel Hobby** imported from GitHub
  (auto-deploys on push to main). Env vars on Vercel: the two `NEXT_PUBLIC_SUPABASE_*` + `NEXT_PUBLIC_SITE_URL`
  = the vercel.app URL (inlined at build → redeploy after changing). Supabase Auth URL config must list that domain.
  The user shares the URL with their brother to follow progress; push = publish, so confirm before pushing.
  ✅ Live at **https://gymos-h8b9.vercel.app** (gymos.vercel.app belongs to someone else). Verified 2026-12-07:
  setup notice gone, `/join/<bad code>` shows "invite isn't valid" (DB reachable). Supabase Auth Site URL + redirect
  set to the vercel domain (user says done; localhost redirect kept).
- App shows `SetupNotice` when env vars are missing.
  Env vars used: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`.
  No service-role key needed (privileged ops are SECURITY DEFINER SQL functions).
- Project lives in OneDrive — node_modules syncing may be slow; consider excluding it.

## Stack (actual versions)
Next.js 16.5 (App Router, `src/proxy.ts` instead of middleware, async params/cookies), React 19,
TS, Tailwind v4, shadcn/ui, Lucide, `@supabase/ssr` 0.12 (`auth.getClaims()`), Zod 4
(`z.email()`, `z.uuid()`), React Hook Form, Recharts, TanStack Table **v9** (`useTable`,
`tableFeatures`, `<table.FlexRender>`), `qrcode`, vitest + PGlite.

## Done
### Database (`supabase/migrations/`) — complete for MVP + engagement
- `..0001_foundation` profiles, platform_admins, subscription_plans (starter/pro/premium/enterprise seeded),
  gyms, gym_settings, private.gym_secrets, subscriptions, membership_plans, gym_memberships
  (role + `permissions text[]`), gym_invites, trainer_profiles, trainer_assignments, audit_logs.
- `..0002_training` exercises (gym_id NULL = global), workout_templates (+exercises), assigned_workouts,
  workout_sessions, workout_session_sets, body_metrics, member_goals.
- `..0003_engagement` attendance_records, point_rules, points_transactions (ledger, unique idempotency key),
  challenges (+participants), rewards, reward_redemptions, announcements, community_posts, notifications,
  view member_point_balances.
- `..0004_security` RLS on every table; helpers in `private` schema.
- `..0005_logic` triggers (guards, audit, points, streaks, challenge progress) and RPCs:
  create_gym, platform_create_gym, preview_invite, join_gym, issue_checkin_token, check_in, adjust_points,
  redeem_reward, review_redemption, my_gym_stats, gym_leaderboard, challenge_leaderboard,
  member_activity, gym_overview, platform_overview, platform_gyms.
- `..0006_storage` buckets gym-media, avatars, progress-photos. `..0007` 36 global exercises.
  `..0008` `save_workout_template` RPC. `..0009` `my_progress` RPC. `..0010` workout-assigned notifications.
- `..0011_admin_engagement` guards: challenge `completed_at` is system-owned, metric/scope locked once members joined;
  staff may only change participant `progress`, and only on `manual` challenges; rewards with redemptions can't be
  deleted (the cascade would drop them unrefunded → archive instead). Manual **group** challenges now complete + award.
  RPC `gym_analytics(p_gym, p_days)` (7–365 days): visits, unique visitors, workouts, new members, by weekday/hour
  (gym tz), 12-week series, points earned/spent/adjusted, redemptions by status, challenge joins/completions, top visitors.
- `..0012_platform_console` `platform_issue_owner_invite(p_gym)` (revokes earlier owner links; refused once the gym has
  an owner; owner invite codes are otherwise unreadable, even to platform admins). `platform_gyms()` now returns `owner_id`.
- `..0013_spanish` Spanish notifications trigger, exercise library + plan descriptions in Spanish. **Must be pasted
  into the Supabase SQL Editor** (applied? verify: `rpc`-free check is to log in and open Ejercicios).

### App (`src/`)
- lib: env, supabase clients/proxy, hand-written `database.types.ts`, auth/permissions, auth/session
  (`requireGym`, `requirePlatformAdmin`), `actions.ts` (`runAction`, `check`), format, safe-redirect.
- Shared UI: page-header, stat-card, empty-state, user-avatar, status-badge, field, setup-notice,
  data-table, action-button, image-upload, charts (BarTrend/LineTrend), admin-shell, member-shell.
- Features: auth, gyms (onboarding + settings), members (invites, roles, trainers, points adjust,
  manual check-in), workouts (exercises, templates, assign, session actions + queries),
  attendance (kiosk rotating QR, manual check-in), engagement admin (`features/engagement/admin-actions.ts`,
  `components/challenge-admin.tsx`, `components/reward-admin.tsx`, `challenge-phase.ts`), community admin
  (`saveAnnouncement` / `setAnnouncementPinned` / `deleteAnnouncement`, `components/announcement-dialog.tsx`).
- Routes done: `/`, `/login`, `/signup`, `/forgot-password`, `/auth/callback`, `/onboarding`,
  `/join/[code]`, `/gyms`, `/g/[slug]/{layout,unavailable,kiosk}`,
  admin: overview, members (+detail), trainers, exercises, workouts (+new, +[templateId]),
  attendance (+kiosk redirect), settings, challenges (+[challengeId] with manual progress editor), rewards
  (request queue: approve / delivered / reject-with-refund; catalog CRUD + archive), community (announcements +
  moderation, `?filter=hidden`), analytics (`?days=30|90|365`). Member: all pages (see step 2).
- Platform console `/platform` (layout = `ConsoleShell`, generic sidebar extracted from `AdminShell`): overview
  (contracted MRR labelled as list price, gyms needing an owner / past due), `/platform/gyms` (`?q=`, `?status=`),
  `/platform/gyms/[gymId]` (status with confirm, subscription form, owner invite, audit log), `/platform/plans`
  (CRUD + retire). Code: `features/platform/{schemas,actions,labels}.ts`, `components/{gym-provisioning,gym-controls,plan-dialog}.tsx`.

## Current state
`npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (54) and **`next build`** all pass (2026-12-07, session 4).
- **UI is Spanish (Rioplatense voseo: "Ingresá", "Registrate")** since session 4. No i18n library: strings are written in
  Spanish directly. Keep new UI text in Spanish. Pieces: `lib/zod.ts` (import `z` from here: sets `z.locales.es()`),
  `lib/db-messages.ts` (SQL `raise exception` messages stay English in the DB and are translated in `toUserMessage`;
  `tests/db-messages.test.ts` fails if a new raise message has no translation), `features/workouts/labels.ts`
  (category/level labels), dates/numbers via `es-AR` in `lib/format.ts`, `app/not-found.tsx` + `app/error.tsx`.
  Migration `0013_spanish` translates DB-generated notifications (BEFORE trigger on `notifications`), the global
  exercise library and plan descriptions. Audit-log action codes (`membership.joined`) are still shown raw.
- `experimental.instantInsights.validationLevel: "manual-warning"` (session 4): the default dev validation flagged every
  page (`searchParams` outside Suspense, `Date.now()` from the Supabase session check) as overlay errors. Pages
  worked; this only silences the implicit check. Revisit if we want true instant navigations.
- `lib/supabase/server.ts` `createClient()` awaits `connection()` first (session 4): auth-js calls `Date.now()`
  (session expiry) and dev's runtime prerender of signed-in pages threw `blocking-prerender-current-time` otherwise.
- **Cache Components is on** (`next.config.ts`): every route needs a Suspense boundary above runtime data.
  `src/app/loading.tsx` provides the app-wide one; `(member)/loading.tsx` and `admin/loading.tsx` show
  `PageSkeleton` inside the shells. Don't call `new Date()`/`Date.now()` in server components before any
  dynamic access (prerender error) or in render bodies (eslint react-hooks/purity) — use helpers in
  `lib/format.ts` (`isWithinDays`, `isFuture`). Nothing but components may be imported
  from `"use client"` modules into server components (functions *and constants* become client references):
  put shared helpers/label maps in plain modules (e.g. `features/progress/metrics.ts`, `features/*/labels.ts`).

## Next steps (in order)
1. ✅ `session-logger.tsx` (StartWorkoutButton + SessionLogger with rest timer, "last time" hints,
   add-exercise picker, finish/discard dialogs). Queries `getOwnSession`, `getPreviousSets`.
2. ✅ Member pages under `src/app/g/[slug]/(member)/`: workouts (+session/[sessionId], library), progress
   (features/progress; RPC `my_progress` in 0009), challenges (features/engagement: join/leave, leaderboard,
   rewards, points), community (features/community: posts, events for staff, hide/delete for moderators),
   profile (features/profile: details, avatar restricted to own storage folder, notification prefs),
   check-in (`CheckInRunner` redeems `?t=` once, then strips it), notifications (features/notifications).
   `/account/password` lives in the (auth) group. Migration 0010 notifies members of new assigned workouts
   (honours `notification_prefs.workouts`).
3. ✅ Admin: challenges (+detail/participants), rewards (+redemption review), community (announcements, moderation),
   analytics (`gym_analytics` RPC in 0011). Not yet checked in a browser (no Supabase credentials).
4. ✅ Platform console `/platform`: overview, gyms (status/plan/owner invite, `platform_create_gym`), plans.
   Not yet checked in a browser.
5. AI layer `src/lib/ai/`: provider interface only, no fake output.
6. Docs: PROJECT_PLAN.md, ARCHITECTURE.md, DATABASE_SCHEMA.md, README setup, `.env.example`,
   optional labeled demo `supabase/seed.sql`. package.json scripts: test, typecheck, db:types.
7. Verify: `npx tsc --noEmit`, eslint, `next build`, dev server; unit tests for permissions/format/safeNext.

## Conventions
- Server actions: `runAction(schema, input, handler, successMsg)`; throw `{code:"P0001", message}` for
  user-facing errors. Client: `ActionButton` or `useTransition` + `toast`.
- Pages: `params: Promise<{...}>`, `requireGym(slug, {staff|permission|trainingManager})`.
- Charts: single brand hue, thin marks, 4px rounded bar tops, recessive grid, tooltips.
