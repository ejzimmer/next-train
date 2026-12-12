import { describe, expect, it } from "vitest";
import { hasLaterPeriods, keepComingWeek } from "../src/comingWeek";
import type { AlertDto } from "../shared/types";

const DAY = 24 * 3600;
const NOW = 1_800_000_000;

const alertWith = (...periods: AlertDto["periods"]) => ({ alert: { id: "a", periods } as AlertDto });

describe("the coming week of disruptions", () => {
  describe("an alert running now with more periods weeks later", () => {
    const entry = alertWith({ start: NOW - DAY, end: NOW + DAY }, { start: NOW + 30 * DAY, end: NOW + 31 * DAY });

    it("keeps only the period running now", () => {
      expect(keepComingWeek([entry], NOW)[0].alert.periods).toEqual([{ start: NOW - DAY, end: NOW + DAY }]);
    });

    it("counts as having later periods", () => {
      expect(hasLaterPeriods([entry], NOW)).toBe(true);
    });
  });

  describe("an alert starting in six weeks", () => {
    const entry = alertWith({ start: NOW + 42 * DAY, end: NOW + 70 * DAY });

    it("is left out", () => {
      expect(keepComingWeek([entry], NOW)).toEqual([]);
    });

    it("counts as having later periods", () => {
      expect(hasLaterPeriods([entry], NOW)).toBe(true);
    });
  });

  describe("an open-ended alert with no periods", () => {
    const entry = alertWith();

    it("is kept", () => {
      expect(keepComingWeek([entry], NOW)).toEqual([entry]);
    });

    it("has no later periods", () => {
      expect(hasLaterPeriods([entry, alertWith({ start: NOW + DAY, end: NOW + 2 * DAY })], NOW)).toBe(false);
    });
  });
});
