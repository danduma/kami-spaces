// Applications that other people made and sent in: listings/<id>/listing.json with the address and
// checksum of a package that its maker has signed. The package itself stays theirs.
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { open } from './miniapp.mjs'
import { root } from './pack.mjs'

const MAX = 512 * 1024 * 1024
export async function download(address) {
  if (!/^https:\/\//.test(address)) throw Error('An address has to start with https: ' + address)
  const res = await fetch(address, { signal: AbortSignal.timeout(180000) })
  if (!res.ok || Number(res.headers.get('content-length')) > MAX) throw Error('Not there, or too large: ' + address)
  return Buffer.from(await res.arrayBuffer())
}
export const sum = raw => createHash('sha256').update(raw).digest('hex')

export async function listings(folder = path.join(root, 'listings')) {
  const found = []
  for (const entry of (await readdir(folder, { withFileTypes: true }).catch(() => [])).filter(entry => entry.isDirectory())) {
    const directory = path.join(folder, entry.name), { package: address, sha256, ...more } = JSON.parse(await readFile(path.join(directory, 'listing.json'), 'utf8'))
    if (!address || !/^[0-9a-f]{64}$/.test(sha256 ?? '')) throw Error(entry.name + ': listing.json needs the package and its sha256')
    for (const name of Object.keys(more)) if (!['name', 'summary', 'description', 'source', 'pictures'].includes(name)) throw Error(`${entry.name}: "${name}" comes from the package`)
    found.push({ id: entry.name, directory, address, sha256, more })
  }
  return found
}
/** The package of a listing, which has to be the very file that was reviewed. */
export async function fetched(listing, load = download) {
  const raw = await load(listing.address)
  if (sum(raw) !== listing.sha256) throw Error(listing.id + ': the file at its address is not the one that was sent in')
  const found = open(raw)
  if (found.about.id !== listing.id) throw Error(`${listing.id}: the package says that it is ${found.about.id}`)
  if (!found.key) throw Error(listing.id + ' is not signed')
  if (![...found.files.keys()].some(name => name.startsWith('source/'))) throw Error(listing.id + ' has no source, so nobody can review it')
  return raw
}
