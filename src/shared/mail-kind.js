// Verdeelt je inbox in wat belangrijk is, reclame, en de rest. Er verhuist niets: je ziet het alleen apart.
const KINDS = ['important', 'normal', 'bulk']
const MAX_SENDERS = 500

// `promo`: Gmail zette de mail bij reclame of sociale media. Weet de mailserver dat niet, dan telt of het een
// nieuwsbrief is: die hebben een regel waarmee je je kunt uitschrijven.
function kindOf({ flagged, important, promo, newsletter }) {
  if (flagged) return 'important'
  if (promo) return 'bulk'
  if (important) return 'important'
  return newsletter ? 'bulk' : 'normal'
}

const isNewsletter = headers => /^(list-unsubscribe:\s*\S|precedence:\s*(bulk|list|junk)\b)/im.test(String(headers || ''))

const senderKey = address => String(address || '').trim().toLowerCase()

// Je eigen keuzes per afzender. De nieuwste blijven als het er te veel worden.
function cleanSenders(input) {
  const given = input && typeof input === 'object' && !Array.isArray(input) ? Object.entries(input) : []
  const valid = given.map(([a, kind]) => [senderKey(a), kind]).filter(([a, kind]) => a.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(a) && ['important', 'bulk'].includes(kind))
  return Object.fromEntries(valid.slice(-MAX_SENDERS))
}

function withSender(senders, address, kind) {
  const { [senderKey(address)]: _, ...rest } = senders
  return kind ? { ...rest, [senderKey(address)]: kind } : rest
}

const ownKind = (message, senders = {}) => senders[senderKey(message.address)]

function groupMail(messages, senders) {
  const groups = { important: [], normal: [], bulk: [] }
  for (const m of messages) {
    const kind = ownKind(m, senders) || m.kind
    groups[KINDS.includes(kind) ? kind : 'normal'].push(m)
  }
  return groups
}

// Wat er op je wacht: reclame telt niet mee als ze apart staat.
function waiting(data, prefs) {
  if (!data) return 0
  const ads = prefs.mailGroups ? groupMail(data.messages, prefs.mailSenders).bulk.filter(m => m.unread).length : 0
  return Math.max(0, data.unread - ads)
}

module.exports = { cleanSenders, groupMail, isNewsletter, kindOf, ownKind, senderKey, waiting, withSender }
