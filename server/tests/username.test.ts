import { describe, expect, it } from "vitest";
import { USERNAME_PATTERN, usernameBaseFromProfile, usernameCandidate } from "../src/lib/username";

describe("social signup username", () => {
  it("derives a rule-compliant username from an email local part", () => {
    expect(usernameBaseFromProfile("Ada.Lovelace+art@example.com", "Ada Lovelace")).toBe("ada.lovelaceart");
  });

  it("falls back to the display name and then a generic prefix", () => {
    expect(usernameBaseFromProfile("a@example.com", "Ada Lovelace")).toBe("adalovelace");
    expect(usernameBaseFromProfile(null, "Li")).toBe("userli");
    expect(usernameBaseFromProfile(null, null)).toBe("user");
  });

  it("keeps suffixed candidates within the 30 character limit", () => {
    const candidate = usernameCandidate("a".repeat(30), "4821");
    expect(candidate).toHaveLength(30);
    expect(USERNAME_PATTERN.test(candidate)).toBe(true);
  });
});
