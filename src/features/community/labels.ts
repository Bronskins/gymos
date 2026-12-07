import type { AnnouncementRow } from "@/lib/supabase/database.types";

export const AUDIENCE_LABELS: Record<AnnouncementRow["audience"], string> = {
  all: "Todos",
  members: "Solo socios",
  staff: "Solo staff",
};
