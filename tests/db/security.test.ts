/**
 * Tenant isolation, permission and business-rule tests running against the real migrations.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
const u = {} as Record<
  "ownerA" | "ownerB" | "adminA" | "trainerA" | "memberA" | "memberA2" | "memberB" | "platform" | "outsider",
  string
>;
let gymA: string;
let gymB: string;

async function invite(owner: string, gym: string, role: string) {
  const [row] = await t.as(owner, (q) =>
    q<{ code: string }>(`insert into gym_invites (gym_id, role, created_by) values ($1, $2, $3) returning code`, [gym, role, owner]),
  );
  return row.code;
}

async function rpc<R = unknown>(user: string, fn: string, args: unknown[] = []) {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await t.as(user, (q) => q<{ r: R }>(`select ${fn}(${placeholders}) as r`, args));
  return rows[0].r;
}

beforeAll(async () => {
  t = await createTestDb();
  for (const name of Object.keys({ ownerA: 1, ownerB: 1, adminA: 1, trainerA: 1, memberA: 1, memberA2: 1, memberB: 1, platform: 1, outsider: 1 })) {
    u[name as keyof typeof u] = await t.createUser(name);
  }
  await t.query(`insert into platform_admins (user_id) values ($1)`, [u.platform]);

  gymA = await rpc<string>(u.ownerA, "create_gym", ["Alpha Fitness", "alpha", "UTC"]);
  gymB = await rpc<string>(u.ownerB, "create_gym", ["Beta Strength", "beta", "UTC"]);

  await rpc(u.memberA, "join_gym", [await invite(u.ownerA, gymA, "member")]);
  await rpc(u.memberA2, "join_gym", [await invite(u.ownerA, gymA, "member")]);
  await rpc(u.trainerA, "join_gym", [await invite(u.ownerA, gymA, "trainer")]);
  await rpc(u.adminA, "join_gym", [await invite(u.ownerA, gymA, "admin")]);
  await rpc(u.memberB, "join_gym", [await invite(u.ownerB, gymB, "member")]);
});

describe("onboarding", () => {
  it("create_gym provisions settings, trial subscription, point rules and owner membership", async () => {
    const rows = await t.as(u.ownerA, (q) =>
      q(`select g.status, s.status as sub_status, (select count(*)::int from point_rules where gym_id = g.id) as rules,
                (select role from gym_memberships where gym_id = g.id and user_id = $2) as role
           from gyms g join subscriptions s on s.gym_id = g.id where g.id = $1`, [gymA, u.ownerA]),
    );
    expect(rows[0]).toMatchObject({ status: "trial", sub_status: "trialing", rules: 4, role: "owner" });
  });

  it("rejects duplicate slugs with a friendly error", async () => {
    await expect(rpc(u.outsider, "create_gym", ["Alpha Copy", "alpha", "UTC"])).rejects.toThrow(/already taken/);
  });

  it("join_gym assigns the invite role and default admin permissions", async () => {
    const rows = await t.query<{ role: string; permissions: string[] }>(
      `select role, permissions from gym_memberships where gym_id = $1 and user_id = $2`, [gymA, u.adminA]);
    expect(rows[0].role).toBe("admin");
    expect(rows[0].permissions).toContain("members.manage");
    expect(rows[0].permissions).not.toContain("settings.manage");
  });

  it("invalid invite codes are rejected", async () => {
    await expect(rpc(u.outsider, "join_gym", ["NOPE"])).rejects.toThrow(/invalid or has expired/);
  });

  it("members cannot create invites; invite codes are always server-generated", async () => {
    await expect(invite(u.memberA, gymA, "member")).rejects.toThrow();
    const [row] = await t.as(u.ownerA, (q) =>
      q<{ code: string }>(`insert into gym_invites (gym_id, role, created_by, code) values ($1, 'member', $2, 'CHOSEN') returning code`, [gymA, u.ownerA]));
    expect(row.code).not.toBe("CHOSEN");
  });

  it("nobody but platform admins can issue owner invites", async () => {
    await expect(invite(u.ownerA, gymA, "owner")).rejects.toThrow();
  });
});

describe("tenant isolation", () => {
  it("members only see their own gym", async () => {
    const rows = await t.as(u.memberA, (q) => q<{ slug: string }>(`select slug from gyms`));
    expect(rows.map((r) => r.slug)).toEqual(["alpha"]);
  });

  it("an owner cannot read or modify another gym", async () => {
    const rows = await t.as(u.ownerB, (q) => q(`select * from gym_memberships where gym_id = $1`, [gymA]));
    expect(rows).toHaveLength(0);
    const updated = await t.as(u.ownerB, (q) => q(`update gyms set name = 'Hacked' where id = $1 returning id`, [gymA]));
    expect(updated).toHaveLength(0);
    const settings = await t.as(u.ownerB, (q) => q(`select * from gym_settings where gym_id = $1`, [gymA]));
    expect(settings).toHaveLength(0);
  });

  it("gym-specific exercises are invisible to other gyms", async () => {
    await t.as(u.ownerA, (q) => q(`insert into exercises (gym_id, name, created_by) values ($1, 'Alpha Secret Move', $2)`, [gymA, u.ownerA]));
    const rows = await t.as(u.memberB, (q) => q(`select * from exercises where name = 'Alpha Secret Move'`));
    expect(rows).toHaveLength(0);
    const own = await t.as(u.memberA, (q) => q(`select * from exercises where name = 'Alpha Secret Move'`));
    expect(own).toHaveLength(1);
  });

  it("a gym cannot reference another gym's exercise (composite tenancy check)", async () => {
    const [ex] = await t.query<{ id: string }>(`select id from exercises where name = 'Alpha Secret Move'`);
    const [tpl] = await t.as(u.ownerB, (q) =>
      q<{ id: string }>(`insert into workout_templates (gym_id, name, created_by) values ($1, 'B Plan', $2) returning id`, [gymB, u.ownerB]));
    await expect(
      t.as(u.ownerB, (q) => q(`insert into workout_template_exercises (gym_id, template_id, exercise_id) values ($1, $2, $3)`, [gymB, tpl.id, ex.id])),
    ).rejects.toThrow(/Exercise not found/);
  });

  it("a gym cannot attach another gym's member to its data (composite FK)", async () => {
    const [tpl] = await t.query<{ id: string }>(`select id from workout_templates where gym_id = $1 limit 1`, [gymB]);
    await expect(
      t.as(u.ownerB, (q) => q(`insert into assigned_workouts (gym_id, template_id, member_id) values ($1, $2, $3)`, [gymB, tpl.id, u.memberA])),
    ).rejects.toThrow();
  });

  it("profiles are visible only to people who share a gym", async () => {
    const visible = await t.as(u.memberA, (q) => q<{ id: string }>(`select id from profiles`));
    const ids = visible.map((r) => r.id);
    expect(ids).toContain(u.ownerA);
    expect(ids).toContain(u.memberA2);
    expect(ids).not.toContain(u.ownerB);
    expect(ids).not.toContain(u.memberB);
  });

  it("private personal details are not visible to fellow members, but are to managers", async () => {
    const peer = await t.as(u.memberA2, (q) => q(`select * from profile_details where user_id = $1`, [u.memberA]));
    expect(peer).toHaveLength(0);
    const manager = await t.as(u.ownerA, (q) => q(`select * from profile_details where user_id = $1`, [u.memberA]));
    expect(manager).toHaveLength(1);
    const otherOwner = await t.as(u.ownerB, (q) => q(`select * from profile_details where user_id = $1`, [u.memberA]));
    expect(otherOwner).toHaveLength(0);
  });

  it("anonymous users have no table access", async () => {
    await t.db.exec("set role anon");
    try {
      await expect(t.db.query(`select * from gyms`)).rejects.toThrow(/permission denied/);
    } finally {
      await t.db.exec("reset role");
    }
  });
});

describe("roles and permissions", () => {
  it("members cannot escalate their own role", async () => {
    const rows = await t.as(u.memberA, (q) =>
      q(`update gym_memberships set role = 'admin' where gym_id = $1 and user_id = $2 returning id`, [gymA, u.memberA]));
    expect(rows).toHaveLength(0);
  });

  it("admins cannot change roles or their own membership; owners can change roles", async () => {
    await expect(
      t.as(u.adminA, (q) => q(`update gym_memberships set role = 'trainer' where gym_id = $1 and user_id = $2`, [gymA, u.memberA2])),
    ).rejects.toThrow(/Only the gym owner/);
    await expect(
      t.as(u.adminA, (q) => q(`update gym_memberships set permissions = array['settings.manage'] where gym_id = $1 and user_id = $2`, [gymA, u.adminA])),
    ).rejects.toThrow();
    const ok = await t.as(u.adminA, (q) =>
      q(`update gym_memberships set notes = 'VIP' where gym_id = $1 and user_id = $2 returning id`, [gymA, u.memberA2]));
    expect(ok).toHaveLength(1);
  });

  it("only GymOS admins can change gym status", async () => {
    await expect(t.as(u.ownerA, (q) => q(`update gyms set status = 'active' where id = $1`, [gymA]))).rejects.toThrow(/Only GymOS administrators/);
    const rows = await t.as(u.platform, (q) => q(`update gyms set status = 'active' where id = $1 returning id`, [gymA]));
    expect(rows).toHaveLength(1);
  });

  it("admins without settings.manage cannot edit gym settings", async () => {
    const rows = await t.as(u.adminA, (q) => q(`update gym_settings set inactivity_warning_days = 3 where gym_id = $1 returning gym_id`, [gymA]));
    expect(rows).toHaveLength(0);
    const own = await t.as(u.ownerA, (q) => q(`update gym_settings set inactivity_warning_days = 5 where gym_id = $1 returning gym_id`, [gymA]));
    expect(own).toHaveLength(1);
  });

  it("platform admins do not get blanket access to member training data", async () => {
    const rows = await t.as(u.platform, (q) => q(`select * from gym_memberships where gym_id = $1`, [gymA]));
    expect(rows).toHaveLength(0);
  });

  it("suspending a gym cuts off tenant access", async () => {
    await t.as(u.platform, (q) => q(`update gyms set status = 'suspended' where id = $1`, [gymB]));
    const rows = await t.as(u.memberB, (q) => q(`select * from gym_settings where gym_id = $1`, [gymB]));
    expect(rows).toHaveLength(0);
    await t.as(u.platform, (q) => q(`update gyms set status = 'active' where id = $1`, [gymB]));
  });
});

describe("QR attendance", () => {
  let token: string;

  it("members cannot issue tokens or insert attendance directly", async () => {
    await expect(rpc(u.memberA, "issue_checkin_token", [gymA])).rejects.toThrow(/Staff access/);
    await expect(
      t.as(u.memberA, (q) => q(`insert into attendance_records (gym_id, member_id, method) values ($1, $2, 'qr')`, [gymA, u.memberA])),
    ).rejects.toThrow();
  });

  it("a valid token checks the member in once per day and awards points once", async () => {
    token = (await rpc<{ token: string }>(u.ownerA, "issue_checkin_token", [gymA])).token;
    const first = await rpc<{ status: string; points: number }>(u.memberA, "check_in", [token]);
    expect(first.status).toBe("checked_in");
    expect(first.points).toBe(10);
    const second = await rpc<{ status: string }>(u.memberA, "check_in", [token]);
    expect(second.status).toBe("already_checked_in");
    const [{ balance }] = await t.as(u.memberA, (q) =>
      q<{ balance: number }>(`select balance from member_point_balances where gym_id = $1 and member_id = $2`, [gymA, u.memberA]));
    expect(balance).toBe(10);
  });

  it("a token from gym A cannot check in a member of gym B", async () => {
    await expect(rpc(u.memberB, "check_in", [token])).rejects.toThrow(/not an active member/);
  });

  it("tampered and expired tokens are rejected", async () => {
    const parts = token.split(".");
    const tampered = [parts[0], String(Number(parts[1]) + 3600), parts[2], parts[3]].join(".");
    await expect(rpc(u.memberA2, "check_in", [tampered])).rejects.toThrow(/Invalid check-in code/);

    const payload = `${gymA}.${Math.floor(Date.now() / 1000) - 10}.abcdef`;
    const [{ sig }] = await t.query<{ sig: string }>(`select private.sign_checkin_payload($1, $2) as sig`, [gymA, payload]);
    await expect(rpc(u.memberA2, "check_in", [`${payload}.${sig}`])).rejects.toThrow(/expired/);
  });

  it("users cannot write to the points ledger", async () => {
    await expect(
      t.as(u.memberA, (q) => q(`insert into points_transactions (gym_id, member_id, amount, event_type, idempotency_key) values ($1, $2, 1000, 'manual_adjustment', 'x')`, [gymA, u.memberA])),
    ).rejects.toThrow();
    const upd = await t.as(u.memberA, (q) => q(`update points_transactions set amount = 9999 where member_id = $1 returning id`, [u.memberA]));
    expect(upd).toHaveLength(0);
  });

  it("removing a check-in reverses its points through the ledger", async () => {
    await t.as(u.ownerA, (q) => q(`insert into attendance_records (gym_id, member_id, method, recorded_by) values ($1, $2, 'manual', $3)`, [gymA, u.memberA2, u.ownerA]));
    await t.as(u.ownerA, (q) => q(`delete from attendance_records where gym_id = $1 and member_id = $2`, [gymA, u.memberA2]));
    const [{ balance }] = await t.query<{ balance: number }>(
      `select balance from member_point_balances where gym_id = $1 and member_id = $2`, [gymA, u.memberA2]);
    expect(balance).toBe(0);
  });
});

describe("training", () => {
  let templateId: string;
  let exerciseId: string;
  let sessionId: string;

  it("trainers build templates and assign them only to their assigned members", async () => {
    [{ id: exerciseId }] = await t.query<{ id: string }>(`select id from exercises where name = 'Sentadilla trasera con barra'`);
    [{ id: templateId }] = await t.as(u.trainerA, (q) =>
      q<{ id: string }>(`insert into workout_templates (gym_id, name, created_by) values ($1, 'Leg Day', $2) returning id`, [gymA, u.trainerA]));
    await t.as(u.trainerA, (q) =>
      q(`insert into workout_template_exercises (gym_id, template_id, exercise_id, sets, reps_min, reps_max) values ($1, $2, $3, 4, 6, 8)`, [gymA, templateId, exerciseId]));

    await expect(
      t.as(u.trainerA, (q) => q(`insert into assigned_workouts (gym_id, template_id, member_id) values ($1, $2, $3)`, [gymA, templateId, u.memberA])),
    ).rejects.toThrow();

    await t.as(u.ownerA, (q) => q(`insert into trainer_assignments (gym_id, trainer_id, member_id) values ($1, $2, $3)`, [gymA, u.trainerA, u.memberA]));
    const rows = await t.as(u.trainerA, (q) =>
      q(`insert into assigned_workouts (gym_id, template_id, member_id, assigned_by) values ($1, $2, $3, $4) returning id`, [gymA, templateId, u.memberA, u.trainerA]));
    expect(rows).toHaveLength(1);
    const notes = await t.as(u.memberA, (q) => q<{ title: string; link: string }>(`select title, link from notifications where type = 'workout_assigned'`));
    expect(notes).toEqual([{ title: "Nueva rutina: Leg Day", link: "/g/alpha/workouts" }]);
  });

  it("save_workout_template is atomic and respects RLS", async () => {
    const exercises = JSON.stringify([{ exercise_id: exerciseId, sets: 3, reps_min: 10 }]);
    const id = await rpc<string>(u.trainerA, "save_workout_template", [gymA, null, JSON.stringify({ name: "Push Day" }), exercises]);
    expect(id).toBeTruthy();
    // A member cannot create templates.
    await expect(rpc(u.memberA, "save_workout_template", [gymA, null, JSON.stringify({ name: "Mine" }), exercises])).rejects.toThrow();
    // A bad exercise id rolls back the whole update (original exercise list survives).
    await expect(
      rpc(u.trainerA, "save_workout_template", [gymA, id, JSON.stringify({ name: "Push Day v2" }), JSON.stringify([{ exercise_id: "00000000-0000-0000-0000-000000000000" }])]),
    ).rejects.toThrow();
    const rows = await t.query<{ name: string; n: number }>(
      `select t.name, (select count(*)::int from workout_template_exercises where template_id = t.id) n from workout_templates t where t.id = $1`, [id]);
    expect(rows[0]).toEqual({ name: "Push Day", n: 1 });
    // Other gyms' owners cannot edit it.
    await expect(rpc(u.ownerB, "save_workout_template", [gymA, id, JSON.stringify({ name: "Hijack" }), exercises])).rejects.toThrow();
    await t.query(`delete from workout_templates where id = $1`, [id]);
  });

  it("members see assigned templates but not unassigned ones", async () => {
    await t.as(u.ownerA, (q) => q(`insert into workout_templates (gym_id, name, created_by) values ($1, 'Private Plan', $2)`, [gymA, u.ownerA]));
    const rows = await t.as(u.memberA, (q) => q<{ name: string }>(`select name from workout_templates`));
    expect(rows.map((r) => r.name)).toEqual(["Leg Day"]);
    const other = await t.as(u.memberA2, (q) => q(`select * from workout_templates`));
    expect(other).toHaveLength(0);
  });

  it("completing a workout awards points at most once per day", async () => {
    [{ id: sessionId }] = await t.as(u.memberA, (q) =>
      q<{ id: string }>(`insert into workout_sessions (gym_id, member_id, template_id, title) values ($1, $2, $3, 'Leg Day') returning id`, [gymA, u.memberA, templateId]));
    await t.as(u.memberA, (q) =>
      q(`insert into workout_session_sets (gym_id, session_id, exercise_id, set_number, reps, weight_kg) values ($1, $2, $3, 1, 8, 100)`, [gymA, sessionId, exerciseId]));
    await t.as(u.memberA, (q) => q(`update workout_sessions set status = 'completed' where id = $1`, [sessionId]));
    await t.as(u.memberA, (q) => q(`insert into workout_sessions (gym_id, member_id, title, status) values ($1, $2, 'Extra', 'completed')`, [gymA, u.memberA]));
    const [{ n }] = await t.query<{ n: number }>(
      `select count(*)::int n from points_transactions where member_id = $1 and event_type = 'workout_completed'`, [u.memberA]);
    expect(n).toBe(1);
  });

  it("completed workouts cannot be reopened, and completion time is server-assigned", async () => {
    await expect(t.as(u.memberA, (q) => q(`update workout_sessions set status = 'in_progress' where id = $1`, [sessionId]))).rejects.toThrow(/cannot be reopened/);
    const [s] = await t.query<{ completed_at: Date }>(`select completed_at from workout_sessions where id = $1`, [sessionId]);
    expect(s.completed_at).toBeTruthy();
  });

  it("other members cannot see someone's sessions; their trainer can", async () => {
    expect(await t.as(u.memberA2, (q) => q(`select * from workout_sessions where member_id = $1`, [u.memberA]))).toHaveLength(0);
    expect(await t.as(u.memberA2, (q) => q(`select * from workout_session_sets where session_id = $1`, [sessionId]))).toHaveLength(0);
    expect((await t.as(u.trainerA, (q) => q(`select * from workout_sessions where member_id = $1`, [u.memberA]))).length).toBeGreaterThan(0);
  });

  it("my_progress reports the caller's own records and weekly activity only", async () => {
    type Progress = { weeks: { week: string; visits: number; workouts: number }[]; records: { exercise_name: string; weight_kg: number; reps: number }[] };
    const mine = await rpc<Progress>(u.memberA, "my_progress", [gymA, 4]);
    expect(mine.weeks).toHaveLength(4);
    expect(mine.weeks.at(-1)!.workouts).toBe(2);
    expect(mine.records).toEqual([expect.objectContaining({ exercise_name: "Sentadilla trasera con barra", weight_kg: 100, reps: 8 })]);
    const other = await rpc<Progress>(u.memberA2, "my_progress", [gymA, 4]);
    expect(other.records).toEqual([]);
    await expect(rpc(u.memberB, "my_progress", [gymA, 4])).rejects.toThrow();
  });

  it("members cannot log sets into someone else's session", async () => {
    await expect(
      t.as(u.memberA2, (q) => q(`insert into workout_session_sets (gym_id, session_id, exercise_id, set_number, reps) values ($1, $2, $3, 2, 5)`, [gymA, sessionId, exerciseId])),
    ).rejects.toThrow();
  });
});

describe("challenges, rewards and leaderboards", () => {
  it("auto-tracks attendance challenges and awards completion points exactly once", async () => {
    const [c] = await t.as(u.ownerA, (q) =>
      q<{ id: string }>(`insert into challenges (gym_id, title, metric, target_value, starts_on, ends_on, points_reward, created_by)
                         values ($1, 'Show Up', 'attendance', 1, current_date - 1, current_date + 7, 40, $2) returning id`, [gymA, u.ownerA]));
    await t.as(u.memberA, (q) => q(`insert into challenge_participants (gym_id, challenge_id, member_id) values ($1, $2, $3)`, [gymA, c.id, u.memberA]));
    const [p] = await t.query<{ progress: number; completed_at: Date | null }>(
      `select progress, completed_at from challenge_participants where challenge_id = $1`, [c.id]);
    expect(p.progress).toBe(1);
    expect(p.completed_at).not.toBeNull();
    const [{ n }] = await t.query<{ n: number }>(`select count(*)::int n from points_transactions where member_id = $1 and event_type = 'challenge_completed'`, [u.memberA]);
    expect(n).toBe(1);
  });

  it("members cannot fake challenge progress", async () => {
    const rows = await t.as(u.memberA, (q) => q(`update challenge_participants set progress = 999 where member_id = $1 returning id`, [u.memberA]));
    expect(rows).toHaveLength(0);
    await expect(
      t.as(u.memberA2, (q) => q(`insert into challenge_participants (gym_id, challenge_id, member_id, progress)
                                 select gym_id, id, $1, 50 from challenges limit 1`, [u.memberA2])),
    ).rejects.toThrow();
  });

  it("redeeming spends points atomically; rejection refunds them", async () => {
    const [r] = await t.as(u.ownerA, (q) =>
      q<{ id: string }>(`insert into rewards (gym_id, name, points_cost, stock) values ($1, 'Protein Shake', 30, 5) returning id`, [gymA]));
    const balanceOf = async () => (await t.query<{ balance: number }>(
      `select balance from member_point_balances where gym_id = $1 and member_id = $2`, [gymA, u.memberA]))[0].balance;
    const before = await balanceOf();
    const redemption = await rpc<string>(u.memberA, "redeem_reward", [r.id]);
    expect(await balanceOf()).toBe(before - 30);
    await expect(rpc(u.memberA2, "redeem_reward", [r.id])).rejects.toThrow(/enough points/);
    await expect(rpc(u.memberA, "review_redemption", [redemption, "rejected", null])).rejects.toThrow(/not found/);
    await rpc(u.ownerA, "review_redemption", [redemption, "rejected", "Out of shakes"]);
    expect(await balanceOf()).toBe(before);
  });

  it("leaderboards only include members of the caller's gym", async () => {
    const rows = await t.as(u.memberA, (q) => q<{ member_id: string }>(`select * from gym_leaderboard($1, 30)`, [gymA]));
    expect(rows.map((r) => r.member_id)).toContain(u.memberA);
    await expect(t.as(u.memberB, (q) => q(`select * from gym_leaderboard($1, 30)`, [gymA]))).rejects.toThrow(/Not a member/);
  });
});

describe("admin engagement tooling", () => {
  async function createChallenge(metric: string, scope: string, target: number, points = 25) {
    const [c] = await t.as(u.ownerA, (q) =>
      q<{ id: string }>(`insert into challenges (gym_id, title, metric, scope, target_value, starts_on, ends_on, points_reward, created_by)
                         values ($1, $2, $3, $4, $5, current_date - 1, current_date + 7, $6, $7) returning id`,
        [gymA, `${metric} ${scope} ${target}`, metric, scope, target, points, u.ownerA]));
    return c.id;
  }
  const join = (member: string, challenge: string) =>
    t.as(member, (q) => q(`insert into challenge_participants (gym_id, challenge_id, member_id) values ($1, $2, $3)`, [gymA, challenge, member]));
  const challengePoints = async (member: string, challenge: string) =>
    (await t.query<{ n: number }>(`select count(*)::int n from points_transactions where member_id = $1 and source_id = $2 and event_type = 'challenge_completed'`, [member, challenge]))[0].n;

  it("staff can't mark challenges complete by hand or change the goal type after members join", async () => {
    const id = await createChallenge("attendance", "individual", 50);
    await expect(t.as(u.ownerA, (q) => q(`update challenges set completed_at = now() where id = $1`, [id]))).rejects.toThrow(/tracked automatically/);
    await t.as(u.ownerA, (q) => q(`update challenges set metric = 'workouts' where id = $1`, [id]));
    await join(u.memberA2, id);
    await expect(t.as(u.ownerA, (q) => q(`update challenges set metric = 'attendance' where id = $1`, [id]))).rejects.toThrow(/goal type/);
    await t.as(u.ownerA, (q) => q(`update challenges set title = 'Renamed', target_value = 40 where id = $1`, [id]));
    const [{ completed_at }] = await t.as(u.ownerA, (q) =>
      q<{ completed_at: Date | null }>(`insert into challenges (gym_id, title, target_value, starts_on, ends_on, completed_at)
                                         values ($1, 'Sneaky', 5, current_date, current_date, now()) returning completed_at`, [gymA]));
    expect(completed_at).toBeNull();
  });

  it("staff only edit progress on manual challenges, and can't fake participant completion", async () => {
    const auto = await createChallenge("workouts", "individual", 10);
    await join(u.memberA2, auto);
    await expect(t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 10 where challenge_id = $1`, [auto]))).rejects.toThrow(/automatically/);
    const manual = await createChallenge("manual", "individual", 3);
    await join(u.memberA2, manual);
    await expect(t.as(u.ownerA, (q) => q(`update challenge_participants set completed_at = now() where challenge_id = $1`, [manual]))).rejects.toThrow(/Only progress/);
    await expect(t.as(u.trainerA, (q) => q(`update challenge_participants set progress = 3 where challenge_id = $1 returning id`, [manual]))).resolves.toHaveLength(0);
  });

  it("manual individual challenges complete and award points once", async () => {
    const id = await createChallenge("manual", "individual", 3, 15);
    await join(u.memberA2, id);
    await t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 2 where challenge_id = $1`, [id]));
    expect(await challengePoints(u.memberA2, id)).toBe(0);
    await t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 3 where challenge_id = $1`, [id]));
    await t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 4 where challenge_id = $1`, [id]));
    expect(await challengePoints(u.memberA2, id)).toBe(1);
    const notes = await t.as(u.memberA2, (q) => q(`select id from notifications where type = 'challenge_completed' and body like '%manual individual 3%'`));
    expect(notes).toHaveLength(1);
  });

  it("manual group challenges complete for everyone when the team reaches the target", async () => {
    const id = await createChallenge("manual", "group", 10, 20);
    await join(u.memberA, id);
    await join(u.memberA2, id);
    await t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 6 where challenge_id = $1 and member_id = $2`, [id, u.memberA]));
    const [open] = await t.query<{ completed_at: Date | null }>(`select completed_at from challenges where id = $1`, [id]);
    expect(open.completed_at).toBeNull();
    await t.as(u.ownerA, (q) => q(`update challenge_participants set progress = 4 where challenge_id = $1 and member_id = $2`, [id, u.memberA2]));
    const [done] = await t.query<{ completed_at: Date | null }>(`select completed_at from challenges where id = $1`, [id]);
    expect(done.completed_at).not.toBeNull();
    expect(await challengePoints(u.memberA, id)).toBe(1);
    expect(await challengePoints(u.memberA2, id)).toBe(1);
  });

  it("rewards with redemptions can be archived but not deleted", async () => {
    const [r] = await t.as(u.ownerA, (q) => q<{ id: string }>(`insert into rewards (gym_id, name, points_cost) values ($1, 'Towel', 1) returning id`, [gymA]));
    await rpc(u.memberA, "redeem_reward", [r.id]);
    await expect(t.as(u.ownerA, (q) => q(`delete from rewards where id = $1`, [r.id]))).rejects.toThrow(/Archive it/);
    await t.as(u.ownerA, (q) => q(`update rewards set is_active = false where id = $1`, [r.id]));
    const [unused] = await t.as(u.ownerA, (q) => q<{ id: string }>(`insert into rewards (gym_id, name, points_cost) values ($1, 'Unused', 5) returning id`, [gymA]));
    await expect(t.as(u.ownerA, (q) => q(`delete from rewards where id = $1 returning id`, [unused.id]))).resolves.toHaveLength(1);
  });

  it("gym_analytics is restricted to analytics viewers and reports recorded activity", async () => {
    const a = await rpc<{ days: number; visits: number; by_weekday: unknown[]; by_hour: unknown[]; weekly: unknown[]; top_visitors: { member_id: string }[] }>(
      u.ownerA, "gym_analytics", [gymA, 30]);
    expect(a.days).toBe(30);
    expect(a.by_weekday).toHaveLength(7);
    expect(a.by_hour).toHaveLength(24);
    expect(a.weekly).toHaveLength(12);
    expect(a.visits).toBeGreaterThan(0);
    expect(a.top_visitors.map((v) => v.member_id)).toContain(u.memberA);
    await expect(rpc(u.memberA, "gym_analytics", [gymA, 30])).rejects.toThrow(/access to analytics/);
    await expect(rpc(u.trainerA, "gym_analytics", [gymA, 30])).rejects.toThrow(/access to analytics/);
    await expect(rpc(u.ownerB, "gym_analytics", [gymA, 30])).rejects.toThrow(/access to analytics/);
  });
});

describe("analytics and platform", () => {
  it("owners get the overview; members do not", async () => {
    const overview = await rpc<{ members_total: number; attendance_today: number }>(u.ownerA, "gym_overview", [gymA]);
    expect(overview.members_total).toBe(2);
    expect(overview.attendance_today).toBe(1);
    await expect(rpc(u.memberA, "gym_overview", [gymA])).rejects.toThrow(/access to analytics/);
  });

  it("member_activity classifies members with transparent rules", async () => {
    const rows = await t.as(u.ownerA, (q) => q<{ user_id: string; activity: string }>(`select * from member_activity($1)`, [gymA]));
    const byId = Object.fromEntries(rows.map((r) => [r.user_id, r.activity]));
    expect(byId[u.memberA]).toBe("active");
    expect(byId[u.memberA2]).toBe("new");
    const trainerView = await t.as(u.trainerA, (q) => q<{ user_id: string }>(`select * from member_activity($1)`, [gymA]));
    expect(trainerView.map((r) => r.user_id)).toEqual([u.memberA]);
  });

  it("platform overview and gym provisioning are restricted to platform admins", async () => {
    await expect(rpc(u.ownerA, "platform_overview")).rejects.toThrow(/Platform administrator/);
    const overview = await rpc<{ gyms_total: number }>(u.platform, "platform_overview");
    expect(overview.gyms_total).toBe(2);
    const [row] = await t.as(u.platform, (q) =>
      q<{ gym_id: string; invite_code: string }>(`select * from platform_create_gym('Gamma Club', 'gamma', 'pro', 'UTC')`));
    const joined = await rpc<string>(u.outsider, "join_gym", [row.invite_code]);
    expect(joined).toBe(row.gym_id);
    const [m] = await t.query<{ role: string }>(`select role from gym_memberships where gym_id = $1 and user_id = $2`, [row.gym_id, u.outsider]);
    expect(m.role).toBe("owner");
    await expect(rpc(u.memberA, "join_gym", [row.invite_code])).rejects.toThrow(/invalid or has expired/);
  });

  it("platform admins re-issue owner invites only for gyms without an owner; old links stop working", async () => {
    const [row] = await t.as(u.platform, (q) =>
      q<{ gym_id: string; invite_code: string }>(`select * from platform_create_gym('Delta Box', 'delta', 'starter', 'UTC')`));
    await expect(rpc(u.ownerA, "platform_issue_owner_invite", [row.gym_id])).rejects.toThrow(/Platform administrator/);
    const fresh = await rpc<string>(u.platform, "platform_issue_owner_invite", [row.gym_id]);
    expect(fresh).not.toBe(row.invite_code);
    await expect(rpc(u.memberB, "join_gym", [row.invite_code])).rejects.toThrow(/invalid or has expired/);
    await rpc(u.memberB, "join_gym", [fresh]);
    await expect(rpc(u.platform, "platform_issue_owner_invite", [row.gym_id])).rejects.toThrow(/already has an owner/);
    const gyms = await t.as(u.platform, (q) => q<{ id: string; owner_id: string | null }>(`select id, owner_id from platform_gyms()`));
    expect(gyms.find((g) => g.id === row.gym_id)?.owner_id).toBe(u.memberB);
  });

  it("platform admins manage plans and subscriptions; gym owners cannot", async () => {
    const [plan] = await t.as(u.platform, (q) =>
      q<{ id: string }>(`insert into subscription_plans (code, name, price_cents) values ('studio', 'Studio', 2900) returning id`));
    await expect(t.as(u.ownerA, (q) => q(`insert into subscription_plans (code, name) values ('free', 'Free')`))).rejects.toThrow();
    const blocked = await t.as(u.ownerA, (q) => q(`update subscriptions set plan_id = $1, status = 'active' where gym_id = $2 returning id`, [plan.id, gymA]));
    expect(blocked).toHaveLength(0);
    const changed = await t.as(u.platform, (q) => q(`update subscriptions set plan_id = $1, status = 'active' where gym_id = $2 returning id`, [plan.id, gymA]));
    expect(changed).toHaveLength(1);
    await expect(t.as(u.platform, (q) => q(`delete from subscription_plans where id = $1`, [plan.id]))).rejects.toThrow();
  });

  it("audit log records sensitive changes", async () => {
    const rows = await t.as(u.ownerA, (q) => q<{ action: string; entity_type: string }>(`select action, entity_type from audit_logs where gym_id = $1`, [gymA]));
    expect(rows.some((r) => r.entity_type === "gym_settings" && r.action === "update")).toBe(true);
    expect(rows.some((r) => r.action === "gym.created")).toBe(true);
  });
});
