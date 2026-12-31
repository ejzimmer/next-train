/** Reading GTFS Schedule zips, shared by the build-gtfs scripts. */
import { readFileSync } from "node:fs";
import { strFromU8 } from "fflate";
import { parse } from "csv-parse/sync";

export type Row = Record<string, string>;
export type Files = Record<string, Uint8Array>;

export async function load(source: string, headers: Record<string, string> = {}): Promise<Uint8Array> {
  if (!/^https?:/.test(source)) return readFileSync(source);
  console.log(`Downloading ${source}`);
  const res = await fetch(source, { headers });
  if (!res.ok) throw new Error(`${source} returned ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export function csv(files: Files, name: string): Row[] {
  const file = files[name];
  if (!file) throw new Error(`${name} missing from feed`);
  return parse(strFromU8(file), { columns: true, skip_empty_lines: true, bom: true });
}

/** How many bytes of a file are decoded to text at once. */
const CHUNK_BYTES = 16 * 1024 * 1024;

export type StopTimeRow = (tripId: string, stopId: string, seq: number, time: number | null) => void;

/**
 * Calls `row` with each stop_times.txt row's trip id, stop id, stop sequence and time (departure, else
 * arrival, in seconds after midnight; null when neither is given).
 */
export function eachStopTime(files: Files, row: StopTimeRow) {
  createStopTimeReader(row)(files["stop_times.txt"], true);
}

/** Like eachStopTime, for stop_times.txt's bytes in as many pieces as they come (see createLineReader). */
export function createStopTimeReader(row: StopTimeRow) {
  const seconds = (hms: string) => hms.split(":").reduce((t, part) => t * 60 + Number(part), 0);
  const unquote = (v: string | undefined) => (v ?? "").replace(/"/g, "").trim();
  let columns: number[] | null = null;
  const readLine = (line: string) => {
    const cells = line.replace(/\r$/, "").split(",");
    if (!columns) {
      const header = cells.map((c) => unquote(c).replace(/^\uFEFF/, ""));
      columns = ["trip_id", "stop_id", "stop_sequence", "arrival_time", "departure_time"].map((c) => header.indexOf(c));
      return;
    }
    const [ti, si, qi, ai, di] = columns;
    const tripId = unquote(cells[ti]);
    if (!tripId) return;
    const time = unquote(cells[di]) || unquote(cells[ai]);
    row(tripId, unquote(cells[si]), Number(unquote(cells[qi])), time ? seconds(time) : null);
  };
  return createLineReader(readLine);
}

/**
 * Returns a function that takes a text file's bytes, in as many pieces as they come, and calls `onLine` with
 * each non-empty line. The text is decoded a slice at a time, because a whole GTFS file can be longer than a
 * string is allowed to be.
 */
export function createLineReader(onLine: (line: string) => void) {
  const decoder = new TextDecoder();
  let partLine = "";
  return (bytes: Uint8Array, final: boolean) => {
    for (let start = 0; start < bytes.length || (final && start === 0); start += CHUNK_BYTES) {
      const last = final && start + CHUNK_BYTES >= bytes.length;
      const lines = (partLine + decoder.decode(bytes.subarray(start, start + CHUNK_BYTES), { stream: !last })).split("\n");
      partLine = last ? "" : lines.pop()!;
      for (const line of lines) if (line) onLine(line);
    }
  };
}

/** The days (YYYYMMDD) each service in calendar.txt and calendar_dates.txt runs, by service id. */
function readServiceDays(files: Files): Map<string, Set<string>> {
  const days = new Map<string, Set<string>>();
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  for (const c of csv(files, "calendar.txt")) {
    const set = new Set<string>();
    const [y, m, d] = [c.start_date.slice(0, 4), c.start_date.slice(4, 6), c.start_date.slice(6)].map(Number);
    for (let t = Date.UTC(y, m - 1, d); ; t += 86_400_000) {
      const date = new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
      if (date > c.end_date) break;
      if (c[weekdays[new Date(t).getUTCDay()]] === "1") set.add(date);
    }
    days.set(c.service_id, set);
  }
  for (const d of csv(files, "calendar_dates.txt")) {
    const set = days.get(d.service_id) ?? new Set<string>();
    if (d.exception_type === "1") set.add(d.date);
    else set.delete(d.date);
    days.set(d.service_id, set);
  }
  return days;
}

/**
 * Returns a function giving a service id's index in `services`, adding the days it runs there the first time
 * it's asked about, so trips can name their service by a small number.
 */
export function createServiceIndex(files: Files, services: string[][]): (serviceId: string) => number {
  const days = readServiceDays(files);
  const serviceIndex = new Map<string, number>();
  return (serviceId) => {
    if (!serviceIndex.has(serviceId)) serviceIndex.set(serviceId, services.push([...(days.get(serviceId) ?? [])].sort()) - 1);
    return serviceIndex.get(serviceId)!;
  };
}
