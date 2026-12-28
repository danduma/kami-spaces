const iso = new Intl.DateTimeFormat("sv-SE"); // Slow to make, and used for every stay.
export const today = () => iso.format(new Date());
export const visited = (s, d = today()) =>
  ["Visited", "Inferred"].includes(s.status) && s.start <= d;
export function totals(rows, d = today()) {
  const ranges = rows
    .filter((s) => visited(s, d) && s.end)
    .map((s) => [
      Date.parse(s.start) / 86400000,
      Date.parse(s.end > d ? d : s.end) / 86400000,
    ])
    .sort((a, b) => a[0] - b[0]);
  let nights = 0,
    days = 0,
    last = -Infinity;
  for (let [a, b] of ranges) {
    if (b > last) {
      nights += b - Math.max(a, last);
      days += b - Math.max(a, last + 1) + 1;
      last = b;
    }
  }
  return { nights, days, known: ranges.length > 0 };
}
