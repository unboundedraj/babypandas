import { FeaturedCoverflow } from "@/components/landing/featured-coverflow";
import { PlayScene } from "@/components/landing/scene/play-scene";
import { Statement } from "@/components/landing/statement";
import { WaysToPlay } from "@/components/landing/ways-to-play";

export default function Home() {
  return (
    <>
      <PlayScene />
      <Statement />
      <FeaturedCoverflow />
      <WaysToPlay />
    </>
  );
}
