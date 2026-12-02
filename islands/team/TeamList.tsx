import { useMemo, useState } from "preact/hooks";
import { ChevronRightIcon, UsersIcon } from "@/components/icons/index.ts";
import { SearchBar } from "@/components/searchbar/SearchBar.tsx";
import { kr } from "@/utils/teamEconomics.ts";

/** Where a team is in its season, derived from status and dates. */
export type TeamPhase = "active" | "upcoming" | "ended" | "inactive";

export const TEAM_PHASE_LABELS: Record<TeamPhase, string> = {
  active: "Aktiv",
  upcoming: "Kommende",
  ended: "Afsluttet",
  inactive: "Inaktiv",
};

/** One row in the list. Plain data so it survives island serialization. */
export interface TeamListRow {
  slug: string;
  name: string;
  /** Empty for teams created before sport existed. */
  sport: string;
  /** Index into the sport palette, or -1 for no sport. */
  sportHue: number;
  instructors: { name: string; role: string }[];
  members?: number;
  max?: number;
  /** DKK per member for the season. */
  price?: number;
  /** Already formatted, e.g. "18. aug. 2025". */
  start?: string;
  end?: string;
  phase: TeamPhase;
}

export interface TeamListProps {
  teams: TeamListRow[];
  sports: string[];
  /** Initial filters, from the URL. */
  query?: string;
  phase?: string;
  sport?: string;
}

function Capacity({ members, max }: { members?: number; max?: number }) {
  if (members === undefined && !max) return <span class="tl-muted">–</span>;
  const ratio = max ? (members ?? 0) / max : 0;
  const tone = ratio >= 1 ? "danger" : ratio >= 0.85 ? "warning" : "";
  return (
    <div class="tl-capacity">
      <span class="tl-capacity-count">
        <UsersIcon />
        {max ? `${members ?? 0}/${max}` : members}
      </span>
      {max
        ? (
          <div class={`tl-meter${tone ? ` tl-meter-${tone}` : ""}`}>
            <span style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
          </div>
        )
        : null}
    </div>
  );
}

function Row({ team }: { team: TeamListRow }) {
  return (
    <li>
      <a href={`/teams/${team.slug}`} class="tl-row">
        <div class="tl-cell tl-team">
          <span class="tl-avatar" aria-hidden="true">
            {team.name.charAt(0).toUpperCase()}
          </span>
          <div>
            <strong class="tl-name">{team.name}</strong>
            {team.sport && (
              <span class="tl-sport" data-hue={team.sportHue}>
                {team.sport}
              </span>
            )}
          </div>
        </div>

        <div class="tl-cell tl-instructors" data-label="Instruktør">
          {team.instructors.length === 0
            ? <span class="tl-muted">Ingen instruktør</span>
            : (
              <ul>
                {team.instructors.map((i, index) => (
                  <li key={index}>
                    <span>{i.name}</span>
                    <small>{i.role}</small>
                  </li>
                ))}
              </ul>
            )}
        </div>

        <div class="tl-cell" data-label="Medlemmer">
          <Capacity members={team.members} max={team.max} />
        </div>

        <div class="tl-cell" data-label="Kontingent">
          {team.price === undefined
            ? <span class="tl-muted">–</span>
            : (
              <span class="tl-price">
                <strong>{kr.format(team.price)} kr.</strong>
                <small>/sæson</small>
              </span>
            )}
        </div>

        <div class="tl-cell tl-period" data-label="Periode">
          {team.start || team.end
            ? (
              <>
                <span>{team.start ?? "–"}</span>
                <span>→ {team.end ?? "–"}</span>
              </>
            )
            : <span class="tl-muted">–</span>}
        </div>

        <div class="tl-cell" data-label="Status">
          <span class={`tl-status tl-status-${team.phase}`}>
            {TEAM_PHASE_LABELS[team.phase]}
          </span>
        </div>

        <span class="tl-go" aria-hidden="true">
          <ChevronRightIcon />
        </span>
      </a>
    </li>
  );
}

export function TeamList(props: TeamListProps) {
  const [query, setQuery] = useState(props.query ?? "");
  const [phase, setPhase] = useState(props.phase ?? "");
  const [sport, setSport] = useState(props.sport ?? "");

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("da-DK");
    return props.teams.filter((team) => {
      if (phase && team.phase !== phase) return false;
      if (sport && team.sport !== sport) return false;
      if (!needle) return true;
      return [team.name, team.sport, ...team.instructors.map((i) => i.name)]
        .some((text) => text.toLocaleLowerCase("da-DK").includes(needle));
    });
  }, [props.teams, query, phase, sport]);

  const filtered = Boolean(query.trim() || phase || sport);

  return (
    <div class="tl">
      <SearchBar
        query={query}
        onQuery={setQuery}
        placeholder="Søg på holdnavn, sport eller instruktør…"
        filters={[
          {
            name: "status",
            label: "Status",
            allLabel: "Alle statusser",
            icon: true,
            options: Object.entries(TEAM_PHASE_LABELS).map((
              [value, label],
            ) => ({ value, label })),
            value: phase,
            onChange: setPhase,
          },
          {
            name: "sport",
            label: "Sport",
            allLabel: "Alle sportsgrene",
            options: props.sports.map((s) => ({ value: s, label: s })),
            value: sport,
            onChange: setSport,
          },
        ]}
      />

      <section class="tl-table" aria-label="Hold">
        <div class="tl-head" aria-hidden="true">
          <span>Hold</span>
          <span>Instruktør</span>
          <span>Medlemmer</span>
          <span>Kontingent</span>
          <span>Periode</span>
          <span>Status</span>
        </div>

        {visible.length === 0
          ? (
            <div class="tl-empty">
              {filtered
                ? (
                  <>
                    <p>Ingen hold matcher din søgning.</p>
                    <button
                      type="button"
                      class="button button-tertery"
                      onClick={() => {
                        setQuery("");
                        setPhase("");
                        setSport("");
                      }}
                    >
                      Nulstil filtre
                    </button>
                  </>
                )
                : <p>Der er ingen hold endnu.</p>}
            </div>
          )
          : (
            <ul class="tl-rows">
              {visible.map((team) => <Row key={team.slug} team={team} />)}
            </ul>
          )}
      </section>
    </div>
  );
}
