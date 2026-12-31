import { describe, expect, it } from "vitest";
import { cities } from "../shared/lines";
import { serviceMidnight } from "../shared/schedule";
import { addTimetabledTrains, scheduledDeparturesFrom, scheduledTrains } from "../shared/scheduledTrains";
import type { LineData, VehicleDto } from "../shared/types";

// Wednesday 3 March 2027, 9am in Melbourne.
const NOW = 1804024800;
const TODAY = "20270303";
const YESTERDAY = "20270302";
const sinceMidnight = (date: string) => NOW - serviceMidnight(date)!;

const hurstbridge = cities.melbourne.hurstbridge;
const { config } = hurstbridge;
const station = (id: string) => hurstbridge.data.stations[id];
const indexOf = (id: string) => config.stations.findIndex((s) => s.id === id);
const [MACLEOD, WATSONIA, GREENSBOROUGH] = ["15326", "15327", "15329"];

const data: LineData = {
  ...hurstbridge.data,
  trips: {
    "outbound-now": { dir: "outbound", dest: "hurstbridge" },
    "express-now": { dir: "outbound", dest: "hurstbridge" },
    "after-midnight": { dir: "outbound", dest: "hurstbridge" },
    "not-started": { dir: "outbound", dest: "hurstbridge" },
    "other-day": { dir: "outbound", dest: "hurstbridge" },
    "ends-at-watsonia": { dir: "outbound", dest: "watsonia" },
  },
  times: {
    patterns: [
      [[1, MACLEOD, 0], [2, WATSONIA, 120], [3, GREENSBOROUGH, 240]],
      [[1, MACLEOD, 0], [3, GREENSBOROUGH, 240]],
      [[1, MACLEOD, 0], [2, WATSONIA, 120]],
    ],
    services: [[TODAY], [YESTERDAY], ["20270310"]],
    trips: {
      "outbound-now": [0, sinceMidnight(TODAY) - 60, 0],
      "express-now": [1, sinceMidnight(TODAY) - 180, 0],
      "after-midnight": [0, sinceMidnight(YESTERDAY) - 60, 1],
      "not-started": [0, sinceMidnight(TODAY) + 600, 0],
      "other-day": [0, sinceMidnight(TODAY) - 60, 2],
      "ends-at-watsonia": [2, sinceMidnight(TODAY) + 300, 0],
    },
  },
};
const lines = { hurstbridge: { config, data } };

describe("timetabled trains", () => {
  describe("placing trains on their line", () => {
    const trains = scheduledTrains(config, data, NOW);
    const train = (tripId: string) => trains.find((t) => t.tripId === tripId);

    it("puts a train between the stations it's timetabled between, as far along as the time says", () => {
      expect(train("outbound-now")).toMatchObject({ segment: indexOf("macleod"), direction: "outbound", scheduled: true });
      expect(train("outbound-now")!.fraction).toBeCloseTo(0.5);
    });

    it("puts an express train on the track it runs along between its stops", () => {
      expect(train("express-now")).toMatchObject({ segment: indexOf("watsonia") });
    });

    it("includes a trip from last night's service that's still running", () => {
      expect(train("after-midnight")).toMatchObject({ segment: indexOf("macleod") });
    });

    it("shows only the trips running now on a day their service runs", () => {
      expect(trains.map((t) => t.tripId).sort()).toEqual(["after-midnight", "express-now", "outbound-now"]);
    });
  });

  describe("adding them to the live trains", () => {
    const liveTrain = (timestamp: number): VehicleDto => ({
      id: "live-train",
      tripId: "live-trip",
      line: "hurstbridge",
      destination: "hurstbridge",
      timestamp,
      direction: "outbound",
      segment: 0,
      fraction: 0,
      trainType: null,
      cars: 6,
      carNumbers: null,
    });

    describe("when a train on the line reported in the last few minutes", () => {
      it("keeps just the live trains", () => {
        expect(addTimetabledTrains([liveTrain(NOW - 60)], lines, NOW).map((v) => v.id)).toEqual(["live-train"]);
      });
    });

    describe("when the line's last report is hours old", () => {
      it("adds the timetabled trains", () => {
        const vehicles = addTimetabledTrains([liveTrain(NOW - 5 * 60 * 60)], lines, NOW);
        expect(vehicles.filter((v) => v.scheduled).map((v) => v.tripId).sort()).toEqual(["after-midnight", "express-now", "outbound-now"]);
      });
    });

    describe("when the feed has nothing on the line", () => {
      it("adds the timetabled trains", () => {
        expect(addTimetabledTrains([], lines, NOW)).toHaveLength(3);
      });
    });
  });

  describe("departures from a station", () => {
    it("lists the trips still to leave today, soonest first", () => {
      expect(scheduledDeparturesFrom("macleod", config, data, NOW).map((d) => [d.tripId, d.time - NOW, d.scheduled])).toEqual([
        ["ends-at-watsonia", 300, true],
        ["not-started", 600, true],
      ]);
    });

    describe("at a station that shows platforms", () => {
      it("gives each departure's platform", () => {
        const withPlatforms = { ...config, platformStations: ["macleod"] };
        const platforms = scheduledDeparturesFrom("macleod", withPlatforms, data, NOW).map((d) => d.platform);
        expect(platforms).toEqual([station("macleod").platforms[MACLEOD], station("macleod").platforms[MACLEOD]]);
      });
    });

    it("leaves out trains that end there", () => {
      expect(scheduledDeparturesFrom("watsonia", config, data, NOW).map((d) => d.tripId)).toEqual(["outbound-now", "after-midnight", "not-started"]);
    });
  });
});
