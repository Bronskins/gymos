import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translateDbMessage } from "@/lib/db-messages";

describe("translateDbMessage", () => {
  it("has a Spanish translation for every exception the migrations raise", () => {
    const dir = join(process.cwd(), "supabase", "migrations");
    const messages = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
      const sql = readFileSync(join(dir, file), "utf8");
      for (const m of sql.matchAll(/raise exception '((?:[^']|'')*)'/g)) messages.add(m[1].replaceAll("''", "'"));
    }
    expect(messages.size).toBeGreaterThan(50);
    const missing = [...messages].filter((m) => translateDbMessage(m) === m);
    expect(missing).toEqual([]);
  });

  it("passes unknown messages through", () => {
    expect(translateDbMessage("Something new")).toBe("Something new");
  });
});
