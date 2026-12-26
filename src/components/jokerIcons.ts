import { Bomb, Coins, Hourglass, Lightbulb, RefreshCw, type LucideIcon } from 'lucide-react';
import type { JokerKind } from '../types';

export const JOKER_ICONS: Record<JokerKind, LucideIcon> = {
  fifty: Lightbulb, time: Hourglass, swap: RefreshCw, double: Coins, catapult: Bomb,
};
