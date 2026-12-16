import {
  Thermometer,
  Sparkles, Target, Flame, Compass, Flag, Landmark, Route, Globe2, Crosshair, Search, Zap, Keyboard, CalendarCheck, Trophy, Star, Stamp,
  RotateCw, Map, MousePointerClick, MapPin, Shapes, Network, ArrowUpDown, Mountain, Waves, ListOrdered, Crown, Lightbulb, Timer,
  Plane, Sailboat, Tent, Palmtree, Castle, Telescope, Bird, Rocket, Gamepad2, Utensils, Building2, PartyPopper, Snowflake, Drama, Sun, Medal, Leaf, Swords, Puzzle, type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  Thermometer,
  Sparkles, Target, Flame, Compass, Flag, Landmark, Route, Globe2, Crosshair, Search, Zap, Keyboard, CalendarCheck, Trophy, Star, Stamp,
  RotateCw, Map, MousePointerClick, MapPin, Shapes, Network, ArrowUpDown, Mountain, Waves, ListOrdered, Crown, Lightbulb, Timer,
  Plane, Sailboat, Tent, Palmtree, Castle, Telescope, Bird, Rocket, Gamepad2, Utensils, Building2, PartyPopper, Snowflake, Drama, Sun, Medal, Leaf, Swords, Puzzle,
};
export function Icon({ name, className, size }: { name: string; className?: string; size?: number }) {
  const C = ICONS[name] ?? Star;
  return <C className={className} size={size} />;
}
