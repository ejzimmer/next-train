import type { AlertDto } from "../shared/types";

const WEEK = 7 * 24 * 3600;

type Period = AlertDto["periods"][number];

const startsWithinWeek = (period: Period, now: number) => period.start == null || period.start <= now + WEEK;

/** Each alert's periods starting in the coming week, leaving out alerts with none. */
export function keepComingWeek<T extends { alert: AlertDto }>(alerts: T[], now: number): T[] {
  return alerts.flatMap((entry) => {
    const periods = entry.alert.periods.filter((period) => startsWithinWeek(period, now));
    if (!periods.length && entry.alert.periods.length) return [];
    return [{ ...entry, alert: { ...entry.alert, periods } }];
  });
}

/** Whether any alert has a period starting after the coming week. */
export function hasLaterPeriods(alerts: { alert: AlertDto }[], now: number) {
  return alerts.some(({ alert }) => alert.periods.some((period) => !startsWithinWeek(period, now)));
}
