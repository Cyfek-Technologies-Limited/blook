import { describe, expect, it } from "vitest";
import { calculateDeposit, overlaps, slotFitsWorkingHours } from "../src/modules/booking";

describe("booking business rules", () => {
  it("calculates deposit in integer kobo", () => {
    expect(calculateDeposit(8_500_000, 10)).toEqual({ depositAmount: 850_000, balanceAmount: 7_650_000 });
    expect(calculateDeposit(999, 10)).toEqual({ depositAmount: 100, balanceAmount: 899 });
  });
  it("rejects unsafe money values and invalid deposit percentages", () => {
    expect(() => calculateDeposit(100, 101)).toThrow(RangeError);
    expect(() => calculateDeposit(Number.MAX_SAFE_INTEGER + 1, 10)).toThrow(RangeError);
  });
  it("uses half-open booking intervals so adjacent appointments do not collide", () => {
    const startAt = new Date("2030-01-01T10:00:00Z"); const endAt = new Date("2030-01-01T11:00:00Z");
    expect(overlaps({ startAt, endAt }, { startAt: endAt, endAt: new Date("2030-01-01T12:00:00Z") })).toBe(false);
    expect(overlaps({ startAt, endAt }, { startAt: new Date("2030-01-01T10:59:00Z"), endAt: new Date("2030-01-01T12:00:00Z") })).toBe(true);
  });
  it("requires a slot to fit entirely inside local working hours", () => {
    const day = new Date(2030, 0, 2);
    const starts = new Date(day); starts.setHours(17, 30, 0, 0); const ends = new Date(day); ends.setHours(18, 30, 0, 0);
    expect(slotFitsWorkingHours(starts, ends, "09:00", "18:00")).toBe(false);
    ends.setHours(18, 0, 0, 0); expect(slotFitsWorkingHours(starts, ends, "09:00", "18:00")).toBe(true);
  });
});
