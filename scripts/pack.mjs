// Builds an application of this repository and makes its signed package.
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { about, collect, pack as sign } from './miniapp.mjs'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export async function definitions() {
  const entries = JSON.parse(await readFile(path.join(root, 'publish.json'), 'utf8')), ids = new Set()
  for (const e of entries) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.id) || ids.has(e.id) || !e.name?.en || !e.summary?.en || !e.build?.command?.length || !e.build.output || !e.pictures?.length) throw Error('Invalid app definition: ' + e.id)
    ids.add(e.id)
  }
  return entries
}
export const projectOf = id => path.join(root, 'apps', id)
export const manifestOf = async id => about(await readFile(path.join(projectOf(id), 'miniapp.json')))
export function within(base, name, allowRoot = false) {
  const result = path.resolve(base, name)
  if (!(allowRoot && result === base) && !result.startsWith(base + path.sep)) throw Error('Path must stay within the project: ' + name)
  return result
}
/** The key that signs the packages of this repository. It never lies in it. */
export async function signingKey() {
  if (!process.env.MARKET_KEY) throw Error('MARKET_KEY has to name the file with the key that signs the packages. Without it, those who have the apps get no updates.')
  return readFile(process.env.MARKET_KEY)
}
const there = file => stat(file).then(() => true, () => false)

export async function build(e) {
  const project = projectOf(e.id), run = (command, ...args) => execFileSync(command, args, { cwd: project, stdio: 'inherit' })
  if (await there(path.join(project, 'package-lock.json'))) run('npm', 'ci', '--prefer-offline', '--no-audit', '--no-fund', '--fetch-timeout=60000', '--fetch-retry-mintimeout=1000', '--fetch-retry-maxtimeout=10000')
  if (await there(path.join(project, 'package.json')) && JSON.parse(await readFile(path.join(project, 'package.json'), 'utf8')).scripts?.test) run('npm', 'test')
  run(...e.build.command)
}
/** The package with its source, so that whoever installs the app can change it. */
export async function pack(id, { key, rebuild = true } = {}) {
  const e = (await definitions()).find(e => e.id === id)
  if (!e) throw Error('Unknown app: ' + id)
  if (rebuild) await build(e)
  const project = projectOf(id), licence = await there(path.join(project, 'LICENSE'))
  // Pictures for the market are not part of the app.
  const files = (await collect(project, { app: within(project, e.build.output, true), source: true })).filter(file => !file.name.startsWith('source/market/'))
  if (!licence) files.push({ name: 'LICENSE', data: await readFile(path.join(root, 'LICENSE')) })
  return sign(files, key)
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const selected = process.argv[2] || 'all', key = process.env.MARKET_KEY && await signingKey()
  await mkdir(path.join(root, '.output'), { recursive: true })
  for (const { id } of selected === 'all' ? await definitions() : [{ id: selected }]) {
    const file = path.join(root, '.output', id + '-' + (await manifestOf(id)).version + '.miniapp')
    await writeFile(file, await pack(id, { key }))
    console.log(file)
  }
}
