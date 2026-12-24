import { describe, expect, it } from "vitest";
import { cities } from "../shared/lines";
import { isLineRoute, isLineTrip } from "../shared/routes";
import { melbourneTramType } from "../shared/trainType";
import { serviceMidnight } from "../shared/schedule";
import { scheduledTrams, scheduledTrip } from "../shared/scheduledTrams";
import { TRAM_LINES, type TramTimetable } from "../shared/trams";
import type { LineData } from "../shared/types";
import { NETWORKS } from "../src/networks";
import { networkGeometry, TRAM_SPACING } from "../src/schematic";

const route = (n: string) => TRAM_LINES.find((l) => l.id === `tram-${n}`)!;

describe("trams", () => {
  it("has every route, each with its stops placed and located", () => {
    expect(TRAM_LINES.length).toBeGreaterThanOrEqual(20);
    for (const line of TRAM_LINES) {
      expect(line.stations.length, line.name).toBeGreaterThan(5);
      for (const s of line.stations) {
        expect(Number.isFinite(s.x) && Number.isFinite(s.y), `${line.name}: ${s.name}`).toBe(true);
        expect(cities.melbourne[line.id].data.stations[s.id]?.stopIds.length, `${line.name}: ${s.name}`).toBeGreaterThan(0);
      }
    }
  });

  it("knows each route's trips, with where they're headed", () => {
    const { data } = cities.melbourne["tram-109"];
    const trips = Object.values(data.trips);
    expect(trips.length).toBeGreaterThan(100);
    expect(trips.some((t) => t.dir === "outbound")).toBe(true);
    expect(trips.some((t) => t.dir === "citybound")).toBe(true);
    expect(trips.every((t) => typeof t.dest === "string" && t.dest.length > 0)).toBe(true);
  });

  it("matches a route by its number only", () => {
    expect(isLineRoute("aus:vic:vic-03-1:", route("1"))).toBe(true);
    expect(isLineRoute("1", route("1"))).toBe(true);
    expect(isLineRoute("aus:vic:vic-03-11:", route("1"))).toBe(false);
    expect(isLineRoute("aus:vic:vic-03-109:", route("1"))).toBe(false);
    expect(isLineRoute("aus:vic:vic-03-109:", route("109"))).toBe(true);
    expect(isLineRoute("aus:vic:vic-02-HBE:", route("1"))).toBe(false);
  });

  it("takes a trip without a route as the route whose timetable has it", () => {
    const { config, data } = cities.melbourne["tram-96"];
    const tripId = Object.keys(data.trips)[0];
    expect(isLineTrip({ tripId }, config, data)).toBe(true);
    expect(isLineTrip({ tripId }, route("86"), cities.melbourne["tram-86"].data)).toBe(false);
  });

  it("names a tram's class from its fleet number", () => {
    expect(melbourneTramType("6011")).toEqual({ type: "E-class", cars: 1, carNumbers: ["6011"] });
    expect(melbourneTramType("Z3-180").type).toBe("Z3-class");
    expect(melbourneTramType("2035").type).toBe("B-class");
    expect(melbourneTramType("9999").type).toBeNull();
  });

  it("draws routes sharing a street side by side, closer than the trains", () => {
    const [a, b] = [route("86"), route("96")];
    const geo = networkGeometry([a, b], NETWORKS.melbourne.lines, NETWORKS.melbourne);
    // A stop both run through.
    const shared = a.stations.find((s, i) => i > 0 && i < a.stations.length - 1 && b.stations.some((t) => t.id === s.id))!;
    expect(shared).toBeDefined();
    const pa = geo.get(a.id)!.stations[a.stations.indexOf(shared)];
    const pb = geo.get(b.id)!.stations[b.stations.findIndex((s) => s.id === shared.id)];
    expect(Math.hypot(pa[0] - pb[0], pa[1] - pb[1])).toBeCloseTo(TRAM_SPACING, 0);
  });
});

describe("timetabled trams", () => {
  // Wednesday 3 March 2027, 9am in Melbourne.
  const NOW = 1804024800;
  const TODAY = "20270303";
  const YESTERDAY = "20270302";
  const sinceMidnight = (date: string) => NOW - serviceMidnight(date)!;

  const { config, data } = cities.melbourne["tram-96"];
  const [first, second, third] = config.stations.map((s) => data.stations[s.id].stopIds[0]);
  const timetable: TramTimetable = {
    generatedAt: "2027-03-01T00:00:00Z",
    stopIds: {},
    services: [[TODAY], [YESTERDAY], ["20270310"]],
    routes: {
      "96": {
        patterns: [
          { dir: "outbound", dest: "Outbound", stops: [[1, first, 0], [2, second, 120], [3, third, 240]] },
          { dir: "citybound", dest: "Citybound", stops: [[1, third, 0], [2, second, 120], [3, first, 240]] },
        ],
        trips: {
          "outbound-now": [0, sinceMidnight(TODAY) - 60, 0],
          "citybound-now": [1, sinceMidnight(TODAY) - 180, 0],
          "after-midnight": [0, sinceMidnight(YESTERDAY) - 60, 1],
          "not-started": [0, sinceMidnight(TODAY) + 600, 0],
          finished: [0, sinceMidnight(TODAY) - 600, 0],
          "other-day": [0, sinceMidnight(TODAY) - 60, 2],
        },
      },
    },
  };
  const trams = scheduledTrams(config, data, timetable, NOW);
  const tram = (tripId: string) => trams.find((t) => t.tripId === tripId);

  describe("placing trams on their route", () => {
    it("puts a tram between the stops it's timetabled between, as far along as the time says", () => {
      expect(tram("outbound-now")).toMatchObject({ segment: 0, fraction: 0.5, direction: "outbound", scheduled: true });
      expect(tram("citybound-now")).toMatchObject({ segment: 0, fraction: 0.5, direction: "citybound", scheduled: true });
    });

    it("includes a trip from last night's service that's still running", () => {
      expect(tram("after-midnight")).toMatchObject({ segment: 0, fraction: 0.5 });
    });

    it("shows only the trips running now on a day their service runs", () => {
      expect(trams.map((t) => t.tripId).sort()).toEqual(["after-midnight", "citybound-now", "outbound-now"]);
    });
  });

  describe("a timetabled tram's trip", () => {
    const { patterns, trips } = timetable.routes["96"];
    const tripData: LineData = {
      ...data,
      times: {
        patterns: patterns.map((p) => p.stops),
        trips: Object.fromEntries(Object.entries(trips).map(([tripId, [pattern, start]]) => [tripId, [pattern, start]])),
      },
    };

    it("lists the stops still ahead, at their timetabled times", () => {
      const trip = scheduledTrip("outbound-now", tripData, NOW)!;
      expect(trip.stops.map((s) => [s.station, s.time - NOW])).toEqual([
        [config.stations[1].id, 60],
        [config.stations[2].id, 180],
      ]);
    });
  });
});
