import {
  Activity,
  BarChart3,
  Filter,
  Gauge,
  Gift,
  GitCompareArrows,
  LayoutDashboard,
  ShieldAlert,
  Table2,
  TrendingUp,
  TriangleAlert,
  Upload,
  type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  Upload,
  LayoutDashboard,
  TrendingUp,
  BarChart3,
  GitCompareArrows,
  Gauge,
  Activity,
  Filter,
  Gift,
  TriangleAlert,
  Table2,
  ShieldAlert,
};

export function SectionIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} />;
}
