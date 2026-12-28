import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createStore,
  difference,
  edited,
  withOrder,
  dateKey,
  shiftDay,
  dayDistance,
} from "../src/storage.mjs";

// Merges records as Kami does: supplied fields only, and what is deleted stays so.
function kami(records = {}) {
  const watchers = new Set(),
    seen = new Set(),
    all = new Map(
      Object.entries(records).map(([key, value]) => [key, { value }]),
    );
  const list = (name, { limit = 1000, offset = 0 } = {}) =>
    [...all]
      .filter(([key, r]) => key.startsWith(name + "/") && !r.deleted)
      .map(([key, r]) => ({
        collection: name,
        id: key.slice(name.length + 1),
        value: structuredClone(r.value),
      }))
      .slice(offset, offset + limit);
  const host = {
    all,
    writes: [],
    fail: false,
    before: async () => {},
    async write(changes) {
      host.writes.push(structuredClone(changes));
      await host.before();
      if (host.fail) throw Error("disk");
      for (const c of changes) {
        if (seen.has(c.changeId)) continue;
        seen.add(c.changeId);
        const key = c.collection + "/" + c.id,
          old = all.get(key);
        assert.ok(c.operation !== "patch" || old, "patch of a missing record");
        if (old?.deleted) continue;
        all.set(
          key,
          c.operation === "delete"
            ? { value: {}, deleted: true }
            : { value: { ...old?.value, ...c.value } },
        );
      }
      for (const tell of [...watchers]) await tell();
    },
    sdk: {
      newId: () => crypto.randomUUID(),
      records: {
        write: (changes) => host.write(changes),
        collection: (name) => ({
          list: async (options) => list(name, options),
          watch(options, listener, onError) {
            const tell = async () => {
              try {
                if (host.fail) throw Error("offline");
                await listener(list(name, options));
              } catch (error) {
                onError(error);
              }
            };
            watchers.add(tell);
            void tell();
            return () => watchers.delete(tell);
          },
        }),
      },
    },
  };
  return host;
}
const options = {
  id: "test",
  defaults: () => ({ lang: "en", items: [] }),
  collections: ["settings", "items"],
  toRows: (v) => [
    { collection: "settings", id: "main", fields: { lang: v.lang } },
    ...v.items.map(({ id, ...fields }) => ({ collection: "items", id, fields })),
  ],
  fromRows: (rows, defaults) => ({
    lang:
      rows.find((r) => r.collection === "settings")?.fields.lang ??
      defaults.lang,
    items: rows
      .filter((r) => r.collection === "items")
      .map((r) => ({ ...r.fields, id: r.id })),
  }),
  delay: 100000,
  storage: () => {
    throw Error("Browser storage must not be accessed");
  },
};
const change = (id, fields) => (v) => ({
  ...v,
  items: v.items.map((i) => (i.id === id ? { ...i, ...fields } : i)),
});

test("only changed fields are written; removed fields become null, removed items are deleted", () => {
  const row = (id, fields) => ({ collection: "items", id, fields });
  assert.deepEqual(
    difference(
      [row("a", { x: 1, y: [1], z: 1 }), row("b", { x: 1 }), row("c", {})],
      [row("a", { x: 2, y: [1] }), row("b", { x: 1 }), row("d", { x: 4 })],
    ),
    [
      { operation: "patch", collection: "items", id: "a", value: { x: 2, z: null } },
      { operation: "put", collection: "items", id: "d", value: { x: 4 } },
      { operation: "delete", collection: "items", id: "c" },
    ],
  );
});
test("a failed first read writes nothing; a retry can recover", async () => {
  const host = kami({ "items/a": { n: 7 } });
  host.fail = true;
  const store = createStore({ ...options, sdk: host.sdk });
  await store.load();
  assert.equal(store.getSnapshot().phase, "load-error");
  assert.throws(() => store.update(change("a", { n: 1 })));
  await store.flush();
  assert.equal(host.writes.length, 0);
  host.fail = false;
  await store.retry();
  assert.equal(store.getSnapshot().phase, "ready");
  assert.equal(store.getSnapshot().value.items[0].n, 7);
});
test("two devices edit different fields of one item, and both see both", async () => {
  const host = kami({ "items/a": { x: 1, y: 1 } }),
    one = createStore({ ...options, sdk: host.sdk }),
    two = createStore({ ...options, sdk: host.sdk });
  await Promise.all([one.load(), two.load()]);
  one.update(change("a", { x: 2 }));
  two.update(change("a", { y: 2 }));
  two.update((v) => ({ ...v, lang: "zh-CN" }));
  await one.flush();
  // What Kami tells meanwhile keeps the change that is not saved yet.
  assert.deepEqual(two.getSnapshot().value.items, [{ id: "a", x: 2, y: 2 }]);
  await two.flush();
  for (const store of [one, two])
    assert.deepEqual(store.getSnapshot().value, {
      lang: "zh-CN",
      items: [{ id: "a", x: 2, y: 2 }],
    });
  assert.equal(one.getSnapshot().phase, "ready");
});
test("changes made during a write are saved after it, one write at a time", async () => {
  const host = kami({ "items/a": { n: 1 } });
  let release,
    open = 0,
    most = 0;
  host.before = async () => {
    most = Math.max(most, ++open);
    if (host.writes.length === 1) await new Promise((done) => (release = done));
    open--;
  };
  const store = createStore({ ...options, sdk: host.sdk });
  await store.load();
  store.update(change("a", { n: 2 }));
  const pending = store.flush();
  await new Promise((done) => setImmediate(done));
  store.update(change("a", { n: 3 }));
  release();
  await pending;
  await store.flush();
  assert.equal(host.all.get("items/a").value.n, 3);
  assert.equal(most, 1);
  assert.equal(store.getSnapshot().phase, "ready");
});
test("a failed save keeps the changes and repeats them under the same IDs", async () => {
  const host = kami({ "items/a": { n: 1 } }),
    store = createStore({ ...options, sdk: host.sdk });
  await store.load();
  host.fail = true;
  store.update(change("a", { n: 42 }));
  await store.flush();
  assert.equal(store.getSnapshot().phase, "save-error");
  store.update(change("a", { n: 43 }));
  assert.equal(store.getSnapshot().value.items[0].n, 43);
  host.fail = false;
  await store.retry();
  assert.equal(host.writes[1][0].changeId, host.writes[0][0].changeId);
  assert.deepEqual(host.writes[1][0], host.writes[0][0]);
  assert.equal(host.all.get("items/a").value.n, 43);
  assert.equal(store.getSnapshot().phase, "ready");
});
test("an item deleted elsewhere does not come back", async () => {
  const host = kami({ "items/a": { n: 1 } }),
    one = createStore({ ...options, sdk: host.sdk }),
    two = createStore({ ...options, sdk: host.sdk });
  await Promise.all([one.load(), two.load()]);
  one.update((v) => ({ ...v, items: [] }));
  two.update(change("a", { n: 2 }));
  await one.flush();
  assert.deepEqual(two.getSnapshot().value.items, []);
  await two.flush();
  assert.deepEqual(two.getSnapshot().value.items, []);
  assert.equal(host.all.get("items/a").deleted, true);
});
test("more than one page of records is read, and many are written in batches", async () => {
  const host = kami(
      Object.fromEntries(
        Array.from({ length: 2300 }, (_, n) => ["items/" + n, { n }]),
      ),
    ),
    store = createStore({ ...options, sdk: host.sdk });
  await store.load();
  assert.equal(store.getSnapshot().value.items.length, 2300);
  store.update((v) => ({ ...v, items: v.items.map((i) => ({ ...i, n: -1 })) }));
  await store.flush();
  assert.equal(host.writes.length, 23);
  assert.ok(store.getSnapshot().value.items.every((i) => i.n === -1));
});
test("outside Kami the value is kept in the browser, with read and save retries", async () => {
  let raw,
    fail = true;
  const storage = {
    getItem() {
      if (fail) throw Error("blocked");
      return raw;
    },
    setItem(k, v) {
      if (fail) throw Error("full");
      raw = v;
    },
  };
  const local = { ...options, sdk: null, storage: () => storage };
  const store = createStore(local);
  await store.load();
  assert.equal(store.getSnapshot().phase, "load-error");
  fail = false;
  await store.retry();
  store.update((v) => ({ ...v, items: [{ id: "a", n: 1 }] }));
  await store.flush();
  fail = true;
  store.update((v) => ({ ...v, lang: "zh-CN" }));
  await store.flush();
  assert.equal(store.getSnapshot().phase, "save-error");
  fail = false;
  await store.retry();
  const second = createStore(local);
  await second.load();
  assert.deepEqual(second.getSnapshot().value, {
    lang: "zh-CN",
    items: [{ id: "a", n: 1 }],
  });
});
test("new items get the next place, and a form gives only what it changed", () => {
  const [a, b, c] = withOrder([{ order: 5 }, {}, {}]);
  assert.equal(a.order, 5);
  assert.ok(b.order > 5 && c.order > b.order);
  assert.deepEqual(edited({ a: 1, b: [1] }, { a: 1, b: [2], c: 3 }), {
    b: [2],
    c: 3,
  });
});
test("local calendar arithmetic crosses leap days and month boundaries", () => {
  assert.equal(shiftDay("2028-02-28", 1), "2028-02-29");
  assert.equal(shiftDay("2028-03-01", -1), "2028-02-29");
  assert.equal(dayDistance("2028-03-01", "2028-02-28"), 2);
  assert.equal(dateKey(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
});
