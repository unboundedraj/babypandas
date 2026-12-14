import { describe, expect, it } from "vitest";
import { isSameOrigin, visitKey } from "./visits";

describe("visit counter helpers", () => {
  it("keeps a separate count per environment", () => {
    expect(visitKey("production")).toBe("visits:production");
    expect(visitKey("preview")).toBe("visits:preview");
    expect(visitKey(undefined)).toBe("visits:development");
    expect(visitKey("something-else")).toBe("visits:development");
  });

  it("only accepts requests from the site's own origin", () => {
    expect(isSameOrigin("https://babypandas.vercel.app", "babypandas.vercel.app")).toBe(true);
    expect(isSameOrigin("http://localhost:3000", "localhost:3000")).toBe(true);
    expect(isSameOrigin("https://evil.example", "babypandas.vercel.app")).toBe(false);
    expect(isSameOrigin(null, "babypandas.vercel.app")).toBe(false);
    expect(isSameOrigin("not a url", "babypandas.vercel.app")).toBe(false);
  });
});
