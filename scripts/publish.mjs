// Publishes the store: one Release with every package, the pictures, and store.json.
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareVersions, listing, sameMakers } from './miniapp.mjs'
import { download, fetched, listings, sum } from './listings.mjs'
import { definitions, manifestOf, pack, projectOf, root, signingKey, within } from './pack.mjs'
import { publishRelease } from './release.mjs'

const repository = 'kamiagent/kami-apps', releases = `https://github.com/${repository}/releases`
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

async function latest(name) {
  const res = await fetch(`${releases}/latest/download/${name}`, { signal: AbortSignal.timeout(60000) })
  if (res.status === 404) return undefined
  if (!res.ok) throw Error(`The last ${name} is not available: HTTP ${res.status}`)
  return res.text()
}
export const previousStore = async () => { const text = await latest('store.json'); return text && JSON.parse(text) }

/** Whether the files of an app changed since a Release. */
function changedSince(tag, id) {
  try { git('diff', '--quiet', tag, 'HEAD', '--', 'apps/' + id); return false } catch (error) { if (error.status === 1) return true; throw error }
}

/** What goes into the store: [{ raw, id, more, directory }]. What has the same version as before is taken from before. */
export async function gather(previous, { own = async () => (await definitions()).filter(e => e.publish !== false), sent = listings, make = async id => pack(id, { key: await signingKey() }),
  version = async id => (await manifestOf(id)).version, load = download, changed = changedSince } = {}) {
  const found = [], before = id => previous?.apps.find(app => app.id === id)
  for (const { id, build: _, publish: __, ...more } of await own()) {
    const old = before(id), now = await version(id)
    if (old && compareVersions(now, old.version) < 0) throw Error(`${id} ${now} is older than ${old.version} in the store`)
    if (old && old.version === now) {
      const tag = /\/download\/([^/]+)\//.exec(old.package.url)[1]
      if (changed(tag, id)) throw Error(`${id} has changed since ${now} was published. Raise the version in its miniapp.json.`)
    }
    let raw
    if (old?.version === now) {
      raw = await load(old.package.url)
      if (sum(raw) !== old.package.sha256) throw Error(`${id} ${now} is not the file that was published`)
    } else raw = await make(id)
    found.push({ id, raw, more: { source: `https://github.com/${repository}/tree/main/apps/${id}`, ...more }, directory: projectOf(id) })
  }
  for (const one of await sent()) {
    if (found.some(other => other.id === one.id)) throw Error(one.id + ' is there twice')
    const old = before(one.id)
    // The maker's address is only needed for a new file.
    const raw = await fetched(one, old?.package.sha256 === one.sha256 ? () => load(old.package.url) : load)
    found.push({ id: one.id, raw, more: one.more, directory: one.directory })
  }
  return found
}

/** Writes all files of a Release into a folder. */
export async function prepare(found, previous, tag, directory) {
  await rm(directory, { recursive: true, force: true }); await mkdir(directory, { recursive: true })
  const files = [], apps = [], base = `${releases}/download/${tag}/`
  const add = async (name, write) => { const file = path.join(directory, name); await write(file); files.push(file); return base + name }
  for (const { raw, more, directory: from } of found) {
    const { app, icon } = listing(raw, '', more), name = app.id + '-' + app.version
    app.package.url = await add(name + '.miniapp', file => writeFile(file, raw))
    if (icon) app.icon = await add(name + '-icon' + path.extname(icon.name), file => writeFile(file, icon.data))
    const pictures = []
    for (const [at, picture] of (app.pictures ?? []).entries()) pictures.push(await add(`${name}-${at + 1}${path.extname(picture)}`, file => copyFile(within(from, picture), file)))
    app.pictures = pictures
    const old = previous?.apps.find(one => one.id === app.id)
    if (old && compareVersions(app.version, old.version) < 0) throw Error(`${app.id} ${app.version} is older than ${old.version} in the store`)
    apps.push(app)
  }
  apps.sort((a, b) => a.id.localeCompare(b.id))
  sameMakers(previous, apps)
  await add('store.json', file => writeFile(file, JSON.stringify({ format: 1, name: 'Kami', apps }, null, 2) + '\n'))
  return files
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (git('status', '--porcelain')) throw Error('Commit everything first')
  const commit = git('rev-parse', 'HEAD')
  git('fetch', '-q', '--tags', 'origin', 'main')
  if (git('rev-parse', 'origin/main') !== commit) throw Error('Push main first')
  const tag = 'apps-' + commit.slice(0, 12), directory = path.join(root, '.output', 'release'), previous = await previousStore()
  const files = await prepare(await gather(previous), previous, tag, directory)
  // Hosts from before signed packages read catalog.json. It goes on naming the files of its own Release.
  const old = await latest('catalog.json')
  if (old) { const file = path.join(directory, 'catalog.json'); await writeFile(file, old); files.push(file) }
  for (const app of JSON.parse(await readFile(path.join(directory, 'store.json'))).apps) console.log(app.id, app.version, app.package.size)
  if (process.argv.includes('--dry-run')) console.log('Nothing was published. The files are in ' + directory)
  else await publishRelease({ repository, tag, commit, title: 'Apps · ' + commit.slice(0, 12), files })
}
