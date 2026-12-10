import { assertEquals } from "jsr:@std/assert@^1";
import { ObjectId } from "mongodb";
import { summariseUserTeams, toSlug, toTeamDetails } from "./service.ts";
import type { TeamStatus } from "./types.ts";

const userA = new ObjectId("507f1f77bcf86cd799439001");
const userB = new ObjectId("507f1f77bcf86cd799439002");
let teamNo = 0;

/** A team where each row is [user, role, hours per week]. */
function team(
  name: string,
  status: TeamStatus | undefined,
  rows: [ObjectId, string, number][],
  weeks?: number,
) {
  return toTeamDetails({
    _id: new ObjectId(),
    name,
    slug: `team-${teamNo++}`,
    status,
    weeks,
    instructors: rows.map(([userId, role, hoursPerWeek]) => ({
      userId,
      role,
      hoursPerWeek,
    })),
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });
}

const roles = [{ id: "head", rate: 350 }, { id: "helper", rate: 220 }];

Deno.test("summariseUserTeams counts active and total teams per user", () => {
  const usage = summariseUserTeams([
    // Listed twice → one team.
    team("Micropiger", "active", [[userA, "head", 1], [userA, "helper", 1]]),
    // Missing status → active.
    team("Juniorer", undefined, [[userA, "head", 1], [userB, "head", 1]]),
    team("Gamle hold", "inactive", [[userA, "head", 1]]),
    toTeamDetails({
      _id: new ObjectId(),
      name: "Legacy",
      slug: "legacy",
      coachUserId: userB,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    }),
  ], roles);

  const a = usage[userA.toString()];
  assertEquals([a.active, a.total], [2, 3]);
  assertEquals(a.activeNames, ["Micropiger", "Juniorer"]);
  const b = usage[userB.toString()];
  assertEquals([b.active, b.total], [2, 2]);
  assertEquals(b.activeNames, ["Juniorer", "Legacy"]);
});

Deno.test("summariseUserTeams sums season wages from active teams", () => {
  const usage = summariseUserTeams([
    team("U10", "active", [[userA, "head", 2]], 30), // 2 × 350 × 30 = 21 000
    team("Mix", "active", [[userA, "helper", 1]], 10), // 1 × 220 × 10 = 2 200
    team("Gamle hold", "inactive", [[userA, "head", 5]], 30), // not counted
    team("Ny sæson", "active", [[userA, "head", 2]]), // no weeks
    team("Ukendt rolle", "active", [[userB, "deleted", 4]], 30), // rate 0
    // Both rows are paid: (1 × 350 + 1 × 220) × 10 = 5 700.
    team("Dobbelt", "active", [[userB, "head", 1], [userB, "helper", 1]], 10),
  ], roles);

  const a = usage[userA.toString()];
  assertEquals(a.income, 23_200);
  assertEquals(a.missingWeeks, 1);
  const b = usage[userB.toString()];
  assertEquals(b.income, 5_700);
  assertEquals(b.missingWeeks, 0);
});

Deno.test("toSlug transliterates Danish letters", () => {
  assertEquals(toSlug("Svømning Voksne"), "svoemning-voksne");
  assertEquals(toSlug("Æblegrød & Ål"), "aeblegroed-aal");
  assertEquals(toSlug("  Ungdomsgymnastik U10! "), "ungdomsgymnastik-u10");
  assertEquals(toSlug("Café"), "cafe");
});

Deno.test("toTeamDetails maps a legacy coach to a head instructor", () => {
  const coachId = new ObjectId("507f1f77bcf86cd799439030");
  const team = toTeamDetails({
    _id: new ObjectId("507f1f77bcf86cd799439020"),
    name: "Micropiger",
    slug: "micropiger",
    category: "piger",
    coachUserId: coachId,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });

  assertEquals(team.sport, "");
  assertEquals(team.status, "active");
  assertEquals(team.instructors, [
    { userId: coachId.toString(), role: "head", hoursPerWeek: 0 },
  ]);
});
