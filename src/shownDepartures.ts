import type { DepartureDto } from "../shared/types";

/** The departures on switched-on lines, each trip under the first of its lines that's on. */
export function pickShownDepartures(departures: DepartureDto[], onLine: Set<string>): DepartureDto[] {
  const lineOfTrip = new Map<string, string>();
  return departures.filter(
    (d) => onLine.has(d.line) && (lineOfTrip.get(d.tripId) ?? lineOfTrip.set(d.tripId, d.line).get(d.tripId)) === d.line,
  );
}
