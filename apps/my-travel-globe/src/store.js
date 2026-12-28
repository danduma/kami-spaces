// In Kami: one record in `locations` for each place and one in `stays` for each stay.
// The fields are described in SOURCE.md, for Kami too, which can add stays itself.
export const statuses = [
  "Visited",
  "Inferred",
  "Booked",
  "Uncertain",
  "Transit",
  "Cancelled",
];
const PAGE = 1000;
const date = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
const text = (v) => typeof v === "string" && v.trim().length > 0;
// The page can only show text. Anything else would stop all of it.
const noteOf = (v) => (["string", "number"].includes(typeof v) ? String(v) : "");
const isPlace = (p) =>
  text(p.city) &&
  text(p.country) &&
  Number.isFinite(p.lat) &&
  Math.abs(p.lat) <= 90 &&
  Number.isFinite(p.lon) &&
  Math.abs(p.lon) <= 180;
const isStay = (s) =>
  text(s.locationId) &&
  statuses.includes(s.status) &&
  date(s.start) &&
  (!s.end || (date(s.end) && s.end >= s.start));

/** Records that are incomplete are left out, and stay in Kami as they are. */
export function history(places, stays) {
  const locations = places
    .map((r) => ({ ...r.value, id: r.id }))
    .filter(isPlace);
  return {
    locations,
    stays: stays
      .map((r) => ({ ...r.value, id: r.id, note: noteOf(r.value?.note) }))
      .filter((s) => isStay(s) && locations.some((p) => p.id === s.locationId)),
  };
}

/** Tells the whole history now and after every change. Returns a function that stops it. */
export function watchHistory(records, tell, fail) {
  const found = {};
  const stops = ["locations", "stays"].map((name) => {
    const collection = records.collection(name);
    let turn = 0;
    // The listener runs after every change of any record, so one page is enough to
    // notice a change on the others.
    return collection.watch(
      { limit: PAGE },
      async (first) => {
        const mine = ++turn,
          rows = [...first];
        try {
          for (let page = first; page.length === PAGE; ) {
            page = await collection.list({ limit: PAGE, offset: rows.length });
            rows.push(...page);
          }
        } catch (error) {
          return fail(error);
        }
        if (mine !== turn) return;
        found[name] = rows;
        if (found.locations && found.stays)
          tell(history(found.locations, found.stays));
      },
      fail,
    );
  });
  return () => stops.forEach((stop) => stop());
}

/** What to write for a stay: all of a new one, and of an old one only what changed. */
export function stayChanges(stay, before, location, newId) {
  const changes = [];
  if (location) {
    const { id, ...value } = location;
    changes.push({ operation: "put", collection: "locations", id, value });
  }
  const value = Object.fromEntries(
    Object.entries({ ...stay, corrected: true }).filter(
      ([name, v]) => !before || v !== (before[name] ?? (v === "" ? "" : undefined)),
    ),
  );
  if (!before)
    changes.push({ operation: "put", collection: "stays", id: newId(), value });
  else if (Object.keys(value).length)
    changes.push({ operation: "patch", collection: "stays", id: before.id, value });
  return changes;
}
