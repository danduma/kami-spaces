import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { read, save as persist, statuses as status } from "./store";
import { Sheet, Button, Field, Select } from "./controls";
import {
  Plus,
  Search,
  SlidersHorizontal,
  ChevronRight,
  Info,
  MapPin,
  Earth,
  Moon,
  CalendarDays,
  Pencil,
  Navigation,
} from "lucide-react";
import Globe from "./Globe";
import { today, totals, visited } from "./time";
import "./style.css";
const sdk = window.kamiSpace;
const newId = () => sdk.newId();
const fmt = (d) =>
  d
    ? new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Unknown";
const label = (s, day = today()) =>
  !["Cancelled", "Uncertain"].includes(s.status) && s.start > day
    ? "Upcoming"
    : s.status;
const amount = (n, u) => n + " " + u + (n === 1 ? "" : "s");
const duration = (rows) => {
  const t = totals(rows);
  return t.known
    ? amount(t.nights, "night") + " · " + amount(t.days, "day")
    : rows.some((s) => visited(s))
      ? "Duration unknown"
      : "No counted time";
};
const newest = (a, b) => b.start.localeCompare(a.start);
function Editor({ stay, locations, done, data, busy, wait }) {
  const [v, set] = useState({
      start: "",
      end: "",
      status: "Visited",
      locationId: "",
      city: "",
      country: "",
      lat: "",
      lon: "",
      note: "",
      ...stay,
    }),
    [error, fail] = useState("");
  const field = (k) => ({
    value: v[k] ?? "",
    onChange: (x) => set({ ...v, [k]: x }),
  });
  async function save(e) {
    e.preventDefault();
    if (!v.start || (v.end && v.end < v.start))
      return fail("Check your arrival and departure dates.");
    let id = v.locationId,
      location;
    if (!id) {
      const city = v.city.trim(),
        country = v.country.trim(),
        lat = Number(v.lat),
        lon = Number(v.lon);
      if (
        !city ||
        !country ||
        v.lat === "" ||
        v.lon === "" ||
        !isFinite(lat + lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180
      )
        return fail("Enter a city, country and valid coordinates.");
      id = locations.find(
        (l) =>
          l.city.toLowerCase() === city.toLowerCase() &&
          l.country.toLowerCase() === country.toLowerCase(),
      )?.id;
      if (!id) {
        id = newId();
        location = { id, city, country, lat, lon };
      }
    }
    const { start, end, status, note = "" } = v;
    wait(true);
    try {
      done(
        await persist(sdk, data, location, {
          id: stay?.id || newId(),
          locationId: id,
          start,
          end: end || "",
          status,
          note,
          corrected: true,
        }),
      );
    } catch (e) {
      fail(e.message || "Could not save. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <Select
          label="Place"
          options={[
            { value: "", label: "New place" },
            ...locations.map((p) => ({
              value: p.id,
              label: p.city + ", " + p.country,
            })),
          ]}
          {...field("locationId")}
        />
        {!v.locationId && (
          <>
            <Field label="City" required {...field("city")} />
            <Field label="Country" required {...field("country")} />
            <div className="pair">
              <Field
                label="Latitude"
                required
                type="number"
                min="-90"
                max="90"
                step="any"
                {...field("lat")}
              />
              <Field
                label="Longitude"
                required
                type="number"
                min="-180"
                max="180"
                step="any"
                {...field("lon")}
              />
            </div>
          </>
        )}
        <Field
          type="date"
          label="Start or known visit date"
          required
          {...field("start")}
        />
        <Field
          type="date"
          label="Departure"
          note="Leave blank if unknown"
          {...field("end")}
        />
        <Select label="Status" options={status} {...field("status")} />
        <Field multiline label="Notes" {...field("note")} />
        {error && <p role="alert">{error}</p>}
        <Button kind="main" disabled={busy} type="submit">
          {busy ? "Saving…" : "Save stay"}
        </Button>
      </fieldset>
    </form>
  );
}
function App() {
  const [day, updateDate] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => updateDate(today()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [data, set] = useState(null),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  const [target, setTarget] = useState(""),
    [panel, show] = useState(""),
    [selected, pick] = useState(""),
    [draft, edit] = useState(),
    [tab, switchTab] = useState("Places"),
    [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [year, setYear] = useState("All years");
  const [busy, wait] = useState(false),
    [notice, notify] = useState("");
  useEffect(() => {
    let active = true;
    read(sdk)
      .then(({ data }) => {
        if (active) set(data);
      })
      .catch((e) => {
        if (active) fail(e.message || "Could not read your history.");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (notice) {
      const timeout = setTimeout(() => notify(""), 3000);
      return () => clearTimeout(timeout);
    }
  }, [notice]);
  if (error)
    return (
      <div className="state" role="alert">
        <p>{error}</p>
        <Button
          onPress={() => {
            fail("");
            retry(attempt + 1);
          }}
        >
          Retry
        </Button>
      </div>
    );
  if (!data)
    return (
      <p className="state" role="status">
        Loading your travel history…
      </p>
    );
  const { locations, stays } = data;
  const all = stays
    .map((s) => ({ ...s, p: locations.find((p) => p.id === s.locationId) }))
    .filter((s) => s.p)
    .sort(newest);
  const rows = all.filter(
    (s) =>
      (filter === "All" ||
        (filter === "Counted" ? visited(s) : label(s, day) === filter)) &&
      (year === "All years" || s.start.startsWith(year)) &&
      (s.p.city + " " + s.p.country)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const groups = Array.from(new Set(rows.map((s) => s.p))).map((p) => {
    const list = rows.filter((s) => s.p === p);
    return { ...p, list, visited: list.some((s) => visited(s)) };
  });
  const counted = groups.filter((g) => g.visited),
    countries = [...new Set(counted.map((p) => p.country))];
  const focus =
      groups.find((p) => p.id === selected) ||
      (groups.length === 1 ? groups[0] : null),
    place = locations.find((p) => p.id === selected),
    history = all
      .filter((s) => s.locationId === selected)
      .sort((a, b) => Number(b.id === target) - Number(a.id === target));
  const open = (p, id) => {
    setTarget(id || null);
    pick(p.id);
    show("place");
    document.querySelector("dialog")?.scrollTo(0, 0);
  };
  const add = (s) => {
    edit(s);
    show("edit");
    document.querySelector("dialog")?.scrollTo(0, 0);
  };
  const clear = () => {
    search("");
    choose("All");
    setYear("All years");
  };
  const filtered = filter !== "All" || year !== "All years";
  return (
    <main>
      <section className="hero">
        <header>
          <div className="brand">
            <Navigation size={20} fill="currentColor" /> Travel globe
          </div>
          <button className="add" onClick={() => add()}>
            <Plus size={18} /> Add stay
          </button>
        </header>
        <Globe places={groups} focus={focus} open={open} />
        <div className="summary">
          {[
            [Earth, countries.length, "Countries"],
            [MapPin, counted.length, "Places"],
            [
              Moon,
              totals(rows).known
                ? totals(rows).nights
                : counted.length
                  ? "—"
                  : 0,
              "Nights",
            ],
          ].map(([Icon, n, l]) => (
            <div key={l}>
              <b>{n}</b>
              <span>
                <Icon size={15} />
                {l}
              </span>
            </div>
          ))}
        </div>
        <button className="coverage" onClick={() => show("info")}>
          <Info size={15} /> How to add history with Kami
        </button>
      </section>
      <section className="journal">
        <nav>
          {["Places", "Timeline", "Countries"].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => switchTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="search">
          <label>
            <Search size={19} />
            <input
              type="search"
              placeholder="Search city or country"
              aria-label="Search city or country"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            aria-label="Filters"
            aria-pressed={filtered}
            onClick={() => show("filter")}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
        {filtered && (
          <button className="tag" onClick={clear}>
            {filter} · {year} ×
          </button>
        )}
        <div className="scroll">
          {!rows.length && (
            <div className="state">
              <strong>{all.length ? "No matches" : "No stays yet"}</strong>
              <p>
                {all.length
                  ? "Try a different city, country or filter."
                  : "Add your first stay or ask Kami to help reconstruct your trips."}
              </p>
              <Button onPress={() => (all.length ? clear() : add())}>
                {all.length ? "Clear filters" : "Add stay"}
              </Button>
            </div>
          )}
          {tab === "Countries"
            ? [...new Set(groups.map((p) => p.country))].sort().map((c) => {
                const list = groups.filter((p) => p.country === c);
                return (
                  <button
                    className="row"
                    key={c}
                    onClick={() => {
                      search(c);
                      switchTab("Places");
                    }}
                  >
                    <Earth />
                    <div>
                      <strong>{c}</strong>
                      <small>{list.map((p) => p.city).join(", ")}</small>
                    </div>
                    <span>
                      {duration(rows.filter((s) => s.p.country === c))}
                    </span>
                    <ChevronRight />
                  </button>
                );
              })
            : (tab === "Places" ? groups : rows).map((r, j) => {
                const p = r.p || r,
                  list = r.list || [r],
                  s = list[0],
                  t = totals(list);
                return (
                  <React.Fragment key={r.id}>
                    {r.p &&
                      s.start.slice(0, 4) !==
                        rows[j - 1]?.start.slice(0, 4) && (
                        <h3>{s.start.slice(0, 4)}</h3>
                      )}
                    <button
                      className="row"
                      onClick={() => open(p, r.p ? r.id : null)}
                    >
                      <div
                        className={
                          "symbol " +
                          (list.some((s) => visited(s)) ? "seen" : "")
                        }
                      >
                        {r.p ? (
                          <CalendarDays size={20} />
                        ) : (
                          <MapPin size={21} />
                        )}
                      </div>
                      <div>
                        <strong>{p.city}</strong>
                        <small>{r.p ? fmt(s.start) : p.country}</small>
                      </div>
                      <div className="right">
                        <strong>
                          {t.known
                            ? amount(t.nights, "night")
                            : visited(s)
                              ? "Unknown"
                              : label(s)}
                        </strong>
                        <small>
                          {r.p
                            ? label(s)
                            : list.length > 1
                              ? amount(list.length, "record")
                              : visited(s)
                                ? label(s)
                                : fmt(s.start)}
                        </small>
                      </div>
                      <ChevronRight size={17} />
                    </button>
                  </React.Fragment>
                );
              })}
        </div>
      </section>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <Sheet
        busy={busy}
        open={!!panel}
        title={
          panel === "place"
            ? place?.city
            : panel === "edit"
              ? draft?.id
                ? "Edit stay"
                : "Add stay"
              : panel === "info"
                ? "Add history with Kami"
                : "Filters"
        }
        onClose={() => show("")}
      >
        {panel === "edit" && (
          <Editor
            data={data}
            busy={busy}
            wait={wait}
            stay={draft}
            locations={[...locations].sort((a, b) =>
              a.city.localeCompare(b.city),
            )}
            done={(next) => {
              set(next);
              clear();
              show("");
              notify("Stay saved");
            }}
          />
        )}
        {panel === "filter" && (
          <div className="stack">
            <Select
              label="Status"
              options={["All", "Counted", ...status, "Upcoming"]}
              value={filter}
              onChange={choose}
            />
            <Select
              label="Start year"
              options={[
                "All years",
                ...new Set(all.map((s) => s.start.slice(0, 4))),
              ]}
              value={year}
              onChange={setYear}
            />
            <Button kind="main" onPress={() => show("")}>
              Show results
            </Button>
            <Button onPress={clear}>Clear filters</Button>
          </div>
        )}
        {panel === "place" && place && (
          <div>
            <b>
              {place.country} · {duration(history)}
            </b>
            <small>All years · Only visited and inferred time counts</small>
            {history.map((s) => (
              <article key={s.id}>
                <div className="line">
                  <b>{label(s)}</b>
                  <button aria-label="Edit stay" onClick={() => add(s)}>
                    <Pencil size={17} /> Edit
                  </button>
                </div>
                {fmt(s.start)} – {fmt(s.end)}
                <small>
                  {visited(s)
                    ? duration([s]) + (s.end > day ? " so far" : "")
                    : "Excluded from time spent"}
                </small>
                {s.note && <p>{s.note}</p>}
              </article>
            ))}
            <Button
              onPress={() =>
                add({
                  locationId: selected,
                  start: "",
                  end: "",
                  status: "Visited",
                })
              }
            >
              Add another stay
            </Button>
          </div>
        )}
        {panel === "info" && (
          <div>
            <b>Ask in your Kami chat</b>
            <p>
              This Space starts empty and cannot read email. If your Kami has
              access to your mailbox, choose a date range and try this request.
            </p>
            <blockquote>
              Review my travel emails for the past year. Propose stays for My
              Travel Globe. Check cancellations and duplicates, flag uncertain
              visits and leave unknown departures blank. Show me the list first.
              After I confirm, add only the approved stays to this Space,
              preserving my edits and leaving out message details.
            </blockquote>
            <p>
              Reopen the Space after an import. If private data editing is
              unavailable, use Add stay to enter the results manually.
            </p>
            <b>How totals work</b>
            <p>
              Only Visited and Inferred stays count. Coral pins include a
              counted stay. Gold pins show other places. Nights run until
              checkout. Days include both dates. Overlaps count once per total.
              Unknown departures add no time. Totals stop at today in your local
              time zone.
            </p>
            <p>
              Year filters use arrival dates. Place details show all years.
              Select a stay to edit it.
            </p>
            <small>Natural Earth geography via World Atlas.</small>
          </div>
        )}
      </Sheet>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
