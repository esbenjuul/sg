import { useEffect, useMemo, useState } from "preact/hooks";
import { fetchApi } from "@/api/client.ts";
import type { InputOf } from "@/api/contract.ts";
import { updateUser } from "@/api/contracts/user.ts";
import { SearchBar } from "@/components/searchbar/SearchBar.tsx";
import { UserCard } from "@/components/usercard/UserCard.tsx";
import type { UserDetails, UserRole } from "@/models/user/types.ts";
import { UserDialog } from "./UserDialog.tsx";
import { ObjectId } from "mongodb";
import { createdUser } from "@/utils/userEvents.ts";

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrator",
  teamlead: "Holdleder",
  trainer: "Træner",
  member: "Medlem",
  reader: "Læser",
};

export function UserList(
  { users, query: initialQuery = "", role: initialRole = "" }: {
    users: UserDetails[];
    /** Initial filters, from the URL. */
    query?: string;
    role?: string;
  },
) {
  // Local copy so the list can reflect saved changes without a reload.
  const [list, setList] = useState(users);
  const [isDialogOpen, setDialogOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserDetails | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [role, setRole] = useState(initialRole);

  // Roles in ROLE_LABELS order, only those someone has.
  const roleOptions = (Object.keys(ROLE_LABELS) as UserRole[])
    .filter((r) => list.some((u) => u.role === r))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] }));

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("da-DK");
    // Also match the phone number without spaces, e.g. "1234 5678".
    const digits = needle.replace(/\s+/g, "");
    return list.filter((user) => {
      if (role && user.role !== role) return false;
      if (!needle) return true;
      return user.name.toLocaleLowerCase("da-DK").includes(needle) ||
        user.email.toLocaleLowerCase("da-DK").includes(needle) ||
        (digits !== "" &&
          (user.mobile ?? "").replace(/\s+/g, "").includes(digits));
    });
  }, [list, query, role]);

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

  const onEdit = (userId: ObjectId) => {
    if (!userId) {
      return;
    }
    const user = list.find((user) => user._id === userId);
    setCurrentUser(user || null);
    setDialogOpen(true);
  };

  const onDelete = (userId: ObjectId) => {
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
                <UserCard onEdit={onEdit} onDelete={onDelete} user={user} />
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
