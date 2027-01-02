#!/usr/bin/env node
// Makes, checks and opens packages of mini apps, and lists them in a store. See PACKAGE.md and STORE.md. It needs Node.js 22 and nothing else.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { chmod, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

const usage = `miniapp keygen KEY                  make a key that signs packages; keep it safe
miniapp pack FOLDER [options]       make a package from the project in FOLDER
        --app FOLDER                the finished page, if it is not dist/ or the project itself
        --source                    add the source, so that others can change the app
        --key KEY                   sign it
        --out FILE
miniapp check FILE                  say what is in a package and whether it is whole
miniapp unpack FILE FOLDER          check it and write its files to a new folder
miniapp store FOLDER --name NAME    make the packages in FOLDER a store, with FOLDER/store.json`

const MANIFEST = 'miniapp.json', FILES = 'META/files.json', SIGNATURE = 'META/signature.json'
const MAX_BYTES = 512 * 1024 * 1024, MAX_FILES = 8192
const sha256 = data => createHash('sha256').update(data).digest('hex')
const stop = message => { throw Error(message) }

// --- miniapp.json

export function about(raw) {
  let value
  try { value = JSON.parse(raw) } catch { stop('miniapp.json is not JSON') }
  if (typeof value?.id !== 'string' || value.id.length > 100 || !/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(value.id)) stop('miniapp.json needs an id of small letters, digits, dots and dashes')
  if (typeof value.version !== 'string' || !/^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){0,3}$/.test(value.version)) stop('miniapp.json needs a version such as 1.0.2')
  if (typeof value.name !== 'string' || !value.name.trim() || Buffer.byteLength(value.name.trim()) > 200) stop('miniapp.json needs a name')
  return value
}

// --- ZIP, as far as a package uses it

const DOS_DATE = 0x21 // 1 January 1980: the same files always give the same package.
function zip(files) {
  const parts = [], index = []
  let at = 0
  for (const { name, data, executable } of files) {
    const title = Buffer.from(name), packed = deflateRawSync(data, { level: 9 })
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0); common.writeUInt16LE(0x800, 2); common.writeUInt16LE(8, 4)
    common.writeUInt16LE(DOS_DATE, 8); common.writeUInt32LE(crc32(data), 10)
    common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(data.length, 18); common.writeUInt16LE(title.length, 22)
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, title, packed)
    const rest = Buffer.alloc(14)
    rest.writeUInt32LE(((executable ? 0o100755 : 0o100644) << 16) >>> 0, 6); rest.writeUInt32LE(at, 10)
    index.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), common, rest, title)
    at += 30 + title.length + packed.length
  }
  const central = Buffer.concat(index), end = Buffer.alloc(22)
  end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, central, end])
}

function unzip(raw) {
  const end = raw.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'))
  if (end < 0 || end + 22 > raw.length) stop('This is not a ZIP file')
  const files = new Map(), folded = new Set()
  let at = raw.readUInt32LE(end + 16), total = 0
  for (let left = raw.readUInt16LE(end + 10); left > 0; left--) {
    if (raw.toString('latin1', at, at + 4) !== 'PK\x01\x02') stop('The list of the ZIP file is broken')
    const flags = raw.readUInt16LE(at + 8), method = raw.readUInt16LE(at + 10), crc = raw.readUInt32LE(at + 16)
    const packed = raw.readUInt32LE(at + 20), size = raw.readUInt32LE(at + 24), length = raw.readUInt16LE(at + 28)
    const mode = raw[at + 5] === 3 ? raw.readUInt32LE(at + 38) >>> 16 : 0, local = raw.readUInt32LE(at + 42)
    const name = raw.toString('utf8', at + 46, at + 46 + length)
    at += 46 + length + raw.readUInt16LE(at + 30) + raw.readUInt16LE(at + 32)
    const clean = name.replace(/\/$/, '')
    if (!clean || /[\\:\0]/.test(clean) || clean.split('/').some(part => !part || part === '.' || part === '..')) stop('The file name ' + JSON.stringify(name) + ' is not allowed')
    if (name.endsWith('/')) continue
    if (flags & 1 || method !== 0 && method !== 8 || mode & 0o170000 && (mode & 0o170000) !== 0o100000) stop(name + ' is not an ordinary file')
    if (folded.has(name.toLowerCase())) stop(name + ' is there twice')
    folded.add(name.toLowerCase())
    if ((total += size) > MAX_BYTES || files.size >= MAX_FILES) stop('The package is too large')
    const start = local + 30 + raw.readUInt16LE(local + 26) + raw.readUInt16LE(local + 28), content = raw.subarray(start, start + packed)
    let data
    try { data = method ? inflateRawSync(content, { maxOutputLength: size + 1 }) : content } catch { stop(name + ' was changed') }
    if (data.length !== size || crc32(data) !== crc) stop(name + ' was changed')
    files.set(name, { data, executable: !!(mode & 0o100) })
  }
  return files
}

// --- Packages

const publicKey = raw => createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' })

/** files: [{ name, data, executable? }]. key: an Ed25519 private key in PEM, or nothing. */
export function pack(files, key) {
  const manifest = files.find(file => file.name === MANIFEST) ?? stop('miniapp.json is missing')
  about(manifest.data)
  if (!files.some(file => file.name === 'app/index.html')) stop('app/index.html is missing')
  const sorted = [manifest, ...files.filter(file => file !== manifest).sort((a, b) => Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)))]
  const list = Buffer.from(JSON.stringify({ format: 1, files: Object.fromEntries(sorted.map(file => [file.name, sha256(file.data)])) }))
  const all = [...sorted, { name: FILES, data: list }]
  if (key) {
    const secret = createPrivateKey(key), open = Buffer.from(createPublicKey(secret).export({ format: 'jwk' }).x, 'base64url')
    all.push({ name: SIGNATURE, data: Buffer.from(JSON.stringify({ key: open.toString('base64'), signature: sign(null, list, secret).toString('base64') })) })
  }
  return zip(all)
}

/** Gives the files, what miniapp.json says and the key of the maker, or throws an error that says what is wrong. */
export function open(raw) {
  const files = unzip(raw), list = files.get(FILES)?.data, signature = files.get(SIGNATURE)?.data
  if (!files.has(MANIFEST) || !list) stop(`This is not a package: ${MANIFEST} and ${FILES} have to be there`)
  let key
  if (signature) {
    let good = false
    try {
      const value = JSON.parse(signature)
      key = value.key
      good = verify(null, list, publicKey(Buffer.from(key, 'base64')), Buffer.from(value.signature, 'base64'))
    } catch {}
    if (!good) stop('The signature does not fit')
  }
  const { format, files: sums } = JSON.parse(list)
  if (format !== 1) stop('Format ' + format + ' is not known')
  files.delete(FILES); files.delete(SIGNATURE)
  for (const [name, { data }] of files) {
    if (!Object.hasOwn(sums, name)) stop(name + ' was added')
    if (sha256(data) !== sums[name]) stop(name + ' was changed')
  }
  for (const name of Object.keys(sums)) if (!files.has(name)) stop(name + ' is missing')
  if (!files.has('app/index.html')) stop('app/index.html is missing')
  return { files, key, about: about(files.get(MANIFEST).data) }
}

// --- From a project to a package

// Settings, secrets and notes of the maker: they stay at home.
const stays = name => name.startsWith('.') || ['node_modules', 'agents.md', 'claude.md', 'gemini.md'].includes(name.toLowerCase())

async function folder(root, skip = () => false, below = '') {
  const found = []
  for (const name of (await readdir(path.join(root, below))).sort()) {
    const relative = below ? below + '/' + name : name, full = path.join(root, relative)
    if (stays(name) || skip(full)) continue
    const info = await lstat(full)
    if (info.isDirectory()) found.push(...await folder(root, skip, relative))
    else if (info.isFile()) found.push({ name: relative, data: await readFile(full), executable: !!(info.mode & 0o100) })
  }
  return found
}
const exists = file => lstat(file).then(info => info.isFile(), () => false)

export async function collect(project, { app, source = false } = {}) {
  project = path.resolve(project)
  const manifest = await readFile(path.join(project, MANIFEST)).catch(() => stop('There is no miniapp.json in ' + project)), value = about(manifest)
  const page = app ? path.resolve(project, app) : await exists(path.join(project, 'dist', 'index.html')) ? path.join(project, 'dist') : project
  const beside = [...(value.jobs ?? []).map(job => path.posix.normalize(job.script))]
  const icons = [value.icon, 'icon.svg', 'icon.png', 'icon.webp', 'icon.jpg', 'icon.jpeg'].filter(name => /\.(svg|png|webp|jpe?g)$/i.test(name ?? ''))
  for (const name of icons) if (await exists(path.join(project, name))) { beside.push(path.posix.normalize(name)); break }
  for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt']) if (await exists(path.join(project, name))) beside.push(name)
  const files = [{ name: MANIFEST, data: manifest }], there = new Set([MANIFEST, ...beside])
  for (const name of new Set(beside)) files.push({ name, data: await readFile(path.join(project, name)) })
  for (const file of await folder(page)) if (page !== project || !there.has(file.name)) files.push({ ...file, name: 'app/' + file.name })
  if (source && page !== project) for (const file of await folder(project, full => full === page)) if (!there.has(file.name)) files.push({ ...file, name: 'source/' + file.name })
  return files
}

// --- Stores

const ICON = /\.(svg|png|webp|jpe?g)$/i
export function compareVersions(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number)
  for (let at = 0; at < Math.max(left.length, right.length); at++) if ((left[at] ?? 0) !== (right[at] ?? 0)) return (left[at] ?? 0) - (right[at] ?? 0)
  return 0
}
/** What a store says about a package at `url`, and its icon. `more` has what is not in the package, such as texts in other languages. */
export function listing(raw, url, more = {}) {
  const { files, key, about } = open(raw)
  if (!key) stop(about.id + ' is not signed, and a store has signed packages only')
  const named = ['', 'app/'].flatMap(folder => [about.icon, 'icon.svg', 'icon.png', 'icon.webp', 'icon.jpg', 'icon.jpeg'].filter(name => ICON.test(name ?? '')).map(name => folder + path.posix.normalize(name)))
  const name = named.find(name => files.has(name)), names = value => value && Object.keys(value).length ? value : undefined
  return {
    icon: name && { name: about.id + '-' + about.version + path.extname(name).toLowerCase(), data: files.get(name).data },
    // JSON leaves out what is undefined.
    app: { id: about.id, version: about.version, name: about.name.trim(), summary: about.description, description: about.description, author: about.author, license: about.license, homepage: about.homepage, ...more,
      id: about.id, version: about.version, // Whatever `more` says.
      uses: names(about.uses), network: names(about.network), jobs: names(about.jobs?.map(job => job.name)), shared: names(about.shared && Object.keys(about.shared)),
      package: { url, size: raw.length, sha256: sha256(raw), key } },
  }
}
/** Stops when an app that was there before has another key now: nobody who has it could update. */
export function sameMakers(before, apps) {
  for (const app of apps) {
    const key = before?.apps?.find(old => old.id === app.id)?.package.key
    if (key && key !== app.package.key) stop(app.id + ' was signed with another key before, so those who have it would get no updates. Sign it with the same key, or give it another id.')
  }
}
export async function store(folder, name) {
  const newest = new Map(), file = path.join(folder, 'store.json')
  const json = async name => { const raw = await readFile(name).catch(() => undefined); return raw && JSON.parse(raw) }
  const before = await json(file)
  for (const name of (await readdir(folder)).sort()) {
    if (!name.endsWith('.miniapp')) continue
    const raw = await readFile(path.join(folder, name)), { about } = open(raw), other = newest.get(about.id)
    if (!other || compareVersions(other.version, about.version) < 0) newest.set(about.id, { name, raw, version: about.version })
  }
  const apps = [], icons = []
  for (const [id, { name, raw }] of newest) {
    const { app, icon } = listing(raw, encodeURIComponent(name), await json(path.join(folder, id + '.json')))
    if (icon) { icons.push(icon); app.icon = 'icons/' + icon.name }
    apps.push(app)
  }
  sameMakers(before, apps)
  if (icons.length) await mkdir(path.join(folder, 'icons'), { recursive: true })
  for (const icon of icons) await writeFile(path.join(folder, 'icons', icon.name), icon.data)
  const list = { format: 1, name: name ?? before?.name ?? stop('--name says what the store is called'), apps }
  await writeFile(file, JSON.stringify(list, null, 2) + '\n')
  return list
}

// --- Commands

async function main([command, target, ...rest]) {
  const option = name => { const at = rest.indexOf('--' + name); return at < 0 ? undefined : rest[at + 1] ?? stop('--' + name + ' needs a value') }
  if (command === 'keygen' && target) {
    const { privateKey } = generateKeyPairSync('ed25519')
    await writeFile(target, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' })
    console.log('Made ' + target + '. Whoever has it can sign updates of your apps, and without it nobody can.')
  } else if (command === 'pack' && target) {
    const key = option('key'), raw = pack(await collect(target, { app: option('app'), source: rest.includes('--source') }), key && await readFile(key))
    const { id, version } = open(raw).about, out = option('out') ?? id + '-' + version + '.miniapp'
    await writeFile(out, raw)
    console.log(out + ', ' + raw.length + ' bytes')
  } else if (command === 'check' && target) {
    const { files, key, about } = open(await readFile(target))
    console.log(`${about.name} (${about.id}), version ${about.version}`)
    console.log(key ? 'Signed with ' + key : 'Not signed')
    console.log(`${files.size} files${[...files.keys()].some(name => name.startsWith('source/')) ? ' with the source' : ''}, whole`)
  } else if (command === 'unpack' && target && rest[0]) {
    const { files } = open(await readFile(target))
    await mkdir(rest[0]) // Fails if it is there.
    for (const [name, { data, executable }] of files) {
      const file = path.join(rest[0], ...name.split('/'))
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, data)
      if (executable) await chmod(file, 0o755)
    }
  } else if (command === 'store' && target) {
    const list = await store(target, option('name'))
    console.log(list.name + ': ' + list.apps.map(app => app.id + ' ' + app.version).join(', '))
  } else { console.log(usage); process.exitCode = command ? 1 : 0 }
}
if (process.argv[1] && import.meta.url === new URL('file://' + path.resolve(process.argv[1])).href) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1 })
