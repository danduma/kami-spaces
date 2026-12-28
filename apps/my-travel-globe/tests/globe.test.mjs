import { test } from "node:test";
import assert from "node:assert/strict";
import { totals } from "../src/time.js";
import { history, stayChanges, watchHistory } from "../src/store.js";

const day = (n) => "2000-01-" + String(n).padStart(2, "0");
const range = (start, end, status = "Visited") => ({
  start: day(start),
  end: end ? day(end) : "",
  status,
});
test("overlapping, nested and adjacent ranges count each day and night once", () => {
  assert.deepEqual(
    totals(
      [range(3, 6), range(1, 4), range(2, 3), range(6, 7), range(8, 8)],
      day(10),
    ),
    { days: 8, nights: 6, known: true },
  );
});
test("unknown exits, future travel and non-visits do not add time", () => {
  const rows = [
    range(1),
    range(11, 15),
    ...["Cancelled", "Transit", "Booked", "Uncertain"].map((s) =>
      range(2, 4, s),
    ),
  ];
  assert.deepEqual(totals(rows, day(10)), { days: 0, nights: 0, known: false });
  assert.deepEqual(totals([...rows, range(9, 15, "Inferred")], day(10)), {
    days: 2,
    nights: 1,
    known: true,
  });
});
const place = { city: "Example", country: "Test", lat: 0, lon: 0 },
  row = (id, value) => ({ id, value });
test("incomplete records and stays without a place are left out", () => {
  const found = history(
    [row("a", place), row("b", { city: "?" })],
    [
      row("1", { ...range(1, 3), locationId: "a" }),
      row("2", { ...range(3, 1), locationId: "a" }),
      row("3", { ...range(1, 3), locationId: "b" }),
      row("4", { ...range(1), locationId: "a", status: "Maybe" }),
    ],
  );
  assert.deepEqual(found.locations.map((p) => p.id), ["a"]);
  assert.deepEqual(found.stays.map((s) => s.id), ["1"]);
});
test("a new stay is written whole with its place, an old one only where it changed", () => {
  const stay = { ...range(1, 3), locationId: "a", note: "" };
  assert.deepEqual(stayChanges(stay, null, { id: "a", ...place }, () => "new"), [
    { operation: "put", collection: "locations", id: "a", value: place },
    { operation: "put", collection: "stays", id: "new", value: { ...stay, corrected: true } },
  ]);
  const before = { ...range(1, 3), id: "1", locationId: "a" };
  assert.deepEqual(stayChanges({ ...stay, end: "" }, before), [
    { operation: "patch", collection: "stays", id: "1", value: { end: "", corrected: true } },
  ]);
  assert.deepEqual(stayChanges(stay, { ...before, corrected: true }), []);
});
test("every page is read, changes are told, and a failed read is no empty history", async () => {
  const all = {
      locations: [row("a", place)],
      stays: Array.from({ length: 1500 }, (_, n) =>
        row("s" + n, { ...range(1, 3), locationId: "a" }),
      ),
    },
    tells = [];
  let broken = false;
  const records = {
    collection: (name) => {
      const list = async ({ limit, offset = 0 }) => {
        if (broken) throw Error("offline");
        return all[name].slice(offset, offset + limit);
      };
      return {
        list,
        watch(options, listener, fail) {
          const tell = () => list(options).then(listener, fail);
          tells.push(tell);
          tell();
          return () => {};
        },
      };
    },
  };
  let last,
    failed = 0;
  watchHistory(records, (h) => (last = h), () => failed++);
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(last.stays.length, 1500);
  all.stays.push(row("new", { ...range(4, 5), locationId: "a" }));
  await Promise.all(tells.map((tell) => tell()));
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(last.stays.length, 1501);
  broken = true;
  await Promise.all(tells.map((tell) => tell()));
  assert.ok(failed > 0);
  assert.equal(last.stays.length, 1501);
});

test("a note that is not text does not reach the page", () => {
  const place = { id: "a", value: { city: "Oslo", country: "Norway", lat: 60, lon: 11 } };
  const notes = [{ a: 1 }, ["x"], null, undefined, true, 5, "By train"].map((note, n) => ({
    id: "s" + n,
    value: { locationId: "a", start: "2024-01-01", end: "", status: "Visited", note },
  }));
  assert.deepEqual(
    history([place, { id: "b", value: null }], notes).stays.map((s) => s.note),
    ["", "", "", "", "", "5", "By train"],
  );
});
