import {
  BarChart3,
  BookOpen,
  Bot,
  Calculator,
  CircleAlert,
  Database,
  Globe2,
  Layers,
  Megaphone,
  PackageSearch,
  Plug,
  Radar,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';

const icons = {
  chart: BarChart3,
  book: BookOpen,
  bot: Bot,
  calculator: Calculator,
  alert: CircleAlert,
  database: Database,
  globe: Globe2,
  layers: Layers,
  marketing: Megaphone,
  product: PackageSearch,
  plug: Plug,
  radar: Radar,
  settings: Settings,
  shield: ShieldCheck,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  truck: Truck,
  wallet: Wallet,
};
export function SectionTitle({
  as: Tag = 'h3',
  icon = 'chart',
  className = '',
  children,
  id,
}: {
  as?: 'h2' | 'h3' | 'h4' | 'span';
  icon?: keyof typeof icons;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  const Icon = icons[icon];
  return (
    <Tag id={id} data-section-title className={`section-title ${className}`}>
      <Icon aria-hidden="true" className="section-title-icon" />
      <span className="min-w-0">{children}</span>
    </Tag>
  );
}
