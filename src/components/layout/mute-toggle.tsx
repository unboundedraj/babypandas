"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMuted } from "@/hooks/use-settings";
import { playSound } from "@/lib/sound";

export function MuteToggle() {
  const [muted, setMuted] = useMuted();
  const label = muted ? "Turn sound on" : "Turn sound off";

  function toggle() {
    setMuted(!muted);
    if (muted) playSound("unmute");
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-lg" aria-label={label} aria-pressed={muted} onClick={toggle}>
            {muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
          </Button>
        }
      />
      <TooltipContent>{muted ? "Sound is off" : "Sound is on"}</TooltipContent>
    </Tooltip>
  );
}
