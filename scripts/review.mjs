// Shows what somebody sent in: node scripts/review.mjs <id>. It runs nothing of it.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { compareVersions, listing, open } from './miniapp.mjs'
import { fetched, listings } from './listings.mjs'
import { root } from './pack.mjs'
import { previousStore } from './publish.mjs'

const id = process.argv[2], wanted = (await listings()).find(one => one.id === id)
if (!wanted) throw Error('There is no listings/' + id)
const raw = await fetched(wanted), { files } = open(raw), { app } = listing(raw, wanted.address, wanted.more)
const before = (await previousStore())?.apps.find(one => one.id === id), target = path.join(root, '.output', 'review', id)
await rm(target, { recursive: true, force: true })
for (const [name, { data }] of files) {
  const file = path.join(target, ...name.split('/'))
  await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, data)
}
const line = (title, value) => console.log((title + ':').padEnd(14) + (value?.length ? [].concat(value).join(', ') : 'nothing'))
line('App', `${id} ${app.version} by ${app.author ?? 'somebody who gives no name'}`)
line('In the market', before ? before.version + (compareVersions(app.version, before.version) > 0 ? '' : ', WHICH IS NOT OLDER') : 'not yet')
line('Key', app.package.key + (before && before.package.key !== app.package.key ? ', WHICH IS ANOTHER ONE THAN BEFORE' : ''))
line('Uses', app.uses); line('Connects to', app.network); line('Jobs', app.jobs); line('Shared data', app.shared)
for (const what of ['uses', 'network', 'jobs', 'shared']) { const more = (app[what] ?? []).filter(one => before && !before[what]?.includes(one)); if (more.length) line('NEW ' + what, more) }
line('Files', `${files.size} in ${path.relative(process.cwd(), target)}`)
