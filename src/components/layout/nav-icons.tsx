import {
  Award,
  BarChart3,
  Building2,
  CreditCard,
  CalendarCheck,
  Dumbbell,
  Gift,
  Home,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  QrCode,
  Settings,
  Trophy,
  User,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Icons are referenced by name so server components can pass nav config to client components. */
export const NAV_ICONS = {
  overview: LayoutDashboard,
  members: Users,
  trainers: UserCog,
  exercises: Dumbbell,
  workouts: ListChecks,
  attendance: CalendarCheck,
  challenges: Trophy,
  rewards: Gift,
  community: Megaphone,
  analytics: BarChart3,
  settings: Settings,
  home: Home,
  progress: LineChart,
  profile: User,
  checkin: QrCode,
  award: Award,
  gyms: Building2,
  plans: CreditCard,
} satisfies Record<string, LucideIcon>;

export type NavIconName = keyof typeof NAV_ICONS;
export type NavItem = { href: string; label: string; icon: NavIconName; exact?: boolean };
