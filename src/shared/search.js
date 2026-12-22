// Zoeken zonder te letten op hoofdletters en accenten. Elk woord moet ergens voorkomen.
const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function finder(query) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return (...texts) => {
    const all = plain(texts.join(' '))
    return words.length > 0 && words.every(word => all.includes(word))
  }
}

module.exports = { finder, plain }
