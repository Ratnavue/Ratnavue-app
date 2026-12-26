import { Archive, BarChart3, BookOpen, Boxes, Database, Gem, Gift, Globe, Settings, Ship, ShoppingBag, Users, Wallet, type LucideIcon } from "lucide-react";
import type { MenuIcon } from "@/lib/admin-menu";

/** One icon per area of the admin menu: the sidebar, the top bar's trail and the tile menu share them. */
export const MENU_ICONS: Record<MenuIcon, LucideIcon> = {
  insights: BarChart3,
  sales: ShoppingBag,
  catalog: Gem,
  customers: Users,
  business: BookOpen,
  money: Wallet,
  stock: Boxes,
  records: Archive,
  masterData: Database,
  website: Globe,
  rewards: Gift,
  export: Ship,
  settings: Settings,
};
