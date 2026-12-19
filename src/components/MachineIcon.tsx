import { CookingPot, Cuboid, Droplets, Fan, Flame, Refrigerator, Salad, Snowflake, Store, ThermometerSnowflake, Warehouse, Wind, Wrench } from "lucide-react";

const ICONS: [RegExp, typeof Wrench][] = [
  [/chambre froide n/i, Snowflake], [/chambre froide/i, Warehouse], [/vitrine/i, Store], [/saladette/i, Salad], [/glaçon/i, Cuboid],
  [/armoire/i, Refrigerator], [/lave/i, Droplets], [/four/i, Flame], [/hotte/i, Wind], [/fourneau/i, CookingPot], [/groupe/i, Fan], [/cellule/i, ThermometerSnowflake],
];

/** A recognisable picture for each machine type, so a schedule reads at a glance. */
export function MachineIcon({ type, size = 16, className = "" }: { type?: string | null; size?: number; className?: string }) {
  const Icon = ICONS.find(([re]) => re.test(type ?? ""))?.[1] ?? Wrench;
  return <Icon size={size} className={className} aria-hidden />;
}
