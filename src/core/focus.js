const { tr } = require('../shared/i18n')
const { randomUUID } = require('node:crypto')
const { UserError } = require('./errors')
const { cleanCard, cleanExam, cleanSession, cleanSubject } = require('./events')
const { cleanPrefs } = require('../shared/prefs')
const { grade } = require('../shared/cards')
const { addDays, dayKey } = require('../shared/dates')
const { extend, logOf, pause, resume, settle, startTimer } = require('../shared/focus')

const MAX_SESSIONS = 5000
const MAX_CARDS = 5000
const HISTORY_DAYS = 120
const text = (value, max) => String(value || '').trim().slice(0, max)

const mergeSessions = (current, given) => {
  const all = new Map(current.map(s => [s.start, s]))
  for (const input of Array.isArray(given) ? given : []) {
    const session = cleanSession(input)
    if (session) all.set(session.start, session)
  }
  return [...all.values()].sort((a, b) => a.start - b.start).slice(-MAX_SESSIONS)
}

// De focustimer, je vakken en je examens. De timer staat op de server, dus elk toestel toont dezelfde.
function focusMethods(store, clock = Date.now) {
  const save = (timer, log) =>
    store.update({ focus: timer, ...(log && { sessions: mergeSessions(store.data.sessions, [log]) }) })

  function state() {
    const now = clock()
    const { timer, log } = settle(store.data.focus, now)
    if (timer !== store.data.focus) save(timer, log)
    const today = dayKey(new Date(now))
    return { now, timer, today: store.data.sessions.filter(s => s.day === today).reduce((sum, s) => sum + s.minutes, 0) }
  }

  const study = () => {
    const since = addDays(dayKey(new Date(clock())), -HISTORY_DAYS)
    const { subjects, exams, cards, sessions } = store.data
    return { subjects, exams, cards, sessions: sessions.filter(s => s.day >= since) }
  }

  const put = (list, clean) => input => {
    const item = { id: String(input.id || randomUUID()), ...clean(input) }
    const known = store.data[list].some(x => x.id === item.id)
    store.update({ [list]: known ? store.data[list].map(x => (x.id === item.id ? item : x)) : [...store.data[list], item] })
    return item
  }
  const drop = list => id => {
    store.update({ [list]: store.data[list].filter(x => x.id !== id) })
    return study()
  }

  return {
    focus: state,

    startFocus: input => {
      const { timer, now } = state()
      const phase = input.phase === 'break' ? 'break' : 'focus'
      const { minutes } = input
      if (!Number.isInteger(minutes) || minutes < (phase === 'break' ? 1 : 0) || minutes > 240) throw new UserError(tr('Kies een duur tot vier uur.'))
      const next = startTimer(
        {
          phase,
          minutes,
          task: text(input.task, 60),
          title: text(input.title, 200),
          subject: text(input.subject, 60),
          round: Number.isInteger(input.round) && input.round > 0 && input.round < 100 ? input.round : 1,
          work: Number.isInteger(input.work) && input.work >= 0 && input.work <= 240 ? input.work : minutes
        },
        now
      )
      save(next, timer && logOf(timer, now)) // een sessie die nog liep, telt mee tot nu
      return state()
    },

    focusAction: ({ action, minutes }) => {
      const { timer, now } = state()
      if (!timer) return state()
      if (action === 'pause') save(pause(timer, now))
      else if (action === 'resume') save(resume(timer, now))
      else if (action === 'extend' && [5, 10].includes(minutes)) save(extend(timer, minutes))
      else if (action === 'stop') save(null, logOf(timer, now))
      else if (action === 'discard') save(null)
      else throw new UserError(tr('Dit kan de timer niet.'))
      return state()
    },

    study,
    saveSubject: put('subjects', cleanSubject),
    deleteSubject: drop('subjects'),
    saveExam: put('exams', cleanExam),
    deleteExam: drop('exams'),
    saveCards: list => {
      const today = dayKey(new Date(clock()))
      const saved = list.map(card => ({ id: String(card.id || randomUUID()), ...cleanCard(card, today) }))
      const given = new Map(saved.map(card => [card.id, card]))
      const known = new Set(store.data.cards.map(card => card.id))
      const cards = [...store.data.cards.map(card => given.get(card.id) || card), ...saved.filter(card => !known.has(card.id))]
      if (cards.length > MAX_CARDS) throw new UserError(tr('Je hebt te veel vragen. Verwijder eerst vragen die je niet meer nodig hebt.'))
      store.update({ cards })
      return study()
    },
    gradeCard: ({ id, known }) => {
      const { cards, exams } = store.data
      const today = dayKey(new Date(clock()))
      const card = cards.find(c => c.id === id)
      if (!card) return study()
      const exam = exams.filter(e => card.subject && e.subject === card.subject && e.date > today).map(e => e.date).sort()[0]
      store.update({ cards: cards.map(c => (c === card ? grade(card, known === true, today, exam) : c)) })
      return study()
    },
    deleteCards: ids => {
      store.update({ cards: store.data.cards.filter(card => !ids.includes(card.id)) })
      return study()
    },
    saveSession: input => {
      store.update({ sessions: mergeSessions(store.data.sessions, [input]) })
      return study()
    },
    deleteSession: start => {
      store.update({ sessions: store.data.sessions.filter(s => s.start !== start) })
      return study()
    }
  }
}

module.exports = { focusMethods, mergeSessions }
