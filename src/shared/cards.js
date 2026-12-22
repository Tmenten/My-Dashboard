const { addDays } = require('./dates')
const { plain } = require('./search')

// Vragen om jezelf te testen. Wat je weet, komt steeds later terug; wat je niet weet, morgen weer.
const WAIT = [1, 3, 7, 16, 35, 90]
const MAX_ROUND = 20

// Oefen je iets extra voor het aan de beurt is, dan verschuift het niet: een avond blokken is nog geen kennen.
// `examDay`: het eerstvolgende examen van dit vak. Alles komt daarvoor nog een keer langs.
function grade(card, known, today, examDay) {
  if (known && card.due > today) return card
  const level = known ? Math.min(card.level + 1, WAIT.length) : 0
  const due = addDays(today, WAIT[Math.max(0, level - 1)])
  const last = examDay && addDays(examDay, -1)
  return { ...card, level, due: last && last > today && due > last ? last : due }
}

const dueCards = (cards, today) => cards.filter(c => c.due <= today)

// Een ronde: eerst wat je het minst kent, en wat al het langst wacht.
const round = (cards, today) =>
  dueCards(cards, today)
    .sort((a, b) => a.level - b.level || a.due.localeCompare(b.due))
    .slice(0, MAX_ROUND)

// Eén vraag per regel: "vraag = antwoord". Een tab of puntkomma mag ook, zoals bij een export van Quizlet of Excel.
function readCards(text) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
  const cards = lines.map(line => {
    const at = ['\t', ' = ', '=', ';'].map(mark => [line.indexOf(mark), mark.length]).find(([i]) => i > 0)
    if (!at) return null
    const [front, back] = [line.slice(0, at[0]).trim(), line.slice(at[0] + at[1]).trim()]
    return front && back ? { front, back } : null
  })
  return { cards: cards.filter(Boolean), wrong: lines.filter((_, i) => !cards[i]) }
}

// Hetzelfde antwoord, los van hoofdletters, accenten, leestekens en wat er tussen haakjes staat.
// Tekens die iets betekenen, blijven: 3,5 en -5 en 1/2 en C++.
const bare = text =>
  plain(text)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]/gu, (mark, at, all) => (keeps(all, at) ? (mark === ',' ? '.' : mark === '−' ? '-' : mark) : ' '))
    .replace(/\s+/g, ' ')
    .trim()
const keeps = (all, at) => {
  const [before, mark, after] = [all[at - 1] || ' ', all[at], all[at + 1] || ' ']
  if ('+#%'.includes(mark)) return true
  if (!/\d/.test(after)) return false
  return '.,/:'.includes(mark) ? /\d/.test(before) : '-−'.includes(mark) && !/[\p{L}\p{N}]/u.test(before)
}
const sameAnswer = (typed, answer) => typed.trim() !== '' && (typed.trim() === answer.trim() || (bare(typed) !== '' && [answer, ...answer.split(/[/;,](?!\d)|(?<!\d)[/;,]/)].some(part => bare(part) === bare(typed))))

function shuffled(list, random = Math.random) {
  const next = [...list]
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

module.exports = { sameAnswer, shuffled, MAX_ROUND, dueCards, grade, readCards, round }
