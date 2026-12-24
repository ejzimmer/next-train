import type { Config } from "@netlify/functions";
import { cityFeed, toNum } from "../../shared/feed";
import { buildDepartures, mergeStationDepartures } from "../../shared/departures";
import { cities } from "../../shared/lines";
import { CACHE_HEADERS, cityOf, errorResponse } from "../../shared/http";
import type { DepartureDto, StationDeparturesResponse } from "../../shared/types";

/** Departures from one station (?station=id&city=) on every line that stops there. */
export default async (req: Request) => {
  const station = new URL(req.url).searchParams.get("station");
  const city = cityOf(req);
  const serving = city ? Object.values(cities[city]).filter(({ config }) => config.stations.some((s) => s.id === station)) : [];
  if (!station || !city || !serving.length) return errorResponse(404, "Unknown station");
  try {
    const feed = await cityFeed(city, "trips");
    const now = Date.now() / 1000;
    const departures = mergeStationDepartures(
      serving.map(({ config, data }) => ({ departures: buildDepartures(feed, config, data, now).stations[station], timetabledTrips: data.trips })),
    );
    const body: StationDeparturesResponse = {
      feedTimestamp: toNum(feed.header.timestamp),
      departures,
    };
    return new Response(JSON.stringify(body), { headers: CACHE_HEADERS });
  } catch (e) {
    return errorResponse(502, String(e));
  }
};

export const config: Config = { path: "/api/departures" };
