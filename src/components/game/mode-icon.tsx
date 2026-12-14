import { Bot, Globe, Smartphone, User, type LucideProps } from "lucide-react";
import type { GameMode } from "@/games/types";

const icons = { solo: User, local: Smartphone, bot: Bot, online: Globe } as const;

export function ModeIcon({ mode, ...props }: { mode: GameMode } & LucideProps) {
  const Icon = icons[mode];
  return <Icon aria-hidden="true" {...props} />;
}
