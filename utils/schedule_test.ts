import { assertEquals } from "jsr:@std/assert@^1";
import {
  addDays,
  isoWeekday,
  isoWeekNumber,
  layoutLanes,
  occursOn,
  startOfIsoWeek,
} from "./schedule.ts";

Deno.test("isoWeekday counts Monday as 1 and Sunday as 7", () => {
  assertEquals(isoWeekday("2026-12-07"), 1);
  assertEquals(isoWeekday("2026-12-13"), 7);
});

Deno.test("startOfIsoWeek returns the Monday, also from a Sunday", () => {
  assertEquals(startOfIsoWeek("2026-12-09"), "2026-12-07");
  assertEquals(startOfIsoWeek("2026-12-13"), "2026-12-07");
  assertEquals(startOfIsoWeek("2027-01-01"), "2026-12-28");
});

Deno.test("addDays crosses month and year", () => {
  assertEquals(addDays("2026-12-31", 1), "2027-01-01");
  assertEquals(addDays("2026-03-01", -1), "2026-02-28");
});

Deno.test("isoWeekNumber handles the year boundary", () => {
  assertEquals(isoWeekNumber("2026-12-09"), 50);
  assertEquals(isoWeekNumber("2026-12-28"), 53);
  assertEquals(isoWeekNumber("2027-01-03"), 53);
  assertEquals(isoWeekNumber("2027-01-04"), 1);
});

Deno.test("occursOn respects weekday, season and status", () => {
  const booking = {
    weekday: 3,
    start: "17:00",
    end: "18:00",
    active: true,
    startDate: "2026-08-01",
    endDate: "2026-12-16",
  };
  assertEquals(occursOn(booking, "2026-12-09"), true);
  assertEquals(occursOn(booking, "2026-12-16"), true);
  assertEquals(occursOn(booking, "2026-12-23"), false);
  assertEquals(occursOn(booking, "2026-07-29"), false);
  assertEquals(occursOn(booking, "2026-12-10"), false);
  assertEquals(occursOn({ ...booking, active: false }, "2026-12-09"), false);
  assertEquals(
    occursOn({ weekday: 3, start: "", end: "", active: true }, "2030-01-02"),
    true,
  );
});

Deno.test("layoutLanes puts overlapping bookings side by side", () => {
  const a = { start: "17:00", end: "18:30" };
  const b = { start: "18:00", end: "19:00" };
  const c = { start: "18:30", end: "19:30" };
  const { laid, lanes } = layoutLanes([c, b, a]);
  assertEquals(lanes, 2);
  assertEquals(laid.map((l) => l.item), [a, b, c]);
  assertEquals(laid.map((l) => l.lane), [0, 1, 0]);
  // a and c only touch.
  assertEquals(laid[0].overlaps, [b]);
  assertEquals(laid[2].overlaps, [b]);
});

Deno.test("layoutLanes handles nested bookings", () => {
  const outer = { start: "16:00", end: "20:00" };
  const inner = { start: "17:00", end: "18:00" };
  const { laid, lanes } = layoutLanes([inner, outer]);
  assertEquals(lanes, 2);
  assertEquals(laid[0].item, outer);
  assertEquals(laid[1].lane, 1);
  assertEquals(laid[1].overlaps, [outer]);
});

Deno.test("layoutLanes with nothing gives one lane", () => {
  assertEquals(layoutLanes([]).lanes, 1);
});
