/**
 * Melbourne trains where the timetable says they are, and the departures it lists, for a line Metro's live feeds
 * have nothing current on. Drawn greyed as timetabled, like trams (shared/scheduledTrams.ts), and replaced by live
 * reports as soon as the feeds have them again.
 */
import { placeOnLine } from "./position";
import { runsOn, serviceDateOf, serviceMidnight, stationsByStop } from "./schedule";
import type { DepartureDto, LineConfig, LineData, VehicleDto } from "./types";

/** How old (in seconds) a train's report can be and still count as live; the page hides older ones. */
const RECENT_REPORT = 10 * 60;
/** How far ahead (in seconds) timetabled departures are listed. */
const DEPARTURES_AHEAD = 2 * 60 * 60;

interface TimetabledRun {
  tripId: string;
  /** [stop_sequence, stop_id, seconds after the start] of each stop on the line. */
  stops: [number, string, number][];
  /** Unix seconds at the trip's first stop on the line. */
  startsAt: number;
}

/** Each of the line's trips on yesterday's and today's service days (a late-night train runs past midnight). */
function* listTimetabledRuns(data: LineData, now: number): Generator<TimetabledRun> {
  const times = data.times;
  if (!times?.services) return;
  const days = [serviceDateOf(now - 86_400), serviceDateOf(now)].map((date) => ({ date, midnight: serviceMidnight(date)! }));
  for (const [tripId, [pattern, start, service]] of Object.entries(times.trips)) {
    if (service == null || !data.trips[tripId]) continue;
    for (const { date, midnight } of days)
      if (runsOn(times.services, service, date)) yield { tripId, stops: times.patterns[pattern], startsAt: midnight + start };
  }
}

/** The line's trains placed where the timetable has them now, between the stations either side. */
export function scheduledTrains(line: LineConfig, data: LineData, now: number): VehicleDto[] {
  const stationOf = stationsByStop(data);
  const trains: VehicleDto[] = [];
  for (const { tripId, stops, startsAt } of listTimetabledRuns(data, now)) {
    const elapsed = now - startsAt;
    const k = stops.findIndex(([, , offset], i) => i < stops.length - 1 && offset <= elapsed && elapsed < stops[i + 1][2]);
    if (k < 0) continue;
    const from = data.stations[stationOf.get(stops[k][1]) ?? ""];
    const to = data.stations[stationOf.get(stops[k + 1][1]) ?? ""];
    if (!from || !to) continue;
    const share = (elapsed - stops[k][2]) / (stops[k + 1][2] - stops[k][2]);
    const placed = placeOnLine(from.lat + (to.lat - from.lat) * share, from.lon + (to.lon - from.lon) * share, line, data);
    if (!placed) continue;
    const { dir, dest } = data.trips[tripId];
    trains.push({
      id: `timetabled:${tripId}`,
      tripId,
      line: line.id,
      destination: dest,
      timestamp: now,
      direction: dir,
      segment: placed.segment,
      fraction: placed.fraction,
      trainType: null,
      cars: 0,
      carNumbers: null,
      scheduled: true,
    });
  }
  return trains;
}

/** The line's timetabled departures from one station over the next couple of hours, soonest first. */
export function scheduledDeparturesFrom(stationId: string, line: LineConfig, data: LineData, now: number): DepartureDto[] {
  const stationOf = stationsByStop(data);
  const showsPlatform = line.platformStations.includes(stationId);
  const departures: DepartureDto[] = [];
  for (const { tripId, stops, startsAt } of listTimetabledRuns(data, now)) {
    const { dir, dest } = data.trips[tripId];
    if (dest === stationId) continue;
    for (const [, stopId, offset] of stops) {
      const time = startsAt + offset;
      if (stationOf.get(stopId) !== stationId || time < now || time > now + DEPARTURES_AHEAD) continue;
      const platform = showsPlatform ? (data.stations[stationId].platforms[stopId] ?? null) : null;
      departures.push({ tripId, time, direction: dir, destination: dest, line: line.id, platform, cancelled: false, scheduled: true });
    }
  }
  return departures.sort((a, b) => a.time - b.time);
}

/**
 * `vehicles`, plus timetabled trains on each Melbourne train line none of them has reported from recently: Metro's
 * feed can stop updating for hours while still sending its last reports.
 */
export function addTimetabledTrains(vehicles: VehicleDto[], lines: Record<string, { config: LineConfig; data: LineData }>, now: number) {
  const recentlyLive = new Set(vehicles.filter((v) => now - v.timestamp <= RECENT_REPORT).map((v) => v.line));
  const timetabled = Object.values(lines)
    .filter(({ config }) => config.mode === "metro-train" && !recentlyLive.has(config.id))
    .flatMap(({ config, data }) => scheduledTrains(config, data, now));
  return [...vehicles, ...timetabled];
}
