import { FeaturedCoverflow } from "@/components/landing/featured-coverflow";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { PixelBand } from "@/components/landing/pixel-band";
import { Statement } from "@/components/landing/statement";
import { WaysToPlay } from "@/components/landing/ways-to-play";

export default function Home() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <PixelBand />
      <Statement />
      <FeaturedCoverflow />
      <WaysToPlay />
    </>
  );
}
