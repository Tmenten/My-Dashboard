const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { LANGUAGES, setLanguage, tr } = require('../src/shared/i18n')

const folder = path.join(__dirname, '../src')
const code = fs.readdirSync(folder, { recursive: true }).filter(f => /\.jsx?$/.test(f) && !f.includes('lang')).map(f => fs.readFileSync(path.join(folder, f), 'utf8')).join('\n')
const plain = text => text.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c))
const used = new Set()
for (const [, text] of code.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(plain(text))
for (const [, one, many] of code.matchAll(/\bcount\((?:[^()]|\([^()]*\))*?, '([^']*)', '([^']*)'\)/g)) used.add(one).add(many)

test('elke zin in de app heeft een Engelse vertaling met dezelfde plaatsen', () => {
  const { words } = LANGUAGES.en
  assert.ok(used.size > 400)
  assert.deepEqual([...used].filter(text => !words[text]), [])
  const places = text => (text.match(/\{\d\}/g) || []).sort().join()
  assert.deepEqual([...used].filter(text => places(text) !== places(words[text])), [])
})

test('vertalen vult de plaatsen in, ook met een nul', t => {
  assert.equal(tr('{0} van {1}', 0, 3), '0 van 3')
  setLanguage('en')
  t.after(() => setLanguage('nl'))
  assert.equal(tr('{0} van {1}', 0, 3), '0 of 3')
  assert.equal(tr('Deze zin bestaat niet'), 'Deze zin bestaat niet')
  setLanguage('xx')
  assert.equal(tr('Taken'), 'Tasks')
})
