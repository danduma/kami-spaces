import { test } from "node:test";
import assert from "node:assert/strict";
import { totals } from "../time.js";
import { read, save, unpack } from "../store.js";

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
test("read failures and invalid documents do not initialize new history", async () => {
  await assert.rejects(read());
  assert.throws(() => unpack({ travelGlobe: null }));
});
test("add, update and reject stale writes while keeping unrelated data", async () => {
  let value = { other: true };
  const sdk = {
    data: {
      read: async () => ({ value }),
      write: async (v) => {
        value = v;
        return {value};
      },
    },
  };
  const blank = unpack(value);
  const location = {
    id: "a",
    city: "Example",
    country: "Test",
    lat: 0,
    lon: 0,
  };
  const stay = { ...range(1, 3), id: "b", locationId: "a" };
  const added = await save(sdk, blank, location, stay);
  await assert.rejects(save(sdk, blank, location, stay));
  await save(sdk, added, null, { ...stay, end: "" });
  assert.equal(value.other, true);
  assert.equal(value.travelGlobe.stays.length, 1);
  assert.equal(value.travelGlobe.stays[0].end, "");
});
