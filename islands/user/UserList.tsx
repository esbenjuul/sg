import { useEffect, useMemo, useState } from "preact/hooks";
import { fetchApi } from "@/api/client.ts";
import type { InputOf } from "@/api/contract.ts";
import { updateUser } from "@/api/contracts/user.ts";
import { SearchBar } from "@/components/searchbar/SearchBar.tsx";
import { UserCard } from "@/components/usercard/UserCard.tsx";
import type { UserDetails, UserRole } from "@/models/user/types.ts";
import type { UserTeamSummary } from "@/models/team/types.ts";
import { UserDialog } from "./UserDialog.tsx";
import { createdUser } from "@/utils/userEvents.ts";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrator",
  teamlead: "Holdleder",
  trainer: "Træner",
  member: "Medlem",
  reader: "Læser",
};

/** Sort orders. "" keeps the order the server sent. */
const SORTS = {
  name: "Navn (A–Å)",
  "income-desc": "Højeste løn",
  "income-asc": "Laveste løn",
  "active-desc": "Flest aktive hold",
  "active-asc": "Færrest aktive hold",
} as const;
type Sort = keyof typeof SORTS;

const SORT_OPTIONS = (Object.keys(SORTS) as Sort[])
  .map((value) => ({ value, label: SORTS[value] }));

const byName = (a: UserDetails, b: UserDetails) =>
  a.name.localeCompare(b.name, "da-DK");

export function UserList(
  {
    users,
    teamUsage = {},
    taxLimit,
    query: initialQuery = "",
    role: initialRole = "",
    sort: initialSort = "",
  }: {
    users: UserDetails[];
    /** User id → teams and income. Users without teams are missing. */
    teamUsage?: Record<string, UserTeamSummary>;
    /** Income above this (DKK) is flagged on the card. */
    taxLimit?: number;
    /** Initial filters, from the URL. */
    query?: string;
    role?: string;
    sort?: string;
  },
) {
  // Local copy so the list can reflect saved changes without a reload.
  const [list, setList] = useState(users);
  const [isDialogOpen, setDialogOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserDetails | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [role, setRole] = useState(initialRole);
  // Ignore unknown values from a hand-edited URL.
  const [sort, setSort] = useState(initialSort in SORTS ? initialSort : "");

  // Roles in ROLE_LABELS order, only those someone has.
  const roleOptions = (Object.keys(ROLE_LABELS) as UserRole[])
    .filter((r) => list.some((u) => u.role === r))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] }));

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("da-DK");
    // Also match the phone number without spaces, e.g. "1234 5678".
    const digits = needle.replace(/\s+/g, "");
    const filtered = list.filter((user) => {
      if (role && user.role !== role) return false;
      if (!needle) return true;
      return user.name.toLocaleLowerCase("da-DK").includes(needle) ||
        user.email.toLocaleLowerCase("da-DK").includes(needle) ||
        (digits !== "" &&
          (user.mobile ?? "").replace(/\s+/g, "").includes(digits));
    });
    if (!sort) return filtered;

    // Users without teams count as 0. Ties are sorted by name.
    const usage = (u: UserDetails) => teamUsage[String(u._id)];
    const key: Record<Exclude<Sort, "name">, (u: UserDetails) => number> = {
      "income-desc": (u) => -(usage(u)?.income ?? 0),
      "income-asc": (u) => usage(u)?.income ?? 0,
      "active-desc": (u) => -(usage(u)?.active ?? 0),
      "active-asc": (u) => usage(u)?.active ?? 0,
    };
    const by = sort === "name" ? undefined : key[sort as Exclude<Sort, "name">];
    // filter() returned a new array, so sorting in place is safe.
    return filtered.sort((a, b) => (by ? by(a) - by(b) : 0) || byName(a, b));
  }, [list, query, role, sort, teamUsage]);

  // Prepend users created from the UserMenu island's dialog.
  useEffect(() =>
    createdUser.subscribe((created) => {
      if (!created) return;
      setList((prev) => [
        {
          ...created,
          _id: created.id,
          createdAt: new Date(created.createdAt),
          updatedAt: new Date(created.updatedAt),
        } as unknown as UserDetails,
        ...prev,
      ]);
    }), []);

  const onEdit = (userId: UserDetails["_id"]) => {
    if (!userId) {
      return;
    }
    const user = list.find((user) => user._id === userId);
    setCurrentUser(user || null);
    setDialogOpen(true);
  };

  const onDelete = (userId: UserDetails["_id"]) => {
    if (!userId) {
      console.error("User ID is undefined or null");
      return;
    }
    console.log("Delete user with ID:", userId);
  };

  const saveUser = async (user: UserDetails | null) => {
    setCurrentUser(null);
    setDialogOpen(false);
    if (!user) return; // dialog was cancelled

    // No cast: TypeScript checks this object against the contract's schema.
    // `_id` arrives as a string after island serialization; String() makes
    // that explicit and satisfies the `id: string` the schema expects.
    const input: InputOf<typeof updateUser> = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      mobile: user.mobile,
    };

    const result = await fetchApi(updateUser, input);
    if (!result.ok) {
      // Same shape for client-side validation, server errors and network errors.
      console.error(result.error.message, result.error.fields);
      return;
    }

    // result.data is typed as OutputOf<typeof updateUser> = { user: UserProfile }
    const saved = result.data.user;
    setList((prev) =>
      prev.map((u) =>
        String(u._id) === saved.id
          ? { ...u, name: saved.name, email: saved.email, mobile: saved.mobile }
          : u
      )
    );
  };

  return (
    <>
      <SearchBar
        query={query}
        onQuery={setQuery}
        placeholder="Søg på navn, e-mail eller telefon…"
        filters={[{
          name: "role",
          label: "Rolle",
          allLabel: "Alle roller",
          icon: true,
          options: roleOptions,
          value: role,
          onChange: setRole,
        }, {
          name: "sort",
          label: "Sortering",
          allLabel: "Standard rækkefølge",
          options: SORT_OPTIONS,
          value: sort,
          onChange: setSort,
        }]}
      />

      {visible.length === 0
        ? (
          <div class="user-list-empty">
            {query.trim() || role
              ? (
                <>
                  <p>Ingen brugere matcher din søgning.</p>
                  <button
                    type="button"
                    class="button button-tertery"
                    onClick={() => {
                      setQuery("");
                      setRole("");
                    }}
                  >
                    Nulstil filtre
                  </button>
                </>
              )
              : <p>Der er ingen brugere endnu.</p>}
          </div>
        )
        : (
          <ul class="card-grid">
            {visible.map((user) => (
              <li key={String(user._id)}>
                <UserCard
                  onEdit={onEdit}
                  onDelete={onDelete}
                  user={user}
                  teams={teamUsage[String(user._id)]}
                  taxLimit={taxLimit}
                />
              </li>
            ))}
          </ul>
        )}
      <UserDialog
        isOpen={isDialogOpen}
        onClose={saveUser}
        user={currentUser}
      />
    </>
  );
}
