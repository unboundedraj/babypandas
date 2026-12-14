import { describe, expect, it } from "vitest";
import { filterCatalog, parseFilters, supportsPlayerCount, type CatalogEntry } from "./catalog";
import type { GameMeta } from "./types";

const meta = (over: Partial<GameMeta>): GameMeta => ({
  slug: "g",
  name: "G",
  tagline: "",
  description: "",
  minPlayers: 2,
  maxPlayers: 2,
  modes: ["local"],
  category: "classic",
  avgDurationMin: 5,
  ...over,
});
const entry = (over: Partial<GameMeta>): CatalogEntry => ({ meta: meta(over), status: "available" });

describe("supportsPlayerCount", () => {
  it("matches exact counts inside the range", () => {
    expect(supportsPlayerCount(meta({ minPlayers: 2, maxPlayers: 4 }), "3")).toBe(true);
    expect(supportsPlayerCount(meta({ minPlayers: 2, maxPlayers: 2 }), "3")).toBe(false);
  });
  it("treats 4+ as games that allow four or more", () => {
    expect(supportsPlayerCount(meta({ maxPlayers: 4 }), "4+")).toBe(true);
    expect(supportsPlayerCount(meta({ maxPlayers: 3 }), "4+")).toBe(false);
  });
});

describe("filterCatalog", () => {
  const list = [
    entry({ slug: "a", modes: ["local", "bot"], category: "classic" }),
    entry({ slug: "b", maxPlayers: 4, modes: ["local"], category: "board" }),
  ];
  const slugs = (e: CatalogEntry[]) => e.map((x) => x.meta.slug);

  it("returns everything with no filters", () => {
    expect(slugs(filterCatalog(list, {}))).toEqual(["a", "b"]);
  });
  it("combines filters", () => {
    expect(slugs(filterCatalog(list, { mode: "bot" }))).toEqual(["a"]);
    expect(slugs(filterCatalog(list, { players: "4+", category: "board" }))).toEqual(["b"]);
    expect(slugs(filterCatalog(list, { players: "4+", mode: "bot" }))).toEqual([]);
  });
});

describe("parseFilters", () => {
  it("keeps known values and drops unknown ones", () => {
    const params = new URLSearchParams("players=4%2B&mode=zoom&category=board");
    expect(parseFilters(params)).toEqual({ players: "4+", mode: undefined, category: "board" });
  });
});
