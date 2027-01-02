import assert from 'node:assert/strict'
import test from 'node:test'
import { generateKeyPairSync } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pack } from '../scripts/miniapp.mjs'
import { fetched, listings, sum } from '../scripts/listings.mjs'
import { gather, prepare } from '../scripts/publish.mjs'
import { root } from '../scripts/pack.mjs'

const maker = () => generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' })
const ours = maker(), theirs = maker()
const made = (id, version, key, { source = true, ...more } = {}) => pack([
  { name: 'miniapp.json', data: Buffer.from(JSON.stringify({ id, version, name: id, description: 'Does ' + id, ...more })) },
  { name: 'icon.svg', data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') },
  { name: 'app/index.html', data: Buffer.from('<p>' + id) },
  ...source ? [{ name: 'source/main.js', data: Buffer.from('1') }] : [],
], key)

async function folder(t) {
  await mkdir(path.join(root, '.output'), { recursive: true })
  const found = await mkdtemp(path.join(root, '.output', 'test-'))
  t.after(() => rm(found, { recursive: true, force: true }))
  await writeFile(path.join(found, 'cover.png'), 'picture')
  return found
}
/** A store with one app of ours and one that somebody sent in. */
async function fixture(t, { versions = { first: '1.0.0' }, sent = made('guest', '2.0', theirs, { uses: ['ask'] }), changed = () => false } = {}) {
  const at = await folder(t), web = new Map([['https://maker.example/guest.miniapp', sent]]), log = []
  const load = async address => { log.push('load ' + address); if (!web.has(address)) throw Error('Not there: ' + address); return web.get(address) }
  const options = { load, changed,
    own: async () => Object.keys(versions).map(id => ({ id, name: { en: id, 'zh-CN': '一' }, build: {}, pictures: [] })),
    version: async id => versions[id],
    make: async id => { log.push('make ' + id); return made(id, versions[id], ours) },
    sent: async () => [{ id: 'guest', directory: at, address: 'https://maker.example/guest.miniapp', sha256: sum(sent), more: { pictures: ['cover.png'] } }] }
  const publish = async (previous, tag) => {
    const files = await prepare(await gather(previous, options), previous, tag, path.join(at, tag)), store = JSON.parse(await readFile(path.join(at, tag, 'store.json'), 'utf8'))
    for (const file of files) web.set(`https://github.com/kamiagent/kami-apps/releases/download/${tag}/${path.basename(file)}`, await readFile(file))
    return { files: files.map(file => path.basename(file)), store }
  }
  return { versions, options, web, log, publish }
}

test('a Release has all packages, icons and pictures, and the list that names them', async t => {
  const { publish, web } = await fixture(t), { files, store } = await publish(undefined, 'apps-1')
  assert.deepEqual(files, ['first-1.0.0.miniapp', 'first-1.0.0-icon.svg', 'guest-2.0.miniapp', 'guest-2.0-icon.svg', 'guest-2.0-1.png', 'store.json'])
  const [first, guest] = store.apps
  assert.deepEqual(first.name, { en: 'first', 'zh-CN': '一' })
  assert.match(first.source, /apps\/first$/)
  assert.deepEqual(guest.uses, ['ask'])
  assert.notEqual(first.package.key, guest.package.key)
  for (const address of [first.package.url, first.icon, guest.package.url, guest.icon, ...guest.pictures]) assert.ok(web.has(address), address)
})

test('an app with the same version stays the very same file, also when its maker took it away', async t => {
  const one = await fixture(t), { store } = await one.publish(undefined, 'apps-1')
  one.web.delete('https://maker.example/guest.miniapp'); one.log.length = 0
  const again = await one.publish(store, 'apps-2')
  assert.ok(!one.log.some(line => line.startsWith('make')))
  assert.deepEqual(again.store.apps.map(app => app.package.sha256), store.apps.map(app => app.package.sha256))
  one.versions.first = '1.1.0'
  const next = await one.publish(again.store, 'apps-3')
  assert.equal(next.store.apps[0].version, '1.1.0')
})

test('changes without a new version, older versions and other makers are not published', async t => {
  const one = await fixture(t, { changed: () => true }), { store } = await one.publish(undefined, 'apps-1')
  await assert.rejects(one.publish(store, 'apps-2'), /Raise the version/)
  one.versions.first = '0.9'
  await assert.rejects(one.publish(store, 'apps-2'), /older/)
  const taken = await fixture(t, { versions: {}, sent: made('guest', '2.1', maker()) })
  await assert.rejects(taken.publish(store, 'apps-2'), /another key/)
  const back = await fixture(t, { versions: {}, sent: made('guest', '1.9', theirs) })
  await assert.rejects(back.publish(store, 'apps-2'), /older/)
  const twice = await fixture(t, { versions: { guest: '1.0' } })
  await assert.rejects(twice.publish(undefined, 'apps-2'), /twice/)
})

test('what somebody sends in has to be the reviewed file, signed and with its source', async () => {
  const check = (raw, more = {}) => fetched({ id: 'guest', address: 'https://maker.example/guest.miniapp', sha256: sum(raw), ...more }, async () => raw)
  await check(made('guest', '1.0', theirs))
  await assert.rejects(check(made('guest', '1.0', theirs), { sha256: '0'.repeat(64) }), /not the one/)
  await assert.rejects(check(made('other', '1.0', theirs)), /it is other/)
  await assert.rejects(check(made('guest', '1.0')), /not signed/)
  await assert.rejects(check(made('guest', '1.0', theirs, { source: false })), /no source/)
})

test('a listing says only what is not in the package', async t => {
  const at = await folder(t), write = async value => { await mkdir(path.join(at, 'guest'), { recursive: true }); await writeFile(path.join(at, 'guest', 'listing.json'), JSON.stringify(value)) }
  const good = { package: 'https://maker.example/guest.miniapp', sha256: 'a'.repeat(64), summary: 'Short' }
  await write(good)
  assert.deepEqual((await listings(at)).map(({ id, more }) => [id, more]), [['guest', { summary: 'Short' }]])
  await write({ ...good, network: [] })
  await assert.rejects(listings(at), /comes from the package/)
  await write({ summary: 'Short' })
  await assert.rejects(listings(at), /sha256/)
  assert.deepEqual(await listings(path.join(at, 'nothing')), [])
  await listings() // Those of this repository.
})
