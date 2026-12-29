"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RoomMessage } from "@/components/rooms/room-ui";
import { TurnRoomScreen } from "@/components/rooms/turn-room-screen";
import { Button } from "@/components/ui/button";
import { CharadesRoomScreen } from "@/games/charades/room-screen";
import { JigsawRoomScreen } from "@/games/jigsaw/room-screen";
import { RockRoomScreen } from "@/games/rock-blaster/room-screen";
import { TankRoomScreen } from "@/games/panda-tanks/room-screen";
import { ScribbleRoomScreen } from "@/games/panda-scribble/room-screen";
import { isRoomCode } from "@/games/jigsaw/room";
import { onlineGame } from "@/games/online/engines";
import { lookupTurnRoom } from "@/lib/rooms/lookup";
import { roomsEnabled } from "@/lib/rooms/transport";

type Found =
  | { kind: "turn"; slug: string }
  | { kind: "jigsaw" }
  | { kind: "charades" }
  | { kind: "rocks" }
  | { kind: "tanks" }
  | { kind: "scribble" }
  | { kind: "error" }
  | null;

/**
 * /room/CODE: the creator's link says which game (?game=slug). A typed code
 * or a shared link without it asks the room server which game the room plays.
 */
export function RoomRouter({ code }: { code: string }) {
  const wanted = useSearchParams().get("game");
  const known: Found =
    wanted === "jigsaw"
      ? { kind: "jigsaw" }
      : wanted === "charades"
        ? { kind: "charades" }
        : wanted === "rock-blaster"
          ? { kind: "rocks" }
          : wanted === "panda-tanks"
            ? { kind: "tanks" }
            : wanted === "panda-scribble"
              ? { kind: "scribble" }
              : onlineGame(wanted)
            ? { kind: "turn", slug: wanted! }
            : null;
  const [found, setFound] = useState<Found>(null);
  const [attempt, setAttempt] = useState(0);
  const needsLookup = !known && roomsEnabled && isRoomCode(code);

  useEffect(() => {
    if (!needsLookup) return;
    let cancelled = false;
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), 10000);
    lookupTurnRoom(code, abort.signal)
      .then(
        (slug) =>
          !cancelled &&
          setFound(
            slug === "charades"
              ? { kind: "charades" }
              : slug === "rock-blaster"
                ? { kind: "rocks" }
                : slug === "panda-tanks"
                  ? { kind: "tanks" }
                  : slug === "panda-scribble"
                    ? { kind: "scribble" }
                    : onlineGame(slug)
                  ? { kind: "turn", slug: slug! }
                  : { kind: "jigsaw" },
          ),
      )
      .catch(() => !cancelled && setFound({ kind: "error" }))
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [attempt, code, needsLookup]);

  const room = known ?? (needsLookup ? found : { kind: "jigsaw" as const });
  if (room?.kind === "turn")
    return <TurnRoomScreen code={code} slug={room.slug} />;
  if (room?.kind === "jigsaw") return <JigsawRoomScreen code={code} />;
  if (room?.kind === "charades") return <CharadesRoomScreen code={code} />;
  if (room?.kind === "rocks") return <RockRoomScreen code={code} />;
  if (room?.kind === "tanks") return <TankRoomScreen code={code} />;
  if (room?.kind === "scribble") return <ScribbleRoomScreen code={code} />;
  if (room?.kind === "error") {
    return (
      <RoomMessage
        title="Couldn’t reach the room"
        text="Check your connection and try again."
        href="/games"
        action="See All Games"
      >
        <Button
          variant="outline"
          size="lg"
          onClick={() => {
            setFound(null);
            setAttempt((a) => a + 1);
          }}
        >
          Try Again
        </Button>
      </RoomMessage>
    );
  }
  return (
    <p className="py-20 text-center text-muted-foreground" aria-live="polite">
      Finding room {code}…
    </p>
  );
}
