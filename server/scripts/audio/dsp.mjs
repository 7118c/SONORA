/**
 * SONORA — original generative audio engine.
 *
 * Every demo track shipped with SONORA is synthesized from scratch by this
 * module, so all audio is 100% original / royalty free: no samples, loops or
 * copyrighted recordings are used. Deterministic seeded RNG means the same
 * track metadata always produces the same audio file.
 */

export const SR = 44100;

/* ------------------------------------------------------------------ */
/* random                                                             */
/* ------------------------------------------------------------------ */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------ */
/* note helpers                                                       */
/* ------------------------------------------------------------------ */

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(name) {
  if (typeof name === 'number') return name;
  const m = /^([A-G])(#|b)?(-?\d)?$/.exec(String(name).trim());
  if (!m) throw new Error(`bad note ${name}`);
  let n = NOTE_INDEX[m[1]];
  if (m[2] === '#') n += 1;
  if (m[2] === 'b') n -= 1;
  const oct = m[3] === undefined ? 3 : parseInt(m[3], 10);
  return n + (oct + 1) * 12;
}

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function scaleNotes(root, mode) {
  const patterns = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    pentatonic: [0, 2, 4, 7, 9],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  };
  const p = patterns[mode] || patterns.minor;
  return p.map((s) => root + s);
}

export const PROGRESSIONS = {
  // diatonic degrees (0-indexed within scale) + chord quality
  minorPop: [
    [0, 'min'], [5, 'maj'], [3, 'maj'], [4, 'maj'],
  ],
  minorEpic: [
    [0, 'min'], [6, 'maj'], [5, 'maj'], [4, 'maj'],
  ],
  lofi: [
    [0, 'min7'], [3, 'maj7'], [5, 'min7'], [4, 'min7'],
  ],
  majorUplift: [
    [0, 'maj'], [4, 'maj'], [5, 'min'], [3, 'maj'],
  ],
  jazz: [
    [0, 'min7'], [3, 'min7'], [5, 'maj7'], [4, 'dom7'],
  ],
  modal: [
    [0, 'min'], [1, 'maj'], [0, 'min'], [6, 'maj'],
  ],
};

const CHORD_INTERVALS = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  sus: [0, 5, 7],
  dim: [0, 3, 6],
  add9: [0, 4, 7, 14],
};

export function chordMidi(rootNote, mode, degree, quality, octave = 3) {
  const scale = scaleNotes(noteToMidi(rootNote), mode);
  const base = scale[degree % scale.length] + 12 * Math.max(0, octave - 3);
  return (CHORD_INTERVALS[quality] || CHORD_INTERVALS.min).map((i) => base + i);
}

/* ------------------------------------------------------------------ */
/* effects                                                            */
/* ------------------------------------------------------------------ */

class StereoBuffer {
  constructor(seconds) {
    this.n = Math.ceil(seconds * SR);
    this.L = new Float32Array(this.n);
    this.R = new Float32Array(this.n);
  }
}

export function reverb(input, { mix = 0.3, decay = 0.55, size = 0.7, preDelay = 0.02 } = {}) {
  const out = new StereoBuffer(input.n / SR);
  const combs = [1687, 1601, 2053, 2251].map((d) => Math.round(d * (0.5 + size)));
  const aps = [347, 113, 587].map((d) => Math.round(d * (0.5 + size)));
  for (const ch of ['L', 'R']) {
    const src = ch === 'L' ? input.L : input.R;
    const dst = ch === 'L' ? out.L : out.R;
    const spread = ch === 'L' ? 0 : 37;
    const acc = new Float32Array(input.n);
    for (const base of combs) {
      const d = base + spread;
      const buf = new Float32Array(d);
      let idx = 0;
      let lp = 0;
      for (let i = 0; i < input.n; i++) {
        const y = buf[idx];
        lp = y * 0.65 + lp * 0.35; // damped feedback → darker tail
        buf[idx] = src[i] * 0.18 + lp * decay;
        acc[i] += y * 0.25;
        idx = (idx + 1) % d;
      }
    }
    for (const base of aps) {
      const d = base + spread;
      const buf = new Float32Array(d);
      let idx = 0;
      for (let i = 0; i < input.n; i++) {
        const b = buf[idx];
        const y = -acc[i] * 0.6 + b;
        buf[idx] = acc[i] + b * 0.5;
        acc[i] = y;
        idx = (idx + 1) % d;
      }
    }
    const pd = Math.round(preDelay * SR);
    for (let i = 0; i < input.n; i++) {
      const wet = acc[Math.max(0, i - pd)];
      dst[i] = src[i] * (1 - mix) + wet * mix * 1.6;
    }
  }
  return out;
}

export function delay(input, { time = 0.25, feedback = 0.35, mix = 0.25, pingPong = true } = {}) {
  const out = new StereoBuffer(input.n / SR);
  out.L.set(input.L);
  out.R.set(input.R);
  const d = Math.max(1, Math.round(time * SR));
  const bl = new Float32Array(d);
  const br = new Float32Array(d);
  let il = 0;
  let ir = 0;
  for (let i = 0; i < input.n; i++) {
    const l = bl[il];
    const r = br[ir];
    if (pingPong) {
      bl[il] = input.L[i] + r * feedback;
      br[ir] = input.R[i] + l * feedback;
    } else {
      bl[il] = (input.L[i] + input.R[i]) * 0.5 + l * feedback;
      br[ir] = bl[il];
    }
    out.L[i] += l * mix;
    out.R[i] += r * mix;
    il = (il + 1) % d;
    ir = (ir + 1) % d;
  }
  return out;
}

/** RBJ style biquad filters (lowpass / highpass / peaking / highshelf). */
export function biquad(input, { type = 'lowpass', freq = 1000, q = 0.707, gain = 0 } = {}) {
  const w = (2 * Math.PI * freq) / SR;
  const cos = Math.cos(w);
  const sin = Math.sin(w);
  const alpha = sin / (2 * q);
  const A = Math.pow(10, gain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === 'bandpass') {
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === 'peaking') {
    b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
  } else if (type === 'highshelf') {
    const s = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) + (A - 1) * cos + s);
    b1 = -2 * A * ((A - 1) + (A + 1) * cos);
    b2 = A * ((A + 1) + (A - 1) * cos - s);
    a0 = (A + 1) - (A - 1) * cos + s;
    a1 = 2 * ((A - 1) - (A + 1) * cos);
    a2 = (A + 1) - (A - 1) * cos - s;
  } else {
    throw new Error(`unknown filter ${type}`);
  }
  const out = new StereoBuffer(input.n / SR);
  for (const ch of ['L', 'R']) {
    const src = input[ch];
    const dst = out[ch];
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const nb0 = b0 / a0, nb1 = b1 / a0, nb2 = b2 / a0, na1 = a1 / a0, na2 = a2 / a0;
    for (let i = 0; i < src.length; i++) {
      const x = src[i];
      const y = nb0 * x + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      dst[i] = y;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* synthesizers                                                       */
/* ------------------------------------------------------------------ */

function addTo(buf, ch, startSample, value) {
  const i = startSample;
  if (i >= 0 && i < buf[ch].length) buf[ch][i] += value;
}

/**
 * Plucked / struck synth (physical-model-ish additive with fast decay).
 */
export function pluck(buf, { freq, start, dur, amp = 0.3, pan = 0, bright = 0.6, decay = 3, detune = 0.5, type = 'hs' }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * amp;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * amp;
  const w = (2 * Math.PI * freq) / SR;
  const w2 = (2 * Math.PI * freq * (1 + detune / 100)) / SR;
  const envK = decay / dur;
  const nyq = 0.45;
  const maxK = Math.min(14, Math.floor(nyq * SR / freq));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-envK * t * 1.6) * Math.min(1, t * 900);
    let s = 0;
    for (let k = 1; k <= maxK; k++) {
      const ka = Math.pow(bright, k - 1) / (k * k * 0.12 + 1);
      s += Math.sin(w * k * i) * ka;
      s += Math.sin(w2 * k * i) * ka * 0.6;
    }
    const v = s * env * 0.5;
    addTo(buf, 'L', s0 + i, v * gl);
    addTo(buf, 'R', s0 + i, v * gr);
  }
}

/**
 * Bowed / sustained pad: additive with slow attack, vibrato and shimmer.
 */
export function pad(buf, { notes, start, dur, amp = 0.16, pan = 0, attack = 0.8, release = 1.2, harmonics = [1, 0.5, 0.3, 0.2, 0.12] }) {
  const s0 = Math.round(start * SR);
  const n = Math.round((dur + release) * SR);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * amp;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * amp;
  for (const m of notes) {
    const f = midiToFreq(m);
    for (let h = 0; h < harmonics.length; h++) {
      const w = (2 * Math.PI * f * (h + 1)) / SR;
      const ha = harmonics[h];
      if (f * (h + 1) > SR * 0.45) continue;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        let env;
        if (t < attack) env = t / attack;
        else if (t < dur) env = 1 - 0.25 * ((t - attack) / (dur - attack));
        else env = Math.max(0, 0.75 * (1 - (t - dur) / release));
        const vib = 1 + 0.0035 * Math.sin(2 * Math.PI * 4.8 * t + h);
        const v = Math.sin(w * i * vib) * ha * env;
        addTo(buf, 'L', s0 + i, v * gl);
        addTo(buf, 'R', s0 + i, v * gr * 0.96);
      }
    }
  }
}

/** Sub-octave sine bass with click-free envelope. */
export function bass(buf, { freq, start, dur, amp = 0.3, glide = 0, octave = 0 }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  const f = freq / Math.pow(2, -octave);
  const w = (2 * Math.PI * f) / SR;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 220) * Math.exp(-t * 1.15);
    const sub = Math.sin(w * i);
    const body = Math.sin(w * 2 * i) * 0.22 * Math.exp(-t * 5);
    const v = (sub + body) * env * amp;
    addTo(buf, 'L', s0 + i, v);
    addTo(buf, 'R', s0 + i, v);
  }
}

export function kick(buf, { start, amp = 0.85, dur = 0.42, pitch = 130 }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = pitch * Math.exp(-t * 28) + 46;
    const env = Math.exp(-t * 7.5) * Math.min(1, t * 900);
    const v = Math.sin(2 * Math.PI * f * t) * env * amp;
    addTo(buf, 'L', s0 + i, v);
    addTo(buf, 'R', s0 + i, v);
  }
}

export function snare(buf, { start, amp = 0.35, dur = 0.24, pan = 0, rand }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  const rnd = rand || mulberry32(Math.floor(start * 1000));
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const noise = rnd() * 2 - 1;
    hp = noise - prev * 0.6;
    prev = noise;
    const env = Math.exp(-t * 22);
    const tone = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30) * 0.5;
    const v = (hp * 0.7 + tone) * env * amp;
    addTo(buf, 'L', s0 + i, v * gl);
    addTo(buf, 'R', s0 + i, v * gr);
  }
}

export function hat(buf, { start, amp = 0.16, dur = 0.06, pan = 0.25, open = false, rand }) {
  const d = open ? 0.28 : dur;
  const s0 = Math.round(start * SR);
  const n = Math.round(d * SR);
  const rnd = rand || mulberry32(Math.floor(start * 733 + 17));
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const noise = rnd() * 2 - 1;
    hp = noise - prev;
    prev = noise;
    const env = Math.exp(-t * (open ? 12 : 55));
    const v = hp * env * amp;
    addTo(buf, 'L', s0 + i, v * gl);
    addTo(buf, 'R', s0 + i, v * gr);
  }
}

export function rim(buf, { start, amp = 0.18, pan = -0.2 }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(0.09 * SR);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 45);
    const v = (Math.sin(2 * Math.PI * 780 * t) * 0.6 + Math.sin(2 * Math.PI * 1450 * t) * 0.3) * env * amp;
    addTo(buf, 'L', s0 + i, v * gl);
    addTo(buf, 'R', s0 + i, v * gr);
  }
}

/** Mallet / marimba / e-piano tone. */
export function mallet(buf, { freq, start, amp = 0.22, dur = 0.9, pan = 0, hard = 0.4 }) {
  const s0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const parts = [
    [1, 1, 3.2],
    [2, hard * 0.5, 6],
    [3.98, hard * 0.22, 11],
    [9.1, hard * 0.08, 22],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [r, a, dcy] of parts) {
      if (freq * r > SR * 0.45) continue;
      v += Math.sin(2 * Math.PI * freq * r * t) * a * Math.exp(-t * dcy);
    }
    v *= amp * Math.min(1, t * 700);
    addTo(buf, 'L', s0 + i, v * gl);
    addTo(buf, 'R', s0 + i, v * gr);
  }
}

/* ------------------------------------------------------------------ */
/* master chain                                                       */
/* ------------------------------------------------------------------ */

export function master(buf, { gain = 1, fadeIn = 0.05, fadeOut = 1.6, drive = 1.1, width = 1.35 } = {}) {
  const fadeSamples = Math.round(fadeOut * SR);
  const inSamples = Math.round(fadeIn * SR);
  let peak = 0;
  for (const ch of ['L', 'R']) {
    const d = buf[ch];
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > peak) peak = a;
    }
  }
  const norm = peak > 0 ? 0.89 / peak : 1;
  for (let i = 0; i < buf.n; i++) {
    const mid = (buf.L[i] + buf.R[i]) * 0.5;
    const side = (buf.L[i] - buf.R[i]) * 0.5 * width;
    buf.L[i] = mid + side;
    buf.R[i] = mid - side;
  }
  for (const ch of ['L', 'R']) {
    const d = buf[ch];
    for (let i = 0; i < d.length; i++) {
      let v = d[i] * norm * gain;
      // gentle soft-clip saturation
      v = Math.tanh(v * drive) / Math.tanh(drive);
      if (i < inSamples) v *= i / inSamples;
      if (i > d.length - fadeSamples) v *= (d.length - i) / fadeSamples;
      d[i] = v;
    }
  }
  return buf;
}

/* ------------------------------------------------------------------ */
/* WAV writer                                                         */
/* ------------------------------------------------------------------ */

export function toWav(buf, sr = SR) {
  const n = buf.n;
  const data = Buffer.alloc(44 + n * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + n * 4, 4);
  data.write('WAVE', 8);
  data.write('fmt ', 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(sr, 24);
  data.writeUInt32LE(sr * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(n * 4, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, buf.L[i]));
    const r = Math.max(-1, Math.min(1, buf.R[i]));
    data.writeInt16LE((l * 32767) | 0, o);
    data.writeInt16LE((r * 32767) | 0, o + 2);
    o += 4;
  }
  return data;
}

export { StereoBuffer };
