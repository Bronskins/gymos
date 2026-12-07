import type { AnnouncementRow } from "@/lib/supabase/database.types";

export const AUDIENCE_LABELS: Record<AnnouncementRow["audience"], string> = {
  all: "Everyone",
  members: "Members only",
  staff: "Staff only",
};
