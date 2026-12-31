/**
 * Trams where the timetable says they are, for when PTV's live tram feeds send nothing: drawn greyed as
 * timetabled, and replaced by live positions as soon as the feed has them. With how late each is running (from
 * the Timetable API, shared/ptvTimetable.ts), they're placed where that puts them instead, and drawn as live.
 */
import type { LiveTram } from "./ptvTimetable";
import { nearestServiceMidnight, runsOn, serviceDateOf, serviceMidnight, stationsByStop } from "./schedule";
import { TIME_ZONES } from "./time";
import { melbourneTramType } from "./trainType";
import type { TramTimetable } from "./trams";
import type { LineConfig, LineData, TripDto, VehicleDto } from "./types";

/**
 * Each running trip's place on the line now, by its timetable (today's trips and last night's still out),
 * shifted by its delay when `live` has it.
 */
export function scheduledTrams(
  line: LineConfig,
  data: LineData,
  timetable: TramTimetable,
  now: number,
  live?: Map<string, LiveTram>,
): VehicleDto[] {
  const route = timetable.routes[line.id.replace(/^tram-/, "")];
  if (!route) return [];
  const stationOf = stationsByStop(data);
  const index = new Map(line.stations.map((s, i) => [s.id, i]));
  const days = [serviceDateOf(now - 86_400), serviceDateOf(now)].map((date) => ({ date, midnight: serviceMidnight(date)! }));
  const out: VehicleDto[] = [];
  for (const [tripId, [p, start, service]] of Object.entries(route.trips)) {
    const known = live?.get(tripId);
    for (const { date, midnight } of days) {
      const t = now - (known?.delay ?? 0) - (midnight + start);
      const { stops, dir, dest } = route.patterns[p];
      if (t < 0 || t > stops[stops.length - 1][2] || !runsOn(timetable.services, service, date)) continue;
      const k = stops.findIndex((s, i) => i < stops.length - 1 && s[2] <= t && t < stops[i + 1][2]);
      if (k < 0) continue;
      const i = index.get(stationOf.get(stops[k][1]) ?? "");
      const j = index.get(stationOf.get(stops[k + 1][1]) ?? "");
      if (i == null || j == null || Math.abs(i - j) !== 1) continue;
      const f = (t - stops[k][2]) / (stops[k + 1][2] - stops[k][2]);
      const tram = known?.fleet ? melbourneTramType(known.fleet) : null;
      out.push({
        id: known ? `live:${tripId}` : `timetabled:${tripId}`,
        tripId,
        line: line.id,
        destination: dest,
        timestamp: now,
        direction: dir,
        segment: Math.min(i, j),
        fraction: j > i ? f : 1 - f,
        trainType: tram?.type ?? null,
        cars: 1,
        carNumbers: tram?.carNumbers ?? null,
        ...(known ? { delay: known.delay } : { scheduled: true }),
      });
    }
  }
  return out;
}

/** A Melbourne trip's remaining stops by its timetable (less `delay` seconds late), when the live feed doesn't have it. */
export function scheduledTrip(tripId: string, data: LineData, now: number, delay: number | null = null): TripDto | null {
  const timed = data.times?.trips[tripId];
  if (!timed) return null;
  const [p, start] = timed;
  const midnight = nearestServiceMidnight(start, now, TIME_ZONES.melbourne);
  const stationOf = stationsByStop(data);
  const stops = data.times!.patterns[p]
    .map(([, stop, offset]) => ({ station: stationOf.get(stop) ?? "", time: midnight + start + offset + (delay ?? 0), platform: null }))
    .filter((s) => s.station && s.time >= now - 30);
  return { tripId, destination: data.trips[tripId]?.dest ?? null, viaLoop: null, delay, stops };
}
