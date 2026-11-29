/**
 * SONORA demo audio generator.
 *
 * Renders every catalog track to a 16-bit stereo WAV using pure additive /
 * subtractive synthesis (see ./audio/dsp.mjs). Output is fully original audio:
 * no samples, loops or third-party recordings.
 *
 * Usage: node server/scripts/generate-audio.mjs [--track <id>] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as D from './audio/dsp.mjs';
import { tracks, albums, resolveTrack } from '../data/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../../media/audio');
const args = process.argv.slice(2);
const only = args.includes('--track') ? args[args.indexOf('--track') + 1] : null;
const force = args.includes('--force');

const STYLE_FILTERS = {
  synthwave: { lowshelf: -1, highpass: 28, lowpass: 15500, peak: [3200, 1.5, 1] },
  synthwave2: { highpass: 30, lowpass: 15000, peak: [2600, 1.4, 1] },
  lofi: { highpass: 55, lowpass: 4200, peak: [200, 1.2, 2] },
  ambient: { highpass: 35, lowpass: 9000 },
  cinematic: { highpass: 32, lowpass: 12000 },
  indie: { highpass: 40, lowpass: 13000, peak: [1800, 0.9, 1] },
  house: { highpass: 35, lowpass: 14500 },
  jazz: { highpass: 45, lowpass: 11000 },
  acoustic: { highpass: 48, lowpass: 12000 },
  dreampop: { highpass: 40, lowpass: 8500, peak: [900, 1.2, 1.5] },
  downtempo: { highpass: 38, lowpass: 11500 },
  classical: { highpass: 40, lowpass: 10000 },
};

function applyFilters(buf, style) {
  const f = STYLE_FILTERS[style] || {};
  let out = buf;
  if (f.highpass) out = D.biquad(out, { type: 'highpass', freq: f.highpass, q: 0.7 });
  if (f.peak) out = D.biquad(out, { type: 'peaking', freq: f.peak[0], q: f.peak[1], gain: f.peak[2] });
  if (f.lowshelf) out = D.biquad(out, { type: 'highshelf', freq: 9000, gain: f.lowshelf });
  if (f.lowpass) out = D.biquad(out, { type: 'lowpass', freq: f.lowpass, q: 0.72 });
  return out;
}

function vinylNoise(buf, rng, amount = 0.012) {
  let lp = 0;
  for (let i = 0; i < buf.n; i++) {
    const n = rng() * 2 - 1;
    lp = lp * 0.94 + n * 0.06;
    const crackle = rng() > 0.9993 ? (rng() * 2 - 1) * 0.35 : 0;
    const v = (lp * 0.55 + crackle) * amount;
    buf.L[i] += v;
    buf.R[i] += v * 0.92;
  }
  return buf;
}

/* ------------------------------------------------------------------ */
/* style renderers                                                    */
/* ------------------------------------------------------------------ */

function chordAt(track, bar) {
  const prog = D.PROGRESSIONS[track.prog] || D.PROGRESSIONS.minorPop;
  const [degree, quality] = prog[bar % prog.length];
  return { degree, quality, notes: D.chordMidi(track.key, track.mode, degree, quality, 3) };
}

function scaleFor(track) {
  return D.scaleNotes(D.noteToMidi(track.key), track.mode);
}

function sections(bars) {
  const intro = 2;
  const outro = 2;
  return { intro, outro, main: bars - intro - outro };
}

function render(track, album) {
  const rng = D.mulberry32(track.seed);
  const beat = 60 / track.bpm;
  const barDur = beat * 4;
  const total = track.bars * barDur + 2;
  const buf = new D.StereoBuffer(total);
  const { intro, outro, main } = sections(track.bars);
  const scale = scaleFor(track);
  const style = album.style;
  const halfBeat = beat / 2;
  const quarter = beat;

  const leadBarStart = intro + Math.floor(main * 0.35);
  const seq = D.mulberry32(track.seed * 7 + 3);

  for (let bar = 0; bar < track.bars; bar++) {
    const t0 = intro * barDur + (bar - intro) * barDur;
    const at = (beats) => Math.max(0, t0) + beats * beat;
    const isIntro = bar < intro;
    const isOutro = bar >= track.bars - outro;
    const isBreak = bar === intro + Math.floor(main / 2);
    const { notes: chord, degree } = chordAt(track, bar);
    const root = chord[0] - 12;

    /* ---------------- pads / harmony ---------------- */
    const padAmp = style === 'ambient' || style === 'classical' ? 0.2 : 0.15;
    if (!isBreak || style === 'ambient') {
      D.pad(buf, {
        notes: chord.map((n) => n + 12),
        start: Math.max(0, t0),
        dur: barDur * 0.98,
        amp: padAmp,
        pan: 0,
        attack: isIntro ? 1.2 : 0.12,
        release: style === 'ambient' || style === 'cinematic' ? 1.4 : 0.5,
        harmonics: style === 'dreampop' ? [1, 0.7, 0.5, 0.35, 0.3, 0.2] : [1, 0.42, 0.24, 0.12, 0.07],
      });
    }

    /* ---------------- bass ---------------- */
    const playBass = !isIntro && !isOutro;
    if (playBass) {
      if (style === 'house' || style === 'synthwave' || style === 'synthwave2' || style === 'downtempo') {
        for (let e = 0; e < 8; e++) {
          const off = style === 'house' && e % 2 === 1;
          D.bass(buf, { freq: D.midiToFreq(off ? root + 12 : root), start: at(e * 0.5), dur: 0.42 * beat, amp: off ? 0.16 : 0.3, octave: 0 });
        }
      } else if (style === 'jazz') {
        // walking bass on quarter notes
        const walk = [root, root + 7, root + 12, root + 5];
        for (let q = 0; q < 4; q++) {
          const n = walk[(q + bar) % 4];
          D.bass(buf, { freq: D.midiToFreq(n), start: at(q), dur: 0.9 * beat, amp: 0.24 });
        }
      } else if (style === 'lofi' || style === 'indie' || style === 'acoustic' || style === 'dreampop') {
        D.bass(buf, { freq: D.midiToFreq(root), start: at(0), dur: 1.7 * beat, amp: 0.26 });
        D.bass(buf, { freq: D.midiToFreq(root + 7), start: at(2.5), dur: 1.2 * beat, amp: 0.2 });
      } else {
        D.bass(buf, { freq: D.midiToFreq(root), start: at(0), dur: barDur * 0.7, amp: 0.2 });
      }
    }

    /* ---------------- drums ---------------- */
    const drums = !isIntro && !isOutro && !isBreak;
    if (drums) {
      if (style === 'house') {
        for (let b = 0; b < 4; b++) D.kick(buf, { start: at(b), amp: 0.8, pitch: 120 });
        for (let e = 0; e < 4; e++) D.hat(buf, { start: at(e + 0.5), amp: 0.12, open: true });
        for (let e = 0; e < 8; e++) D.hat(buf, { start: at(e * 0.5), amp: e % 2 ? 0.05 : 0.08 });
        D.rim(buf, { start: at(1.75), amp: 0.1 });
      } else if (style === 'synthwave' || style === 'synthwave2') {
        D.kick(buf, { start: at(0), amp: 0.7, pitch: 125 });
        D.kick(buf, { start: at(2), amp: 0.7, pitch: 125 });
        D.snare(buf, { start: at(1), amp: 0.28, rand: seq });
        D.snare(buf, { start: at(3), amp: 0.28, rand: seq });
        for (let e = 0; e < 8; e++) D.hat(buf, { start: at(e * 0.5), amp: e % 2 ? 0.05 : 0.1, rand: seq });
      } else if (style === 'lofi') {
        D.kick(buf, { start: at(0), amp: 0.5, pitch: 95 });
        D.kick(buf, { start: at(2.5), amp: 0.42, pitch: 90 });
        D.snare(buf, { start: at(1), amp: 0.17, rand: seq });
        D.snare(buf, { start: at(3), amp: 0.15, rand: seq });
        for (let e = 0; e < 8; e++) D.hat(buf, { start: at(e * 0.5 + 0.02 * (rng() - 0.5)), amp: e % 2 ? 0.045 : 0.07, pan: 0.3, rand: seq });
      } else if (style === 'jazz') {
        D.kick(buf, { start: at(0), amp: 0.34, pitch: 85 });
        D.kick(buf, { start: at(2.5), amp: 0.26, pitch: 80 });
        D.snare(buf, { start: at(1), amp: 0.1, dur: 0.4, rand: seq });
        D.snare(buf, { start: at(3), amp: 0.09, dur: 0.4, rand: seq });
        for (let e = 0; e < 4; e++) D.hat(buf, { start: at(e + 0.5), amp: 0.05, open: true, rand: seq });
      } else if (style === 'indie' || style === 'dreampop') {
        D.kick(buf, { start: at(0), amp: 0.6 });
        D.kick(buf, { start: at(2), amp: 0.55 });
        D.snare(buf, { start: at(1), amp: 0.26, rand: seq });
        D.snare(buf, { start: at(3), amp: 0.26, rand: seq });
        for (let e = 0; e < 8; e++) D.hat(buf, { start: at(e * 0.5), amp: e % 2 ? 0.05 : 0.09, rand: seq });
      } else if (style === 'downtempo') {
        D.kick(buf, { start: at(0), amp: 0.6 });
        D.kick(buf, { start: at(1.75), amp: 0.45 });
        D.snare(buf, { start: at(2), amp: 0.22, rand: seq });
        D.hat(buf, { start: at(0.5), amp: 0.07, rand: seq });
        D.hat(buf, { start: at(2.5), amp: 0.06, rand: seq });
        D.hat(buf, { start: at(3.5), amp: 0.05, rand: seq });
      } else if (style === 'acoustic') {
        D.kick(buf, { start: at(0), amp: 0.3, pitch: 90 });
        D.rim(buf, { start: at(2), amp: 0.12 });
        for (let e = 0; e < 4; e++) D.hat(buf, { start: at(e * 0.5 + 0.5), amp: 0.045, rand: seq });
      } else if (style === 'cinematic') {
        D.kick(buf, { start: at(0), amp: 0.55, pitch: 60, dur: 0.6 });
      }
    }

    /* ---------------- melodic layer ---------------- */
    if (style === 'lofi' || style === 'jazz') {
      const pattern = style === 'lofi' ? [0, 2, 1, 3, 2, 0, 1, 2] : [0, 1, 2, 1, 0, 2, 1, 2];
      for (let i = 0; i < 8; i++) {
        const n = chord[pattern[i] % chord.length] + (i > 3 ? 12 : 0);
        D.mallet(buf, {
          freq: D.midiToFreq(n),
          start: at(i * 0.5 + (style === 'lofi' ? (i % 2 ? 0.06 : 0) : 0)),
          amp: style === 'lofi' ? 0.14 : 0.12,
          pan: i % 2 ? 0.28 : -0.22,
          hard: style === 'jazz' ? 0.22 : 0.3,
          dur: 1.1,
        });
      }
      if (style === 'jazz' && bar >= leadBarStart) {
        const motif = [2, 4, 3, 5, 4, 2, 1, 3];
        for (let i = 0; i < 4; i++) {
          const deg = motif[(bar + i) % motif.length];
          D.pluck(buf, { freq: D.midiToFreq(scale[deg % scale.length] + 24), start: at(i * 0.75), dur: 0.6, amp: 0.1, pan: 0.15, bright: 0.42, decay: 4 });
        }
      }
    } else if (style === 'synthwave' || style === 'synthwave2' || style === 'house' || style === 'downtempo') {
      // arpeggio over chord tones
      const steps = style === 'downtempo' ? 8 : 8;
      for (let i = 0; i < steps; i++) {
        const idx = [0, 1, 2, 1, 0, 2, 1, 2][i % 8];
        const n = chord[idx % chord.length] + (i >= 4 ? 12 : 0);
        const amp = isIntro || isBreak ? 0.09 : style === 'house' ? 0.1 : 0.12;
        D.pluck(buf, {
          freq: D.midiToFreq(n),
          start: at(i * 0.5),
          dur: 0.45,
          amp,
          pan: i % 2 ? 0.35 : -0.35,
          bright: style === 'house' ? 0.5 : 0.72,
          decay: 4,
          detune: style === 'synthwave' || style === 'synthwave2' ? 8 : 3,
          type: 'hs',
        });
      }
      if ((style === 'synthwave' || style === 'synthwave2') && bar >= leadBarStart) {
        const motif = [4, 3, 5, 4, 2, 4, 1, 3, 5, 4, 3, 2];
        for (let i = 0; i < 4; i++) {
          const deg = motif[(bar * 4 + i) % motif.length];
          D.pluck(buf, {
            freq: D.midiToFreq(scale[deg % scale.length] + 24),
            start: at(i + 0.5),
            dur: 0.8,
            amp: 0.13,
            pan: 0,
            bright: 0.55,
            decay: 2.4,
            detune: 5,
          });
        }
      }
    } else if (style === 'indie' || style === 'acoustic' || style === 'dreampop') {
      // guitar-like strum / arpeggio
      const strum = style === 'acoustic' ? [0, 2, 1, 3, 2, 1, 0, 2] : [0, 1, 2, 0, 1, 2, 3, 2];
      for (let i = 0; i < 8; i++) {
        const n = chord[strum[i] % chord.length] + 12;
        D.pluck(buf, {
          freq: D.midiToFreq(n),
          start: at(i * 0.5),
          dur: 0.7,
          amp: style === 'dreampop' ? 0.1 : 0.12,
          pan: i % 2 ? 0.3 : -0.3,
          bright: style === 'acoustic' ? 0.62 : 0.4,
          decay: style === 'acoustic' ? 3.4 : 2.6,
          detune: style === 'dreampop' ? 12 : 1,
        });
      }
      if (bar >= leadBarStart && (style === 'indie' || style === 'acoustic')) {
        const motif = [4, 5, 4, 2, 3, 2, 1, 2];
        for (let i = 0; i < 3; i++) {
          D.mallet(buf, {
            freq: D.midiToFreq(scale[motif[(bar + i) % motif.length] % scale.length] + 24),
            start: at(1 + i * 1.0),
            amp: 0.09,
            pan: -0.1,
            dur: 1.2,
            hard: 0.2,
          });
        }
      }
    } else if (style === 'ambient' || style === 'cinematic' || style === 'classical') {
      // sparse bells / piano figure
      if (bar >= 1) {
        const notes = style === 'classical' ? [0, 1, 2, 3, 2, 1] : [0, 2, 1, 2];
        const step = style === 'classical' ? 0.5 : 1;
        for (let i = 0; i < notes.length; i++) {
          if (rng() > 0.82) continue;
          const n = chord[notes[i] % chord.length] + (style === 'classical' ? 12 : 24);
          D.mallet(buf, {
            freq: D.midiToFreq(n),
            start: at(i * step),
            amp: style === 'classical' ? 0.17 : 0.11,
            pan: (i % 2 ? 1 : -1) * 0.25,
            dur: style === 'classical' ? 2.6 : 3.2,
            hard: 0.16,
          });
        }
      }
      if (style === 'cinematic' && bar % 4 === 0) {
        const n = chord[0] + 24;
        D.pluck(buf, { freq: D.midiToFreq(n), start: at(0), dur: 1.6, amp: 0.1, bright: 0.4, decay: 2 });
      }
    }
  }

  /* ---------------- post-processing ---------------- */
  let out = applyFilters(buf, style);

  const rv = {
    ambient: { mix: 0.62, decay: 0.78, size: 0.95 },
    cinematic: { mix: 0.5, decay: 0.72, size: 0.9 },
    classical: { mix: 0.45, decay: 0.6, size: 0.75 },
    dreampop: { mix: 0.45, decay: 0.68, size: 0.85 },
    lofi: { mix: 0.28, decay: 0.5, size: 0.55 },
    jazz: { mix: 0.22, decay: 0.42, size: 0.5 },
    house: { mix: 0.18, decay: 0.4, size: 0.45 },
    synthwave: { mix: 0.24, decay: 0.5, size: 0.6 },
    synthwave2: { mix: 0.26, decay: 0.5, size: 0.6 },
    indie: { mix: 0.2, decay: 0.4, size: 0.45 },
    acoustic: { mix: 0.22, decay: 0.4, size: 0.45 },
    downtempo: { mix: 0.3, decay: 0.55, size: 0.6 },
  }[style] || { mix: 0.25, decay: 0.5, size: 0.55 };
  out = D.reverb(out, rv);

  if (['synthwave', 'synthwave2', 'downtempo', 'dreampop', 'house'].includes(style)) {
    out = D.delay(out, { time: (60 / track.bpm) * 0.75, feedback: 0.3, mix: 0.16 });
  }
  if (style === 'lofi') vinylNoise(out, D.mulberry32(track.seed + 99), 0.014);

  D.master(out, { gain: 1, drive: style === 'lofi' ? 1.05 : 1.15, fadeOut: 1.8 });
  return out;
}

/* ------------------------------------------------------------------ */

function wavDuration(file) {
  const b = fs.readFileSync(file);
  const byteRate = b.readUInt32LE(28);
  const dataSize = b.readUInt32LE(40);
  return Math.round((dataSize / byteRate) * 1000) / 1000;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const manifestPath = path.resolve(OUT_DIR, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
  const list = only ? tracks.filter((t) => t.id === only) : tracks;
  if (only && list.length === 0) throw new Error(`unknown track id: ${only}`);

  list.forEach((track, i) => {
    const file = path.join(OUT_DIR, `${track.id}.wav`);
    const { album } = resolveTrack(track);
    if (fs.existsSync(file) && !force) {
      manifest[track.id] = wavDuration(file);
      console.log(`skip  ${track.id} (exists)`);
      return;
    }
    const started = Date.now();
    const buf = render(track, album);
    fs.writeFileSync(file, D.toWav(buf));
    const dur = wavDuration(file);
    manifest[track.id] = dur;
    const size = (fs.statSync(file).size / 1048576).toFixed(1);
    console.log(
      `[${i + 1}/${list.length}] ${track.id.padEnd(22)} ${dur.toFixed(2).padStart(6)}s ` +
      `${size}MB  ${((Date.now() - started) / 1000).toFixed(1)}s  (${track.bpm} BPM ${track.key} ${album.style})`
    );
  });

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\n${Object.keys(manifest).length} tracks in manifest`);
}

main();
