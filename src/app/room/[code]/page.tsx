import type { Metadata } from "next";
import { Suspense } from "react";
import { JigsawRoomScreen } from "@/games/jigsaw/room-screen";

export function generateStaticParams() {
  // Rooms are created on the fly; one placeholder lets the route prerender its shell.
  return [{ code: "ROOMS" }];
}

export async function generateMetadata({ params }: PageProps<"/room/[code]">): Promise<Metadata> {
  const { code } = await params;
  return { title: `Room ${code.toUpperCase()}`, robots: { index: false } };
}

async function Room({ params }: { params: PageProps<"/room/[code]">["params"] }) {
  const { code } = await params;
  return <JigsawRoomScreen code={code.toUpperCase()} />;
}

export default function RoomPage({ params }: PageProps<"/room/[code]">) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted-foreground">Opening the room…</p>}>
      <Room params={params} />
    </Suspense>
  );
}
