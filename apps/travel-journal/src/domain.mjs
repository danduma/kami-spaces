import { byOrder, dayDistance, shiftDay, withOrder } from "./storage.mjs";
export function tripDays(start, end) {
  const n = dayDistance(end, start);
  if (!Number.isInteger(n) || n < 0 || n > 365) return [];
  return Array.from({ length: n + 1 }, (_, i) => shiftDay(start, i));
}
export function moveActivity(activities, id, delta) {
  const current = activities.find((a) => a.id === id);
  if (!current) return activities;
  const day = activities.filter((a) => a.date === current.date),
    index = day.findIndex((a) => a.id === id),
    other = day[index + delta];
  if (!other) return activities;
  const result = [...activities],
    a = result.findIndex((a) => a.id === id),
    b = result.findIndex((a) => a.id === other.id);
  // They change places, and with them the numbers that keep the places in Kami.
  [result[a], result[b]] = [
    { ...result[b], order: result[a].order },
    { ...result[a], order: result[b].order },
  ];
  return result;
}
export function resizeTrip(trip, patch) {
  const lostActivities = trip.activities.filter(
      (a) => a.date < patch.start || a.date > patch.end,
    ).length,
    lostEntries = trip.entries.filter(
      (e) => e.date < patch.start || e.date > patch.end,
    ).length;
  return {
    trip: {
      ...trip,
      ...patch,
      activities: trip.activities.filter(
        (a) => a.date >= patch.start && a.date <= patch.end,
      ),
      entries: trip.entries.filter(
        (e) => e.date >= patch.start && e.date <= patch.end,
      ),
    },
    lost: lostActivities + lostEntries,
  };
}
const isDay = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date);
const validTrip = (t) =>
  typeof t.id === "string" &&
  typeof t.title === "string" &&
  typeof t.destination === "string" &&
  isDay(t.start) &&
  isDay(t.end) &&
  tripDays(t.start, t.end).length > 0 &&
  Array.isArray(t.activities) &&
  Array.isArray(t.entries) &&
  Array.isArray(t.packing);
export function validate(value) {
  return (
    value?.schema === 1 &&
    ["en", "zh-CN"].includes(value.lang) &&
    Array.isArray(value.trips) &&
    value.trips.every(validTrip)
  );
}

// In Kami: one record in `trips` for each trip, and `settings/main`. What belongs to a
// trip has fields of its own, `activities:<id>` and `activities:<id>:order`, likewise
// `entries` and `packing`, so that two devices can edit different parts of one trip.
export const collections = ["settings", "trips"];
const parts = ["activities", "entries", "packing"],
  ORDER = ":order",
  blank = {
    activities: { title: "" },
    entries: { title: "", text: "", photos: [] },
    packing: { name: "", done: false },
  };
const settings = (value) => ({
  collection: "settings",
  id: "main",
  fields: { lang: value.lang },
});
const languageOf = (rows, fallback) => {
  const lang = rows.find((r) => r.collection === "settings" && r.id === "main")
    ?.fields.lang;
  return ["en", "zh-CN"].includes(lang) ? lang : fallback;
};
export const prepare = (value) => ({
  ...value,
  trips: withOrder(value.trips).map((trip) => ({
    ...trip,
    ...Object.fromEntries(parts.map((part) => [part, withOrder(trip[part])])),
  })),
});
export const toRows = (value) => [
  settings(value),
  ...value.trips.map(({ id, activities, entries, packing, ...fields }) => {
    for (const [part, items] of Object.entries({ activities, entries, packing }))
      for (const { order, ...item } of items) {
        fields[`${part}:${item.id}`] = item;
        fields[`${part}:${item.id}${ORDER}`] = order;
      }
    return { collection: "trips", id, fields };
  }),
];
/** Kami can write records too. One that is incomplete is left out and stays as it is. */
export const fromRows = (rows, defaults) => ({
  ...defaults,
  lang: languageOf(rows, defaults.lang),
  trips: rows
    .filter((r) => r.collection === "trips")
    .map(({ id, fields }) => {
      const trip = { id, activities: [], entries: [], packing: [] };
      for (const [name, value] of Object.entries(fields)) {
        const part = parts.find((p) => name.startsWith(p + ":"));
        if (!part) trip[name] = value;
        else if (
          value &&
          typeof value === "object" &&
          (part === "packing" || isDay(value.date))
        )
          trip[part].push({
            ...blank[part],
            ...value,
            id: name.slice(part.length + 1),
            order: fields[name + ORDER] ?? undefined,
          });
      }
      for (const part of parts) trip[part].sort(byOrder);
      trip.destination ??= "";
      trip.cover ??= "mountains";
      return trip;
    })
    .filter(validTrip)
    .sort(byOrder),
});

// One journal, viewed across trips or scoped to a single trip; records stay with their owner.
export function journalEntries(trips, query = "", tripId = "") {
  const needle = query.trim().toLocaleLowerCase();
  return trips
    .filter((trip) => !tripId || trip.id === tripId)
    .flatMap((trip) => trip.entries.map((entry) => ({ trip, entry })))
    .filter(
      ({ trip, entry }) =>
        !needle ||
        [entry.title, entry.text, trip.title, trip.destination]
          .join(" ")
          .toLocaleLowerCase()
          .includes(needle),
    )
    .sort(
      (a, b) =>
        b.entry.date.localeCompare(a.entry.date) ||
        (b.entry.created || 0) - (a.entry.created || 0),
    );
}
