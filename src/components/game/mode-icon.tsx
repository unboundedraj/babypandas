import { Bot, Globe, Smartphone, type LucideProps } from "lucide-react";
import type { GameMode } from "@/games/types";

const icons = { local: Smartphone, bot: Bot, online: Globe } as const;

export function ModeIcon({ mode, ...props }: { mode: GameMode } & LucideProps) {
  const Icon = icons[mode];
  return <Icon aria-hidden="true" {...props} />;
}
