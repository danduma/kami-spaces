import { test } from "node:test";
import assert from "node:assert/strict";
import { tripDays, moveActivity, resizeTrip } from "../src/domain.mjs";
test("trip dates are inclusive and bounded with leap years handled", () => {
  assert.deepEqual(tripDays("2028-02-28", "2028-03-01"), [
    "2028-02-28",
    "2028-02-29",
    "2028-03-01",
  ]);
  assert.deepEqual(tripDays("2026-12-02", "2026-12-01"), []);
  assert.deepEqual(tripDays("2026-01-01", "2028-01-01"), []);
});
test("reordering moves only within the selected day and keeps other days intact", () => {
  const list = [
    { id: "a", date: "2026-12-01" },
    { id: "b", date: "2026-12-02" },
    { id: "c", date: "2026-12-01" },
  ];
  assert.deepEqual(
    moveActivity(list, "c", -1).map((a) => a.id),
    ["c", "b", "a"],
  );
  assert.strictEqual(moveActivity(list, "a", -1), list);
});
test("date changes report removed records before saving and preserve packing", () => {
  const tr = {
    title: "Trip",
    start: "2026-12-01",
    end: "2026-12-04",
    activities: [{ date: "2026-12-01" }, { date: "2026-12-03" }],
    entries: [{ date: "2026-12-04" }],
    packing: [{ name: "Charger", done: true }],
  };
  const r = resizeTrip(tr, { start: "2026-12-02", end: "2026-12-03" });
  assert.equal(r.lost, 2);
  assert.equal(r.trip.activities.length, 1);
  assert.equal(r.trip.entries.length, 0);
  assert.strictEqual(r.trip.packing, tr.packing);
  assert.equal(tr.activities.length, 2);
});

test("journal search spans entry text and trip context, with combined trip filtering", async () => {
  const { journalEntries } = await import("../src/domain.mjs");
  const trips = [
    {
      id: "lake",
      title: "Lake weekend",
      destination: "瑞士",
      entries: [
        {
          id: "a",
          title: "Quiet morning",
          text: "Coffee by the water",
          date: "2026-12-02",
          created: 1,
        },
      ],
    },
    {
      id: "coast",
      title: "Coast",
      destination: "Beach",
      entries: [
        {
          id: "b",
          title: "Evening",
          text: "Walking home",
          date: "2026-12-03",
          created: 2,
        },
      ],
    },
  ];
  assert.equal(journalEntries(trips, " COFFEE ")[0].entry.id, "a");
  assert.equal(journalEntries(trips, "瑞士")[0].trip.id, "lake");
  assert.equal(journalEntries(trips, "lake")[0].entry.id, "a");
  assert.deepEqual(journalEntries(trips, "coffee", "coast"), []);
  assert.equal(journalEntries(trips, "", "coast")[0].entry.id, "b");
});
test("journal sorting preserves original ownership and never rearranges trip data", async () => {
  const { journalEntries } = await import("../src/domain.mjs");
  const trips = [
    {
      id: "one",
      entries: [
        { id: "same", date: "2026-12-01", created: 5 },
        { id: "later", date: "2026-12-03", created: 1 },
      ],
    },
    { id: "two", entries: [{ id: "same", date: "2026-12-03", created: 2 }] },
  ];
  const before = structuredClone(trips),
    entries = journalEntries(trips);
  assert.deepEqual(
    entries.map((x) => [x.trip.id, x.entry.id]),
    [
      ["two", "same"],
      ["one", "later"],
      ["one", "same"],
    ],
  );
  assert.strictEqual(entries[0].entry, trips[1].entries[0]);
  assert.deepEqual(trips, before);
});
test("records keep everything, and an incomplete one is left out", async () => {
  const { toRows, fromRows, prepare, validate } = await import("../src/domain.mjs");
  const defaults = { schema: 1, lang: "zh-CN", trips: [] },
    day = "2026-12-01",
    value = prepare({
      schema: 1,
      lang: "en",
      trips: [
        {
          id: "t",
          title: "Lake",
          destination: "Bern",
          start: day,
          end: "2026-12-03",
          cover: "lake",
          activities: [
            { id: "z", title: "Boat", date: day },
            { id: "a", title: "Lunch", date: day },
          ],
          entries: [{ id: "e", title: "", text: "Calm", date: day, photos: [{ assetId: "p" }], created: 3 }],
          packing: [{ id: "c", name: "Charger", done: true }],
        },
      ],
    });
  const rows = toRows(value);
  assert.deepEqual(fromRows(rows, defaults), value);
  // Moving changes two places and nothing else.
  const [trip] = value.trips,
    moved = { ...value, trips: [{ ...trip, activities: moveActivity(trip.activities, "a", -1) }] };
  assert.deepEqual(prepare(moved), moved);
  const { difference } = await import("../src/storage.mjs"),
    [change, ...others] = difference(rows, toRows(moved));
  assert.deepEqual(others, []);
  assert.deepEqual(Object.keys(change.value).sort(), ["activities:a:order", "activities:z:order"]);
  const back = fromRows(toRows(moved), defaults);
  assert.deepEqual(back.trips[0].activities.map((a) => a.id), ["a", "z"]);
  // Without its activity.
  rows[1].fields["activities:z"] = rows[1].fields["activities:z:order"] = null;
  assert.deepEqual(fromRows(rows, defaults).trips[0].activities.map((a) => a.id), ["a"]);
  const more = [...rows, { collection: "trips", id: "b", fields: { title: "?" } }];
  assert.equal(fromRows(more, defaults).trips.length, 1);
  assert.ok(validate(fromRows(more, defaults)));
});
