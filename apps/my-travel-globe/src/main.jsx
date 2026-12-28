import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Button,
  Empty,
  Field,
  Loading,
  Problem,
  Sheet,
} from "@kami/apps/ui";
import { app, Choice, useBack, useTile, useTitle } from "./kami.jsx";
import { statuses as status, stayChanges, watchHistory } from "./store";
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
import { amount, lang, t } from "./text";
import { today, totals, visited } from "./time";
import "./kami.css";
import "./style.css";
const Select = ({ label, options, ...props }) => (
  <div className="k-field">
    <span>{label}</span>
    <Choice
      label={label}
      options={options.map((o) =>
        typeof o === "string" ? { value: o, label: t(o) } : o,
      )}
      {...props}
    />
  </div>
);
const fmt = (d) =>
  d
    ? new Date(d + "T00:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : lang, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : t("Unknown");
const state = (s, day = today()) =>
  !["Cancelled", "Uncertain"].includes(s.status) && s.start > day
    ? "Upcoming"
    : s.status;
const label = (s, day) => t(state(s, day));
const duration = (rows) => {
  const sum = totals(rows);
  return sum.known
    ? amount(sum.nights, "night") + " · " + amount(sum.days, "day")
    : rows.some((s) => visited(s))
      ? t("Duration unknown")
      : t("No counted time");
};
const newest = (a, b) => b.start.localeCompare(a.start);
function Editor({ stay, locations, done, busy, wait }) {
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
      return fail(t("Check your arrival and departure dates."));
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
        return fail(t("Enter a city, country and valid coordinates."));
      id = locations.find(
        (l) =>
          l.city.toLowerCase() === city.toLowerCase() &&
          l.country.toLowerCase() === country.toLowerCase(),
      )?.id;
      if (!id) {
        id = app.newId();
        location = { id, city, country, lat, lon };
      }
    }
    const { start, end, status, note = "" } = v;
    const changes = stayChanges(
      { locationId: id, start, end: end || "", status, note },
      stay?.id ? stay : null,
      location,
      app.newId,
    );
    wait(true);
    app.ui.saving(true);
    try {
      if (changes.length) await app.records.write(changes);
      done();
    } catch {
      fail(t("Could not save. Your entry is still here, so try again."));
    } finally {
      app.ui.saving(false);
      wait(false);
    }
  }
  return (
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <Select
          label={t("Place")}
          options={[
            { value: "", label: t("New place") },
            ...locations.map((p) => ({
              value: p.id,
              label: p.city + ", " + p.country,
            })),
          ]}
          {...field("locationId")}
        />
        {!v.locationId && (
          <>
            <Field label={t("City")} required {...field("city")} />
            <Field label={t("Country")} required {...field("country")} />
            <div className="pair">
              <Field
                label={t("Latitude")}
                required
                type="number"
                min="-90"
                max="90"
                step="any"
                {...field("lat")}
              />
              <Field
                label={t("Longitude")}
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
          label={t("Start or known visit date")}
          required
          {...field("start")}
        />
        <Field
          type="date"
          label={t("Departure")}
          note={t("Leave blank if unknown")}
          {...field("end")}
        />
        <Select label={t("Status")} options={status} {...field("status")} />
        <Field multiline label={t("Notes")} {...field("note")} />
        {error && <Problem>{error}</Problem>}
        <Button kind="main" disabled={busy} type="submit">
          {busy ? t("Saving…") : t("Save stay")}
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
  const [busy, wait] = useState(false);
  useTitle(t("My Travel Globe"), lang);
  useEffect(
    () =>
      watchHistory(
        app.records,
        (history) => {
          fail("");
          set(history);
        },
        () => fail(t("Could not read your travel history.")),
      ),
    [attempt],
  );
  useBack(
    panel && !busy
      ? () => show("")
      : tab === "Places"
        ? null
        : () => switchTab("Places"),
  );
  const seen = new Set(
      data?.stays.filter((s) => visited(s, day)).map((s) => s.locationId),
    ),
    lands = new Set(
      data?.locations.filter((p) => seen.has(p.id)).map((p) => p.country),
    );
  useTile(
    !data
      ? null
      : seen.size
        ? `${amount(lands.size, "country")} · ${amount(seen.size, "place")}`
        : "",
  );
  if (error && !data)
    return (
      <Problem
        action={
          <Button
            onPress={() => {
              fail("");
              retry(attempt + 1);
            }}
          >
            {t("Retry")}
          </Button>
        }
      >
        {error}
      </Problem>
    );
  if (!data) return <Loading>{t("Loading your travel history…")}</Loading>;
  const { locations, stays } = data;
  const all = stays
    .map((s) => ({ ...s, p: locations.find((p) => p.id === s.locationId) }))
    .filter((s) => s.p)
    .sort(newest);
  const rows = all.filter(
    (s) =>
      (filter === "All" ||
        (filter === "Counted" ? visited(s) : state(s, day) === filter)) &&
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
            <Navigation size={20} fill="currentColor" /> {t("Travel globe")}
          </div>
          <button className="add" onClick={() => add()}>
            <Plus size={18} /> {t("Add stay")}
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
                {t(l)}
              </span>
            </div>
          ))}
        </div>
        <button className="coverage" onClick={() => show("info")}>
          <Info size={15} /> {t("How to add history with Kami")}
        </button>
      </section>
      <section className="journal">
        <nav>
          {["Places", "Timeline", "Countries"].map((name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => switchTab(name)}
            >
              {t(name)}
            </button>
          ))}
        </nav>
        <div className="search">
          <label>
            <Search size={19} />
            <input
              type="search"
              placeholder={t("Search city or country")}
              aria-label={t("Search city or country")}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            aria-label={t("Filters")}
            aria-pressed={filtered}
            onClick={() => show("filter")}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
        {filtered && (
          <button className="tag" onClick={clear}>
            {t(filter)} · {t(year)} ×
          </button>
        )}
        <div className="scroll">
          {!rows.length && (
            <Empty
              title={t(all.length ? "No matches" : "No stays yet")}
              action={
                <Button onPress={() => (all.length ? clear() : add())}>
                  {t(all.length ? "Clear filters" : "Add stay")}
                </Button>
              }
            >
              {t(
                all.length
                  ? "Try a different city, country or filter."
                  : "Add your first stay or ask Kami to help reconstruct your trips.",
              )}
            </Empty>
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
                  sum = totals(list);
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
                          {sum.known
                            ? amount(sum.nights, "night")
                            : visited(s)
                              ? t("Unknown")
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
      <Sheet
        open={!!panel}
        title={
          panel === "place"
            ? place?.city
            : panel === "edit"
              ? t(draft?.id ? "Edit stay" : "Add stay")
              : panel === "info"
                ? t("Add history with Kami")
                : t("Filters")
        }
        closeLabel={t("Close")}
        onClose={() => busy || show("")}
      >
        {panel === "edit" && (
          <Editor
            busy={busy}
            wait={wait}
            stay={draft}
            locations={[...locations].sort((a, b) =>
              a.city.localeCompare(b.city),
            )}
            done={() => {
              clear();
              show("");
              app.ui.message(t("Stay saved"));
            }}
          />
        )}
        {panel === "filter" && (
          <div className="stack">
            <Select
              label={t("Status")}
              options={["All", "Counted", ...status, "Upcoming"]}
              value={filter}
              onChange={choose}
            />
            <Select
              label={t("Start year")}
              options={[
                "All years",
                ...new Set(all.map((s) => s.start.slice(0, 4))),
              ]}
              value={year}
              onChange={setYear}
            />
            <Button kind="main" onPress={() => show("")}>
              {t("Show results")}
            </Button>
            <Button onPress={clear}>{t("Clear filters")}</Button>
          </div>
        )}
        {panel === "place" && place && (
          <div>
            <b>
              {place.country} · {duration(history)}
            </b>
            <small>{t("All years · Only visited and inferred time counts")}</small>
            {history.map((s) => (
              <article key={s.id}>
                <div className="line">
                  <b>{label(s)}</b>
                  <button aria-label={t("Edit stay")} onClick={() => add(s)}>
                    <Pencil size={17} /> {t("Edit")}
                  </button>
                </div>
                {fmt(s.start)} – {fmt(s.end)}
                <small>
                  {visited(s)
                    ? duration([s]) + (s.end > day ? t(" so far") : "")
                    : t("Excluded from time spent")}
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
              {t("Add another stay")}
            </Button>
          </div>
        )}
        {panel === "info" && (
          <div>
            <b>{t("Ask in your Kami chat")}</b>
            <p>{t("This app starts empty and cannot read email. If your Kami has access to your mailbox, choose a date range and try this request.")}</p>
            <blockquote>{t("Review my travel emails for the past year. Propose stays for My Travel Globe. Check cancellations and duplicates, flag uncertain visits and leave unknown departures blank. Show me the list first. After I confirm, add only the approved stays to this app, preserving my edits and leaving out message details.")}</blockquote>
            <p>{t("New stays appear here as soon as Kami adds them.")}</p>
            <b>{t("How totals work")}</b>
            <p>{t("Only Visited and Inferred stays count. Coral pins include a counted stay. Gold pins show other places. Nights run until checkout. Days include both dates. Overlaps count once per total. Unknown departures add no time. Totals stop at today in your local time zone.")}</p>
            <p>{t("Year filters use arrival dates. Place details show all years. Select a stay to edit it.")}</p>
            <small>{t("Natural Earth geography via World Atlas.")}</small>
          </div>
        )}
      </Sheet>
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  app ? <App /> : <p>Open this app in Kami · 请在 Kami 中打开</p>,
);
