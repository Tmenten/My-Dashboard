// Rustig achtergrondgeluid en een zachte bel, zelf berekend: er wordt niets opgehaald.
let context
let playing = null

// Browsers laten geluid pas toe na een tik. Roep dit dus aan bij het starten van een sessie.
export function unlock() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return null
  context ||= new Audio()
  if (context.state !== 'running') context.resume().catch(() => {})
  return context
}

const SECONDS = 12
const FADE = 1

// Een lus van ruis. Het einde vloeit over in het begin, zodat je geen tik hoort.
function noise(audio, next) {
  const rate = audio.sampleRate
  const size = SECONDS * rate
  const extra = FADE * rate
  const raw = new Float32Array(size + extra)
  for (let i = 0; i < raw.length; i++) raw[i] = next()
  const buffer = audio.createBuffer(1, size, rate)
  const out = buffer.getChannelData(0)
  for (let i = 0; i < size; i++) {
    const mix = Math.min(1, i / extra)
    out[i] = i < extra ? raw[i] * Math.sqrt(mix) + raw[size + i] * Math.sqrt(1 - mix) : raw[i]
  }
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  return source
}

function brown() {
  let last = 0
  return () => {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    return last * 3.5
  }
}
const white = () => () => Math.random() * 2 - 1

const SOUNDS = {
  noise(audio, out) {
    const source = noise(audio, brown())
    source.connect(out)
    return [source]
  },
  rain(audio, out) {
    const drops = noise(audio, white())
    const high = new BiquadFilterNode(audio, { type: 'highpass', frequency: 900 })
    const soft = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 6500 })
    drops.connect(high).connect(soft).connect(new GainNode(audio, { gain: 0.12 })).connect(out)
    const rumble = noise(audio, brown())
    rumble.connect(new GainNode(audio, { gain: 0.5 })).connect(out)
    return [drops, rumble]
  },
  waves(audio, out) {
    const water = noise(audio, brown())
    const tide = new GainNode(audio, { gain: 0.6 })
    const swell = new OscillatorNode(audio, { frequency: 0.09 })
    swell.connect(new GainNode(audio, { gain: 0.42 })).connect(tide.gain)
    water.connect(new BiquadFilterNode(audio, { type: 'lowpass', frequency: 900 })).connect(tide).connect(out)
    return [water, swell]
  }
}

// Speelt een geluid, of maakt het stil. Hetzelfde geluid nog eens vragen verandert niets.
export function ambient(kind) {
  if ((playing?.kind || 'off') === kind) return
  if (playing) {
    const { gain, nodes } = playing
    gain.gain.setTargetAtTime(0, context.currentTime, 0.4)
    setTimeout(() => nodes.forEach(node => node.stop()), 2500)
    playing = null
  }
  const audio = kind !== 'off' && unlock()
  if (!audio) return
  const gain = new GainNode(audio, { gain: 0 })
  gain.connect(audio.destination)
  gain.gain.setTargetAtTime(0.5, audio.currentTime, 0.8)
  const nodes = SOUNDS[kind](audio, gain)
  nodes.forEach(node => node.start())
  playing = { kind, gain, nodes }
}

// Twee zachte tonen, als een klankschaal.
export function chime() {
  if (!context || context.state !== 'running') return
  for (const [frequency, wait] of [[528, 0], [792, 0.28]]) {
    const at = context.currentTime + wait
    for (const [part, volume] of [[1, 0.22], [2.76, 0.05]]) {
      const gain = new GainNode(context, { gain: 0 })
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(volume, at + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.8)
      const tone = new OscillatorNode(context, { frequency: frequency * part })
      tone.connect(gain).connect(context.destination)
      tone.start(at)
      tone.stop(at + 3)
    }
  }
}
