import { describe, expect, it } from "vitest";
import { suggestUsername, usernameProblem } from "./username";

describe("usernames", () => {
  it("accepts letters, numbers, underscores and inner dots", () => {
    expect(usernameProblem("panda_fan.42")).toBeNull();
  });
  it("rejects short, long and odd names", () => {
    expect(usernameProblem("ab")).toMatch(/at least/);
    expect(usernameProblem("a".repeat(21))).toMatch(/at most/);
    expect(usernameProblem(".ana")).toMatch(/letters/);
    expect(usernameProblem("ana..b")).toMatch(/letters/);
    expect(usernameProblem("ana b")).toMatch(/letters/);
  });
  it("suggests a valid name from a display name or email", () => {
    expect(suggestUsername("Ana López")).toBe("ana_lopez");
    expect(suggestUsername("jo@example.com")).toMatch(/^jo\d/);
    expect(usernameProblem(suggestUsername("!!"))).toBeNull();
  });
});
