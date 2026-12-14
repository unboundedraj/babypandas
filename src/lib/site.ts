export const site = {
  name: "babypandas",
  title: "babypandas: free games to play with friends",
  description:
    "Free board and party games for 2 to 4 players. Type your names and play on one device or against the computer. No signup, no download.",
  /** Production URL, provided by Vercel at build time. */
  url: process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000",
};

export const navLinks = [
  { href: "/games", label: "Games" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/me", label: "Your stats" },
] as const;
