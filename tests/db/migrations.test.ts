import { describe, expect, it } from "vitest";
import { createTestDb } from "./harness";

describe("migrations", () => {
  it("apply cleanly and enable RLS on every public table", async () => {
    const { query } = await createTestDb();
    const tables = await query<{ relname: string; relrowsecurity: boolean }>(`
      select c.relname, c.relrowsecurity
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
       order by c.relname`);
    expect(tables.length).toBeGreaterThan(25);
    const withoutRls = tables.filter((t) => !t.relrowsecurity).map((t) => t.relname);
    expect(withoutRls).toEqual([]);
  });

  it("seeds subscription plans and the global exercise library", async () => {
    const { query } = await createTestDb();
    const plans = await query<{ code: string }>(`select code from subscription_plans order by sort_order`);
    expect(plans.map((p) => p.code)).toEqual(["starter", "pro", "premium", "enterprise"]);
    const [{ n }] = await query<{ n: number }>(`select count(*)::int n from exercises where gym_id is null`);
    expect(n).toBeGreaterThan(30);
  });
});
