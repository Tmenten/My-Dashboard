const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { grade, readCards, round, sameAnswer, shuffled } = require('../src/shared/cards')
const { createService } = require('../src/core/service')
const { Store } = require('../src/core/store')

const today = '2026-12-21'
const card = (level, due = today) => ({ front: 'v', back: 'a', level, due })

test('wat je weet komt later terug, wat je niet weet morgen, en alles voor het examen', () => {
  assert.deepEqual([0, 1, 2, 3].map(n => grade(card(n), true, today).due), ['2026-12-22', '2026-12-24', '2026-12-28', '2027-01-06'])
  assert.deepEqual(grade(card(3), false, today), card(0, '2026-12-22'))
  assert.equal(grade(card(4), true, today, '2026-12-30').due, '2026-12-29')
  assert.equal(grade(card(4), true, today, today).due, '2027-01-25') // het examen is vandaag of voorbij
  assert.equal(grade(card(3, '2026-12-24'), true, today).due, '2026-12-24') // extra oefenen verschuift niets
  assert.equal(grade(card(3, '2026-12-24'), false, today).level, 0)
  assert.deepEqual(round([card(2), card(0), card(1, '2026-12-25'), card(0, '2026-12-19')], today).map(c => [c.level, c.due]), [[0, '2026-12-19'], [0, today], [2, today]])
})

test('een getypt antwoord hoeft niet tot op de komma te kloppen', () => {
  assert.ok(sameAnswer('De  Hond', 'de hond (mannelijk)'))
  assert.ok(sameAnswer('ete', 'hiver, été'))
  for (const [typed, answer] of [['3.5', '3,5'], ['-5', '-5'], ['c++', 'C++'], ['+', '+'], ['1/2', '1/2']]) assert.ok(sameAnswer(typed, answer), typed)
  for (const [typed, answer] of [['5', '3,5'], ['2', '1/2'], ['5', '-5'], ['c', 'C++']]) assert.ok(!sameAnswer(typed, answer), typed)
  assert.ok(!sameAnswer('hond', 'de hond'))
  assert.ok(!sameAnswer('', '()'))
  assert.deepEqual(shuffled([1, 2, 3], () => 0), [2, 3, 1])
})

test('vragen plakken uit een tekst, Quizlet of Excel', () => {
  const { cards, wrong } = readCards('le chien = de hond\n\nATP\tenergie van de cel\n1 + 1 = 2; niet 3\nzomaar tekst\n= leeg')
  assert.deepEqual(cards.map(c => [c.front, c.back]), [['le chien', 'de hond'], ['ATP', 'energie van de cel'], ['1 + 1', '2; niet 3']])
  assert.deepEqual(wrong, ['zomaar tekst', '= leeg'])
})

test('vragen worden bewaard, beoordeeld en verhuizen mee', t => {
  const folder = () => {
    const made = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
    t.after(() => fs.rmSync(made, { recursive: true }))
    return made
  }
  const make = () => createService({ store: new Store(folder()), fetchImpl: fetch, secrets: {} })
  const service = make()
  const { cards } = service.saveCards([{ subject: 'bio', front: 'Wat maakt ATP?', back: 'Mitochondriën' }, { subject: 'bio', front: 'Vraag 2', back: 'Antwoord' }])
  assert.equal(cards.length, 2)
  assert.throws(() => service.saveCards([{ front: 'x', back: ' ' }]), /antwoord/)
  const graded = service.gradeCard({ id: cards[0].id, known: true }).cards.find(c => c.id === cards[0].id)
  assert.equal(graded.level, 1)
  assert.ok(graded.due > cards[0].due)
  // Verbeteren van de tekst laat zien hoe ver je was.
  const fixed = service.saveCards([{ ...graded, back: 'De mitochondriën' }]).cards.find(c => c.id === graded.id)
  assert.deepEqual([fixed.back, fixed.level], ['De mitochondriën', 1])
  const other = make()
  other.importData(service.exportData())
  assert.equal(other.study().cards.length, 2)
  assert.equal(service.deleteCards([graded.id]).cards.length, 1)
})
