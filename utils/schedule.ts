/**
 * Date and time helpers for the location schedule. Dates are "YYYY-MM-DD"
 * strings handled in UTC, so results don't depend on the server's time zone.
 */

const DAY_MS = 86_400_000;

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

/** Today in Danish time, as "YYYY-MM-DD". */
export function todayIso(): string {
  // sv-SE formats dates as YYYY-MM-DD.
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Copenhagen",
  });
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(parse(value).getTime());
}

export function addDays(iso: string, days: number): string {
  return format(new Date(parse(iso).getTime() + days * DAY_MS));
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(iso: string): number {
  return parse(iso).getUTCDay() || 7;
}

/** The Monday of the date's ISO week. */
export function startOfIsoWeek(iso: string): string {
  return addDays(iso, 1 - isoWeekday(iso));
}

/** ISO 8601 week number. */
export function isoWeekNumber(iso: string): number {
  // The week belongs to the year that holds its Thursday.
  const thursday = parse(addDays(iso, 4 - isoWeekday(iso)));
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1;
}

/** Minutes since midnight for "HH:MM". */
export function minutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** What the schedule needs to know about a booking to place it in time. */
export interface Occurrence {
  weekday: number;
  start: string;
  end: string;
  active: boolean;
  /** YYYY-MM-DD, inclusive. */
  startDate?: string;
  /** YYYY-MM-DD, inclusive. */
  endDate?: string;
}

/** Whether a weekly booking takes place on the given date. */
export function occursOn(booking: Occurrence, iso: string): boolean {
  if (!booking.active) return false;
  if (booking.startDate && iso < booking.startDate) return false;
  if (booking.endDate && iso > booking.endDate) return false;
  return booking.weekday === isoWeekday(iso);
}

export interface Laid<T> {
  item: T;
  /** 0-based column among simultaneous bookings. */
  lane: number;
  /** Other items that overlap this one in time. */
  overlaps: T[];
}

/**
 * Sorts bookings by start time and gives each the first free lane, so
 * simultaneous bookings sit side by side. Touching bookings (one ends as the
 * next starts) don't overlap.
 */
export function layoutLanes<T extends { start: string; end: string }>(
  items: T[],
): { laid: Laid<T>[]; lanes: number } {
  const sorted = [...items].sort((a, b) =>
    minutes(a.start) - minutes(b.start) || minutes(a.end) - minutes(b.end)
  );
  const laneEnds: number[] = [];
  const laid = sorted.map((item) => {
    const start = minutes(item.start);
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = minutes(item.end);
    const overlaps = sorted.filter((other) =>
      other !== item &&
      minutes(other.start) < minutes(item.end) &&
      minutes(item.start) < minutes(other.end)
    );
    return { item, lane, overlaps };
  });
  return { laid, lanes: Math.max(laneEnds.length, 1) };
}
