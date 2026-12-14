import { FeaturedGames } from "@/components/landing/featured-games";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { WaysToPlay } from "@/components/landing/ways-to-play";

export default function Home() {
  return (
    <>
      <Hero />
      <FeaturedGames />
      <HowItWorks />
      <WaysToPlay />
    </>
  );
}
