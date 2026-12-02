import { HttpError, page } from "fresh";
import { SPORTS } from "@/api/contracts/team.ts";
import { PlusIcon } from "@/components/icons/index.ts";
import { getSettings } from "@/models/settings/index.ts";
import { getTeams, type TeamDetails } from "@/models/team/index.ts";
import { getUsers } from "@/models/user/index.ts";
import {
  TeamList,
  type TeamListRow,
  type TeamPhase,
} from "@/islands/team/TeamList.tsx";
import { define } from "@/utils/state.ts";

/** "18. aug. 2025" */
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("da-DK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** Active teams are upcoming before their start date and ended after their end date. */
function phaseOf(team: TeamDetails, today: string): TeamPhase {
  if (team.status !== "active") return "inactive";
  if (team.startDate && today < team.startDate) return "upcoming";
  if (team.endDate && today > team.endDate) return "ended";
  return "active";
}

/** Active first, then upcoming, ended and inactive; by name within each. */
const PHASE_ORDER: TeamPhase[] = ["active", "upcoming", "ended", "inactive"];

export const handler = define.handlers({
  async GET(ctx) {
    try {
      const [teams, users, settings] = await Promise.all([
        getTeams(),
        getUsers(),
        getSettings(),
      ]);
      const nameById = new Map(users.map((user) => [user._id, user.name]));
      const roleLabel = new Map(
        settings.instructorRoles.map((r) => [r.id, r.label]),
      );
      const today = new Date().toISOString().slice(0, 10);
      const sportList: string[] = [...SPORTS];

      const rows: TeamListRow[] = teams
        .map((team) => ({
          slug: team.slug,
          name: team.name,
          sport: team.sport,
          sportHue: sportList.indexOf(team.sport),
          instructors: team.instructors.map((i) => ({
            name: nameById.get(i.userId) ?? "Ukendt bruger",
            role: roleLabel.get(i.role) ?? i.role,
          })),
          members: team.memberCount,
          max: team.maxParticipants,
          price: team.price,
          start: team.startDate ? shortDate(team.startDate) : undefined,
          end: team.endDate ? shortDate(team.endDate) : undefined,
          phase: phaseOf(team, today),
        }))
        .sort((a, b) =>
          PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase) ||
          a.name.localeCompare(b.name, "da-DK")
        );

      const counts = Object.fromEntries(
        PHASE_ORDER.map((p) => [p, rows.filter((r) => r.phase === p).length]),
      ) as Record<TeamPhase, number>;

      // Sports in SPORTS order, plus any legacy sport a team still has.
      const used = new Set(rows.map((r) => r.sport).filter(Boolean));
      const sports = [
        ...sportList.filter((s) => used.has(s)),
        ...[...used].filter((s) => !sportList.includes(s)).sort(),
      ];

      const params = ctx.url.searchParams;
      return page({
        rows,
        counts,
        sports,
        query: params.get("q") ?? "",
        phase: params.get("status") ?? "",
        sport: params.get("sport") ?? "",
      });
    } catch (err) {
      console.error(err);
      throw new HttpError(500);
    }
  },
});

export default define.page<typeof handler>(function TeamsPage({ data, state }) {
  const { counts } = data;
  const summary = [
    `${counts.active} ${counts.active === 1 ? "aktivt" : "aktive"}`,
    `${counts.upcoming} kommende`,
    `${counts.ended} ${counts.ended === 1 ? "afsluttet" : "afsluttede"}`,
    counts.inactive
      ? `${counts.inactive} ${counts.inactive === 1 ? "inaktivt" : "inaktive"}`
      : "",
  ].filter(Boolean).join(" · ");

  return (
    <div class="container">
      <header class="page-header">
        <h1>Hold</h1>
        <span class="page-header-subtitle">{summary}</span>
        <div class="page-header-action">
          {state.user?.role === "admin" && (
            <a href="/teams/new" class="button button-primary">
              <div>
                <PlusIcon />
                <span>Nyt hold</span>
              </div>
            </a>
          )}
        </div>
      </header>

      <TeamList
        teams={data.rows}
        sports={data.sports}
        query={data.query}
        phase={data.phase}
        sport={data.sport}
      />
    </div>
  );
});
