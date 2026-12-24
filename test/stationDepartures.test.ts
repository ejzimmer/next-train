import { describe, expect, it } from "vitest";
import { mergeStationDepartures } from "../shared/departures";
import type { DepartureDto } from "../shared/types";
import { pickShownDepartures } from "../src/shownDepartures";

const departure = (tripId: string, line: string, time: number): DepartureDto => ({
  tripId,
  line,
  time,
  direction: "outbound",
  destination: null,
  platform: null,
  cancelled: false,
});

describe("a station's departures", () => {
  describe("when a trip runs through from one line to another", () => {
    const caboolture = { departures: [departure("CAIP", "caboolture", 200)], timetabledTrips: { CAIP: {} } };
    const ipswich = { departures: [departure("CAIP", "ipswich", 200), departure("RWIP", "ipswich", 100)], timetabledTrips: { CAIP: {}, RWIP: {} } };
    const merged = mergeStationDepartures([caboolture, ipswich]);

    it("lists it on every line whose timetable has it, soonest first", () => {
      expect(merged.map((d) => `${d.tripId} ${d.line}`)).toEqual(["RWIP ipswich", "CAIP caboolture", "CAIP ipswich"]);
    });

    it("shows it once, under the first of its lines that's switched on", () => {
      expect(pickShownDepartures(merged, new Set(["ipswich"])).map((d) => `${d.tripId} ${d.line}`)).toEqual(["RWIP ipswich", "CAIP ipswich"]);
      expect(pickShownDepartures(merged, new Set(["caboolture", "ipswich"])).map((d) => `${d.tripId} ${d.line}`)).toEqual([
        "RWIP ipswich",
        "CAIP caboolture",
      ]);
    });
  });

  describe("when only some of a trip's lines have it in their timetable", () => {
    it("lists it on those lines alone", () => {
      const merged = mergeStationDepartures([
        { departures: [departure("T1", "frankston", 100)], timetabledTrips: {} },
        { departures: [departure("T1", "stony-point", 100)], timetabledTrips: { T1: {} } },
      ]);
      expect(merged.map((d) => d.line)).toEqual(["stony-point"]);
    });
  });

  describe("when no line has a trip in its timetable", () => {
    it("lists it on the first line that has it in the feed", () => {
      const merged = mergeStationDepartures([
        { departures: [departure("X", "frankston", 100), departure("X", "frankston", 300)], timetabledTrips: {} },
        { departures: [departure("X", "stony-point", 100)], timetabledTrips: {} },
      ]);
      expect(merged.map((d) => `${d.line} ${d.time}`)).toEqual(["frankston 100", "frankston 300"]);
    });
  });
});
