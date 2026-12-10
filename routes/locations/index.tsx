import { HttpError, page } from "fresh";
import { LOCATION_TYPE_LABELS } from "@/api/contracts/settings.ts";
import { SPORTS } from "@/api/contracts/team.ts";
import { getSettings } from "@/models/settings/index.ts";
import { getTeams } from "@/models/team/index.ts";
import {
  type BookingRow,
  LocationSchedule,
  type ScheduleLocation,
} from "@/islands/location/LocationSchedule.tsx";
import { isIsoDate, todayIso } from "@/utils/schedule.ts";
import { define } from "@/utils/state.ts";

export const handler = define.handlers({
  async GET(ctx) {
    try {
      const [teams, settings] = await Promise.all([getTeams(), getSettings()]);
      const sportList: string[] = [...SPORTS];

      const locations: ScheduleLocation[] = settings.locations.map((l) => ({
        id: l.id,
        name: l.name,
        place: l.place,
        typeLabel: LOCATION_TYPE_LABELS[l.type],
        capacity: l.capacity,
      }));
      const known = new Set(locations.map((l) => l.id));

      const bookings: BookingRow[] = [];
      for (const team of teams) {
        for (const session of team.sessions) {
          if (!session.startTime || !session.endTime) continue;
          let locationId = session.locationId;
          // Sessions from before locations existed, or whose location was removed.
          if (!locationId || !known.has(locationId)) {
            const label = session.location?.trim() || locationId ||
              "Ukendt lokation";
            locationId = `legacy:${label}`;
            if (!known.has(locationId)) {
              known.add(locationId);
              locations.push({
                id: locationId,
                name: label,
                typeLabel: "Ukendt lokation",
                legacy: true,
              });
            }
          }
          bookings.push({
            teamSlug: team.slug,
            teamName: team.name,
            sport: team.sport,
            sportHue: sportList.indexOf(team.sport),
            locationId,
            weekday: session.weekday,
            start: session.startTime,
            end: session.endTime,
            notes: session.notes,
            members: team.memberCount,
            max: team.maxParticipants,
            startDate: team.startDate,
            endDate: team.endDate,
            active: team.status === "active",
          });
        }
      }

      const teamOptions = teams
        .filter((t) => t.sessions.length > 0)
        .map((t) => ({ value: t.slug, label: t.name }))
        .sort((a, b) => a.label.localeCompare(b.label, "da-DK"));

      const params = ctx.url.searchParams;
      const date = params.get("date") ?? "";
      return page({
        locations,
        bookings,
        teams: teamOptions,
        today: todayIso(),
        view: params.get("view") === "day" ? "day" as const : "week" as const,
        date: isIsoDate(date) ? date : todayIso(),
        location: params.get("location") ?? "",
        team: params.get("team") ?? "",
        query: params.get("q") ?? "",
      });
    } catch (err) {
      console.error(err);
      throw new HttpError(500);
    }
  },
});

export default define.page<typeof handler>(function LocationsPage({ data }) {
  const count = data.locations.filter((l) => !l.legacy).length;
  const weekly = data.bookings.filter((b) => b.active).length;
  const summary = [
    `${count} ${count === 1 ? "lokation" : "lokationer"}`,
    `${weekly} ugentlige ${weekly === 1 ? "booking" : "bookinger"}`,
  ].join(" · ");

  return (
    <div class="container">
      <header class="page-header">
        <h1>Lokationer</h1>
        <span class="page-header-subtitle">{summary}</span>
      </header>

      <LocationSchedule
        locations={data.locations}
        bookings={data.bookings}
        teams={data.teams}
        today={data.today}
        view={data.view}
        date={data.date}
        location={data.location}
        team={data.team}
        query={data.query}
      />
    </div>
  );
});
