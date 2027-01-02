import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { readFile, readdir } from 'node:fs/promises'
import { definitions, manifestOf, root } from '../scripts/pack.mjs'

async function sources(dir) {
  const found = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...await sources(target))
    else if (/\.(jsx?|tsx?|mjs|css|html)$/.test(entry.name)) found.push([path.relative(root, target), await readFile(target, 'utf8')])
  }
  return found
}
for (const { id } of await definitions()) test(id + ' is made for Kami Apps', async () => {
  const project = path.join(root, 'apps', id), look = await manifestOf(id)
  assert.match(look.accent, /^#[0-9a-f]{6}$/i)
  assert.ok(['standard', 'accent', 'floating'].includes(look.titleBar))
  assert.equal(look.id, id)
  assert.ok(look.author && look.license && look.description)
  assert.match(await readFile(path.join(project, look.icon), 'utf8'), /^<svg /, 'a picture of its own')
  const files = [...await sources(path.join(project, 'src')), ['index.html', await readFile(path.join(project, 'index.html'), 'utf8')]]
  assert.ok(files.some(([, text]) => /ui\??\.setTitle\(/.test(text)), 'gives Kami its title')
  for (const [name, text] of files) {
    assert.doesNotMatch(text, /kamiSpace|@kami\/spaces/, name + ': the SDK before Kami Apps')
    assert.doesNotMatch(text, /<select[\s>]/, name + ': a native select')
    assert.doesNotMatch(text, /env\(safe-area-inset/, name + ': use --kami-safe-top and the others')
  }
})
