import assert from 'node:assert/strict'
import test from 'node:test'
import { generateKeyPairSync } from 'node:crypto'
import { definitions, pack, root, within } from '../scripts/pack.mjs'
import { open } from '../scripts/miniapp.mjs'

test('a package has the app, its source and its licence, and nothing else', async () => {
  const entries = await definitions(), key = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' })
  assert.ok(entries.some(e => e.id === 'growing-city'))
  const { files, about, key: maker } = open(await pack('growing-city', { key })), names = [...files.keys()]
  assert.equal(about.id, 'growing-city')
  assert.ok(maker)
  for (const name of ['miniapp.json', 'icon.svg', 'app/index.html', 'source/src/main.js', 'source/package.json', 'source/package-lock.json']) assert.ok(names.includes(name), name)
  assert.ok(names.some(name => /(^|\/)LICENSE$/.test(name)))
  assert.ok(names.some(name => /^app\/assets\/.+\.js$/.test(name)))
  assert.ok(names.some(name => /^app\/assets\/.+\.css$/.test(name)))
  assert.ok(!names.some(name => name.includes('node_modules') || name.startsWith('source/dist/') || name.startsWith('source/market/') || name.includes('.env')))
})
test('build and asset paths cannot leave the project', () => {
  assert.throws(() => within(root, '../outside'))
  assert.throws(() => within(root, '.'))
})
