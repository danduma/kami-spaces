// Every item is a record of its own in Kami, and only the fields that changed are
// written, so edits from other devices and from Kami are kept. Opened outside Kami,
// the whole value lies in the storage of the browser.
const PAGE = 1000,
  BATCH = 100;
const keyOf = (collection, id) => JSON.stringify([collection, id]);
const clone = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Rows are `{collection, id, fields}`. A field set to null is one that is gone. */
export function difference(before, after) {
  const old = new Map(before.map((r) => [keyOf(r.collection, r.id), r])),
    changes = [];
  for (const { collection, id, fields } of after) {
    const key = keyOf(collection, id),
      known = old.get(key)?.fields;
    old.delete(key);
    const value = {};
    for (const name of Object.keys(fields))
      if (fields[name] !== undefined && !same(fields[name], known?.[name]))
        value[name] = fields[name];
    for (const name of Object.keys(known ?? {}))
      if (fields[name] === undefined && known[name] != null) value[name] = null;
    if (!known) changes.push({ operation: "put", collection, id, value });
    else if (Object.keys(value).length)
      changes.push({ operation: "patch", collection, id, value });
  }
  for (const { collection, id } of old.values())
    changes.push({ operation: "delete", collection, id });
  return changes;
}

/**
 * `toRows(value)` and `fromRows(rows)` translate between the value of the app and its
 * records. `prepare` completes a changed value, for example with the order of new items.
 */
export function createStore({
  id,
  defaults,
  validate = () => true,
  prepare = (value) => value,
  collections,
  toRows,
  fromRows,
  sdk = globalThis.window?.kami,
  storage = () => globalThis.localStorage,
  delay = 300,
}) {
  let snapshot = { phase: "loading", value: null, error: null },
    listeners = new Set(),
    rows = new Map(), // As Kami has them, by collection.
    queue = [], // Changes that Kami has not taken yet, in order.
    dirty = false, // Outside Kami: the value is newer than the storage.
    timer,
    running,
    loading,
    stops = [];
  const emit = (patch) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((fn) => fn());
  };
  const waiting = () => (sdk ? queue.length > 0 : dirty);

  // What Kami has, with the changes that are still on their way.
  const current = () => {
    const all = new Map();
    for (const list of rows.values())
      for (const row of list) all.set(keyOf(row.collection, row.id), row);
    for (const change of queue) apply(all, change);
    return [...all.values()];
  };
  const apply = (all, { operation, collection, id, value }) => {
    const key = keyOf(collection, id);
    if (operation === "delete") all.delete(key);
    // An item that was deleted elsewhere stays deleted.
    else if (operation === "put" || all.has(key))
      all.set(key, {
        collection,
        id,
        fields: { ...all.get(key)?.fields, ...value },
      });
  };
  const show = (patch) => {
    const value = fromRows(current(), defaults());
    emit({ value: same(value, snapshot.value) ? snapshot.value : value, ...patch });
  };

  // The listener of a watch runs after every change of any record, so one page is
  // enough to notice a change on the others.
  const watchAll = () =>
    new Promise((resolve, reject) => {
      for (const name of collections) {
        const collection = sdk.records.collection(name);
        let turn = 0;
        const failed = (error) => reject(error); // Later ones are Kami's to show.
        stops.push(
          collection.watch(
            { limit: PAGE },
            async (first) => {
              const mine = ++turn,
                list = [...first];
              try {
                for (let page = first; page.length === PAGE; ) {
                  page = await collection.list({
                    limit: PAGE,
                    offset: list.length,
                  });
                  list.push(...page);
                }
              } catch (error) {
                return failed(error);
              }
              if (mine !== turn) return;
              rows.set(
                name,
                list.map((r) => ({
                  collection: name,
                  id: r.id,
                  fields: r.value,
                })),
              );
              if (rows.size < collections.length) return;
              if (snapshot.value) show();
              else resolve();
            },
            failed,
          ),
        );
      }
    });

  const api = {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async load() {
      if (loading) return loading;
      emit({ phase: "loading", error: null });
      loading = Promise.resolve().then(async () => {
        try {
          stops.splice(0).forEach((stop) => stop());
          rows = new Map();
          if (sdk) {
            await watchAll();
            show({ phase: waiting() ? "saving" : "ready", error: null });
          } else {
            const raw = storage().getItem(id),
              value = (raw ? JSON.parse(raw)[id] : null) ?? defaults();
            if (!validate(value)) throw Error("Invalid saved data");
            emit({ phase: "ready", value: clone(value), error: null });
          }
        } catch (error) {
          stops.splice(0).forEach((stop) => stop());
          emit({ phase: "load-error", error });
        } finally {
          loading = null;
        }
      });
      return loading;
    },
    update(fn) {
      if (
        !snapshot.value ||
        snapshot.phase === "load-error" ||
        snapshot.phase === "loading"
      )
        throw Error("Data is not ready");
      const value = prepare(typeof fn === "function" ? fn(snapshot.value) : fn);
      if (!validate(value)) throw Error("Invalid application data");
      if (sdk) {
        const changes = difference(toRows(snapshot.value), toRows(value));
        if (!changes.length) return;
        const known = new Set(
          current().map((r) => keyOf(r.collection, r.id)),
        );
        for (const change of clone(changes)) {
          // The first change of a setting: until now it was only a default.
          if (
            change.operation === "patch" &&
            !known.has(keyOf(change.collection, change.id))
          )
            change.operation = "put";
          const last = queue.findLast(
            (c) => c.collection === change.collection && c.id === change.id,
          );
          // A change that was sent once must stay as it is: its ID stands for it.
          if (last?.value && !last.sent && change.operation !== "delete")
            Object.assign(last.value, change.value);
          else queue.push({ ...change, changeId: sdk.newId() });
        }
      } else dirty = true;
      emit({ value, phase: "saving", error: null });
      clearTimeout(timer);
      timer = setTimeout(() => {
        void api.flush();
      }, delay);
    },
    async flush() {
      clearTimeout(timer);
      if (running) {
        await running;
        if (waiting() && snapshot.phase !== "save-error") return api.flush();
        return;
      }
      if (!waiting() || !snapshot.value) return;
      running = Promise.resolve().then(async () => {
        try {
          while (waiting()) {
            if (sdk) {
              const batch = queue.slice(0, BATCH);
              for (const change of batch) change.sent = true;
              await sdk.records.write(batch.map(({ sent: _, ...c }) => c));
              const all = new Map(
                [...rows.values()]
                  .flat()
                  .map((r) => [keyOf(r.collection, r.id), r]),
              );
              for (const change of batch) apply(all, change);
              for (const name of collections)
                rows.set(
                  name,
                  [...all.values()].filter((r) => r.collection === name),
                );
              queue = queue.slice(batch.length);
            } else {
              dirty = false;
              try {
                storage().setItem(id, JSON.stringify({ [id]: snapshot.value }));
              } catch (error) {
                dirty = true;
                throw error;
              }
            }
          }
          emit({ phase: "ready", error: null });
        } catch (error) {
          emit({ phase: "save-error", error });
        } finally {
          running = null;
        }
      });
      return running;
    },
    retry() {
      if (snapshot.phase === "load-error") return api.load();
      emit({ phase: "saving", error: null });
      return api.flush();
    },
  };
  return api;
}

/** Gives items without a place the next one. Two devices hardly ever choose the same. */
export function withOrder(items) {
  let last = Math.max(0, ...items.map((item) => item.order ?? 0));
  return items.map((item) =>
    item.order == null
      ? { ...item, order: (last = Math.max(last + 1, Date.now())) }
      : item,
  );
}
export const byOrder = (a, b) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** The fields a form changed. The others may have changed elsewhere since it was opened. */
export function edited(initial, next) {
  return Object.fromEntries(
    Object.entries(next).filter(([name, value]) => !same(value, initial[name])),
  );
}
export function newId() {
  if (globalThis.window?.kami?.newId) return window.kami.newId();
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
}
// Avoid UTC day shifts: every calendar key denotes the user's local date.
export function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function parseDay(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function shiftDay(key, count) {
  const date = parseDay(key);
  date.setDate(date.getDate() + count);
  return dateKey(date);
}
export function dayDistance(a, b) {
  return Math.round(
    (Date.UTC(...a.split("-").map((n, i) => +n - (i === 1 ? 1 : 0))) -
      Date.UTC(...b.split("-").map((n, i) => +n - (i === 1 ? 1 : 0)))) /
      86400000,
  );
}
