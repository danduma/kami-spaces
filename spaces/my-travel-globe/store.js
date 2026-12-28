export const statuses = [
  "Visited",
  "Inferred",
  "Booked",
  "Uncertain",
  "Transit",
  "Cancelled",
];
const date = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
const text = (v) => typeof v === "string" && v.trim().length > 0;
const unique = (items) =>
  Array.isArray(items) &&
  items.every((item) => text(item?.id)) &&
  new Set(items.map((item) => item.id)).size === items.length;
export function unpack(root) {
  const data =
    root?.travelGlobe === undefined
      ? { locations: [], stays: [] }
      : root.travelGlobe;
  const locations = data?.locations,
    stays = data?.stays;
  if (
    !root ||
    typeof root !== "object" ||
    Array.isArray(root) ||
    !unique(locations) ||
    !unique(stays) ||
    !locations.every(
      (p) =>
        text(p.city) &&
        text(p.country) &&
        Number.isFinite(p.lat) &&
        Math.abs(p.lat) <= 90 &&
        Number.isFinite(p.lon) &&
        Math.abs(p.lon) <= 180,
    ) ||
    !stays.every(
      (s) =>
        locations.some((p) => p.id === s.locationId) &&
        statuses.includes(s.status) &&
        date(s.start) &&
        (s.end == null || s.end === "" || (date(s.end) && s.end >= s.start)) &&
        (s.note == null || typeof s.note === "string"),
    )
  )
    throw Error("Check the saved places, dates and stays in Kami.");
  return data;
}
export async function read(sdk) {
  if (!sdk?.data)
    throw Error("Open this Space in Kami to load your private history.");
  const result = await sdk.data.read();
  const root = result.value;
  return { root, data: unpack(root) };
}
export async function save(sdk, previous, location, stay) {
  const { root, data } = await read(sdk);
  if (JSON.stringify(previous) !== JSON.stringify(data))
    throw Error(
      "Your history changed. Copy this draft and reopen the Space before editing.",
    );
  const next = {
    ...root,
    travelGlobe: {
      ...data,
      locations: location ? [...data.locations, location] : data.locations,
      stays: data.stays.some((s) => s.id === stay.id)
        ? data.stays.map((s) => (s.id === stay.id ? { ...s, ...stay } : s))
        : [...data.stays, stay],
    },
  };
  unpack(next);
  const committed = await sdk.data.write(next);
  return unpack(committed.value);
}
