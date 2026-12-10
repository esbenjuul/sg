import { HttpError, page } from "fresh";
import {
  type ConventusUser,
  getUsers,
  importUsers,
} from "@/models/user/index.ts";
import { getTeams, summariseUserTeams } from "@/models/team/index.ts";
import { getSettings } from "@/models/settings/index.ts";
import { define } from "@/utils/state.ts";
import neatCsv from "neat-csv";
import camelcase from "camelcase";
import { UserList } from "../../islands/user/UserList.tsx";
import { UserMenu } from "../../islands/user/UserMenu.tsx";

/** Users plus each one's teams and income, and the tax limit to warn at. */
async function loadUsers() {
  const [users, teams, settings] = await Promise.all([
    getUsers(),
    getTeams(),
    getSettings(),
  ]);
  return {
    users,
    teamUsage: summariseUserTeams(teams, settings.instructorRoles),
    taxLimit: settings.taxLimit,
  };
}

export const handler = define.handlers({
  async GET() {
    try {
      return page({ ...await loadUsers(), importResult: null });
    } catch (err) {
      console.error(err);
      throw new HttpError(500);
    }
  },
  async POST(ctx) {
    // Importing creates users, so it's admin-only like POST /api/users.
    if (ctx.state.user?.role !== "admin") {
      throw new HttpError(403, "Only admins can import users");
    }
    const form = await ctx.req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new HttpError(400, "Please choose a CSV file to import");
    }

    const contents = await file.text();
    const parsed = await neatCsv(contents, {
      separator: ";",
      mapHeaders: ({ header, index }) => camelcase(header),
    });

    const importResult = await importUsers(parsed as ConventusUser[]);
    console.log(importResult);

    //return { data: { message: `${name} uploaded!` } };
    try {
      return page({ ...await loadUsers(), importResult });
    } catch (err) {
      console.error(err);
      throw new HttpError(500);
    }
  },
});

export default define.page<typeof handler>(function UsersPage(
  { data, state, url },
) {
  return (
    <div class="container">
      <header class="page-header">
        <h1>Brugere</h1>
        <span class="page-header-subtitle">
          Der er i øjeblikket {data.users?.length ?? 0} brugere
        </span>
        <div class="page-header-action">
          {state.user?.role === "admin" && <UserMenu />}
        </div>
      </header>
      <div class="">
        {data.importResult &&
          (
            <div>
              duplicates: {data.importResult.numberOfDublicates} <br />
              imports: {data.importResult.numberOfImports}
            </div>
          )}

        <section class="user-list">
          <UserList
            users={data.users}
            teamUsage={data.teamUsage}
            taxLimit={data.taxLimit}
            query={url.searchParams.get("q") ?? ""}
            role={url.searchParams.get("role") ?? ""}
            sort={url.searchParams.get("sort") ?? ""}
          />
        </section>
      </div>
    </div>
  );
});
