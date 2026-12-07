/** Lifecycle of a challenge relative to the gym's local date (YYYY-MM-DD strings compare lexically). */
export type ChallengePhase = "draft" | "upcoming" | "running" | "ended";

export function challengePhase(c: { is_published: boolean; starts_on: string; ends_on: string }, today: string): ChallengePhase {
  if (!c.is_published) return "draft";
  if (c.starts_on > today) return "upcoming";
  if (c.ends_on < today) return "ended";
  return "running";
}

export const PHASE_META = {
  running: { heading: "Running now", label: "Running", tone: "success" },
  upcoming: { heading: "Upcoming", label: "Upcoming", tone: "brand" },
  draft: { heading: "Drafts", label: "Draft", tone: "neutral" },
  ended: { heading: "Ended", label: "Ended", tone: "neutral" },
} as const;

export const METRIC_OPTIONS = {
  attendance: { label: "Gym visits", unit: "visits", hint: "Counted automatically from check-ins between the start and end dates." },
  workouts: { label: "Completed workouts", unit: "workouts", hint: "Counted automatically: one per day with a completed workout." },
  manual: { label: "Tracked by staff", unit: "points", hint: "You update each participant's progress by hand." },
} as const;
