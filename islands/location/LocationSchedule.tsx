import { useEffect, useMemo, useState } from "preact/hooks";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LocationIcon,
  UsersIcon,
} from "@/components/icons/index.ts";
import { SearchBar } from "@/components/searchbar/SearchBar.tsx";
import {
  addDays,
  isoWeekNumber,
  layoutLanes,
  minutes,
  occursOn,
  startOfIsoWeek,
} from "@/utils/schedule.ts";

export type ScheduleView = "day" | "week";

/** A location row. Plain data so it survives island serialization. */
export interface ScheduleLocation {
  id: string;
  name: string;
  place?: string;
  typeLabel: string;
  capacity?: number;
  /** Free-text location from an old session, not one from the settings. */
  legacy?: boolean;
}

/** One weekly session of a team at a location. */
export interface BookingRow {
  teamSlug: string;
  teamName: string;
  sport: string;
  /** Index into the sport palette, or -1 for no sport. */
  sportHue: number;
  locationId: string;
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** HH:MM */
  start: string;
  end: string;
  notes?: string;
  members?: number;
  max?: number;
  /** YYYY-MM-DD */
  startDate?: string;
  endDate?: string;
  active: boolean;
}

export interface LocationScheduleProps {
  locations: ScheduleLocation[];
  bookings: BookingRow[];
  teams: { value: string; label: string }[];
  /** YYYY-MM-DD, from the server so the first render matches. */
  today: string;
  /** Initial state, from the URL. */
  view: ScheduleView;
  date: string;
  location?: string;
  team?: string;
  query?: string;
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  utc(iso).toLocaleDateString("da-DK", { ...options, timeZone: "UTC" });

/** "Uge 50 · 7.–13. dec. 2026" or "Onsdag 9. december 2026". */
function periodLabel(view: ScheduleView, date: string): string {
  if (view === "day") {
    const text = fmt(date, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const monday = startOfIsoWeek(date);
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const from = sameMonth
    ? fmt(monday, { day: "numeric" }) // "7."
    : fmt(monday, { day: "numeric", month: "short" });
  const to = fmt(sunday, { day: "numeric", month: "short", year: "numeric" });
  return `Uge ${isoWeekNumber(date)} · ${from}–${to}`;
}

/** "Delt med Spring 1 og Rytme · 34/60 personer" */
function sharedTitle(
  booking: BookingRow,
  others: BookingRow[],
  capacity?: number,
): string {
  const names = others.map((o) => o.teamName);
  const list = names.length > 1
    ? `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`
    : names[0];
  const all = [booking, ...others];
  const known = all.every((b) => b.members !== undefined);
  const people = all.reduce((sum, b) => sum + (b.members ?? 0), 0);
  const count = known
    ? ` · ${people}${capacity ? `/${capacity}` : ""} personer`
    : "";
  return `Delt med ${list}${count}`;
}

function LocationHeader({ location }: { location: ScheduleLocation }) {
  return (
    <div class="ls-location">
      <span class="ls-location-icon" aria-hidden="true">
        <LocationIcon />
      </span>
      <div>
        <strong>{location.name}</strong>
        <span class="ls-muted">
          {location.typeLabel}
          {location.capacity
            ? (
              <span class="ls-capacity">
                <UsersIcon />
                {location.capacity}
              </span>
            )
            : null}
        </span>
      </div>
    </div>
  );
}

function SharedMark({ title }: { title: string }) {
  return <span class="ls-shared" title={title}>Delt</span>;
}

/** Applies the team and search filters to a single booking. */
type Matcher = (booking: BookingRow) => boolean;

function WeekView(
  { locations, bookings, days, today, matches, focused, onPickDay }: {
    locations: ScheduleLocation[];
    bookings: BookingRow[];
    days: string[];
    today: string;
    matches: Matcher;
    focused: boolean;
    onPickDay: (date: string) => void;
  },
) {
  return (
    <div class="ls-week" role="table" aria-label="Ugeoversigt">
      <div class="ls-head ls-week-row" role="row">
        <span role="columnheader">Lokation</span>
        {days.map((day) => (
          <button
            type="button"
            role="columnheader"
            key={day}
            class={`ls-day${day === today ? " ls-today" : ""}`}
            title="Vis dagen"
            onClick={() => onPickDay(day)}
          >
            <span>{fmt(day, { weekday: "short" }).replace(".", "")}</span>
            <strong>{fmt(day, { day: "numeric" }).replace(".", "")}</strong>
          </button>
        ))}
      </div>

      {locations.map((location) => (
        <div class="ls-week-row" role="row" key={location.id}>
          <div role="rowheader">
            <LocationHeader location={location} />
          </div>
          {days.map((day) => {
            const here = bookings.filter((b) =>
              b.locationId === location.id && occursOn(b, day)
            );
            const { laid } = layoutLanes(here);
            const label = fmt(day, { weekday: "long", day: "numeric" });
            return (
              <div
                role="cell"
                key={day}
                class={[
                  "ls-cell",
                  day === today && "ls-today",
                  laid.length === 0 && "ls-cell-empty",
                ].filter(Boolean).join(" ")}
                data-label={label}
              >
                {laid.map(({ item, overlaps }, index) => (
                  <a
                    key={index}
                    href={`/teams/${item.teamSlug}`}
                    class={`ls-chip${
                      focused && !matches(item) ? " ls-dim" : ""
                    }`}
                    data-hue={item.sportHue}
                    title={item.notes}
                  >
                    <span class="ls-chip-time">
                      {item.start}–{item.end}
                    </span>
                    <span class="ls-chip-name">{item.teamName}</span>
                    {overlaps.length > 0 && (
                      <SharedMark
                        title={sharedTitle(item, overlaps, location.capacity)}
                      />
                    )}
                  </a>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function DayView(
  { locations, bookings, date, today, matches, focused }: {
    locations: ScheduleLocation[];
    bookings: BookingRow[];
    date: string;
    today: string;
    matches: Matcher;
    focused: boolean;
  },
) {
  // Current time is only known in the browser; set after hydration.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (date !== today) return setNow(null);
    const tick = () => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    };
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [date, today]);

  const todays = bookings.filter((b) => occursOn(b, date));
  // Whole hours around the day's bookings, 15–21 when there are none.
  const from = todays.length
    ? Math.floor(Math.min(...todays.map((b) => minutes(b.start))) / 60)
    : 15;
  const to = todays.length
    ? Math.ceil(Math.max(...todays.map((b) => minutes(b.end))) / 60)
    : 21;
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const span = (to - from) * 60;
  const pos = (min: number) => `${((min - from * 60) / span) * 100}%`;

  return (
    <div class="ls-scroll">
      <div
        class="ls-day-view"
        role="table"
        aria-label="Dagsoversigt"
        style={{ "--ls-hours": hours.length }}
      >
        <div class="ls-head ls-day-row" role="row">
          <span role="columnheader">Lokation</span>
          <div class="ls-axis" role="columnheader">
            {hours.map((h) => (
              <span key={h} style={{ left: pos(h * 60) }}>
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>
        </div>

        {locations.map((location) => {
          const here = todays.filter((b) => b.locationId === location.id);
          const { laid, lanes } = layoutLanes(here);
          return (
            <div class="ls-day-row" role="row" key={location.id}>
              <div role="rowheader">
                <LocationHeader location={location} />
              </div>
              <div
                class="ls-track"
                role="cell"
                style={{ "--ls-lanes": lanes }}
              >
                {hours.map((h) => (
                  <span
                    key={h}
                    class="ls-gridline"
                    style={{ left: pos(h * 60) }}
                  />
                ))}
                {now !== null && now >= from * 60 && now <= to * 60 && (
                  <span
                    class="ls-now"
                    style={{ left: pos(now) }}
                    aria-hidden="true"
                  />
                )}
                {laid.length === 0 && (
                  <span class="ls-muted ls-free">Ledig hele dagen</span>
                )}
                {laid.map(({ item, lane, overlaps }, index) => (
                  <a
                    key={index}
                    href={`/teams/${item.teamSlug}`}
                    class={`ls-block${
                      focused && !matches(item) ? " ls-dim" : ""
                    }`}
                    data-hue={item.sportHue}
                    title={[
                      `${item.teamName} · ${item.start}–${item.end}`,
                      item.notes,
                    ].filter(Boolean).join("\n")}
                    style={{
                      left: pos(minutes(item.start)),
                      width: `calc(${
                        ((minutes(item.end) - minutes(item.start)) / span) *
                        100
                      }% - 2px)`,
                      "--ls-lane-index": lane,
                    }}
                  >
                    <span class="ls-chip-name">{item.teamName}</span>
                    <span class="ls-chip-time">
                      {item.start}–{item.end}
                    </span>
                    {overlaps.length > 0 && (
                      <SharedMark
                        title={sharedTitle(item, overlaps, location.capacity)}
                      />
                    )}
                  </a>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LocationSchedule(props: LocationScheduleProps) {
  const [view, setView] = useState<ScheduleView>(props.view);
  const [date, setDate] = useState(props.date);
  const [locationId, setLocationId] = useState(props.location ?? "");
  const [team, setTeam] = useState(props.team ?? "");
  const [query, setQuery] = useState(props.query ?? "");

  // Keep the view and date in the URL, like SearchBar does for the filters.
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("view", view);
    if (date === props.today) url.searchParams.delete("date");
    else url.searchParams.set("date", date);
    history.replaceState(null, "", url);
  }, [view, date]);

  const days = useMemo(() => {
    if (view === "day") return [date];
    const monday = startOfIsoWeek(date);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [view, date]);

  const needle = query.trim().toLocaleLowerCase("da-DK");
  const focused = Boolean(team || needle);
  const matches: Matcher = (b) =>
    (!team || b.teamSlug === team) &&
    (!needle || b.teamName.toLocaleLowerCase("da-DK").includes(needle));

  // Bookings that take place in the shown period.
  const inPeriod = useMemo(
    () =>
      props.bookings.filter((b) =>
        (!locationId || b.locationId === locationId) &&
        days.some((d) => occursOn(b, d))
      ),
    [props.bookings, locationId, days],
  );

  // With a team or search, only the locations it uses; others there stay
  // visible but dimmed, so sharing is easy to see.
  const rows = props.locations.filter((l) => {
    if (locationId && l.id !== locationId) return false;
    const here = inPeriod.filter((b) => b.locationId === l.id);
    if (focused) return here.some(matches);
    return !l.legacy || here.length > 0;
  });

  const shown = inPeriod.filter((b) => rows.some((l) => l.id === b.locationId));
  const sharedCount = days.reduce(
    (sum, day) =>
      sum + rows.reduce((inner, l) => {
        const { laid } = layoutLanes(
          shown.filter((b) => b.locationId === l.id && occursOn(b, day)),
        );
        return inner + laid.filter((x) => x.overlaps.length > 0).length;
      }, 0),
    0,
  );
  const sessionCount = days.reduce(
    (sum, day) => sum + shown.filter((b) => occursOn(b, day)).length,
    0,
  );

  const step = view === "day" ? 1 : 7;
  const filtered = Boolean(locationId || focused);
  const reset = () => {
    setLocationId("");
    setTeam("");
    setQuery("");
  };

  return (
    <div class="ls">
      <SearchBar
        query={query}
        onQuery={setQuery}
        placeholder="Søg på holdnavn…"
        filters={[
          {
            name: "location",
            label: "Lokation",
            allLabel: "Alle lokationer",
            icon: true,
            options: props.locations
              .filter((l) => !l.legacy)
              .map((l) => ({ value: l.id, label: l.name })),
            value: locationId,
            onChange: setLocationId,
          },
          {
            name: "team",
            label: "Hold",
            allLabel: "Alle hold",
            options: props.teams,
            value: team,
            onChange: setTeam,
          },
        ]}
      >
        <div class="ls-toggle" role="group" aria-label="Visning">
          {(["day", "week"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v === "day" ? "Dag" : "Uge"}
            </button>
          ))}
        </div>
      </SearchBar>

      <section class="ls-panel" aria-label="Bookinger">
        <header class="ls-toolbar">
          <div class="ls-nav">
            <button
              type="button"
              class="ls-nav-step"
              aria-label={view === "day" ? "Forrige dag" : "Forrige uge"}
              onClick={() => setDate(addDays(date, -step))}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              class="ls-nav-today"
              disabled={days.includes(props.today)}
              onClick={() => setDate(props.today)}
            >
              I dag
            </button>
            <button
              type="button"
              class="ls-nav-step"
              aria-label={view === "day" ? "Næste dag" : "Næste uge"}
              onClick={() => setDate(addDays(date, step))}
            >
              <ChevronRightIcon />
            </button>
            <h2>{periodLabel(view, date)}</h2>
          </div>
          <span class="ls-muted">
            {sessionCount} {sessionCount === 1 ? "træning" : "træninger"}
            {sharedCount > 0 && ` · ${sharedCount} i delte tidsrum`}
          </span>
        </header>

        {rows.length === 0
          ? (
            <div class="ls-empty">
              {filtered
                ? (
                  <>
                    <p>Ingen bookinger matcher dine filtre i perioden.</p>
                    <button
                      type="button"
                      class="button button-tertery"
                      onClick={reset}
                    >
                      Nulstil filtre
                    </button>
                  </>
                )
                : (
                  <p>
                    Der er ingen lokationer endnu. De oprettes under
                    Indstillinger.
                  </p>
                )}
            </div>
          )
          : view === "week"
          ? (
            <WeekView
              locations={rows}
              bookings={shown}
              days={days}
              today={props.today}
              matches={matches}
              focused={focused}
              onPickDay={(d) => {
                setDate(d);
                setView("day");
              }}
            />
          )
          : (
            <DayView
              locations={rows}
              bookings={shown}
              date={date}
              today={props.today}
              matches={matches}
              focused={focused}
            />
          )}
      </section>
    </div>
  );
}
