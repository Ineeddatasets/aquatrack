import {
  Bell,
  Boxes,
  Droplet,
  Gauge,
  Receipt,
  Route,
  ScanLine,
  Settings,
  ShieldCheck,
  Tag,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

/** One stroke weight for every icon in the app. */
export const ICON_STROKE = 1.75;

/** Icons referenced by name from nav config and page data. */
const ICONS: Record<string, LucideIcon> = {
  droplet: Droplet,
  receipt: Receipt,
  scan: ScanLine,
  boxes: Boxes,
  users: Users,
  route: Route,
  gauge: Gauge,
  bell: Bell,
  truck: Truck,
  shield: ShieldCheck,
  tag: Tag,
  settings: Settings,
};

export function NavIcon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Droplet;
  return <Icon className={className} strokeWidth={ICON_STROKE} aria-hidden="true" />;
}
