#!/usr/bin/env node
// Cuts an enemy hit out of that enemy's death sound, so the two pair: the same
// waveform at the same pitch, short enough to repeat. Run it again when a death
// sound changes or a new one is approved:
//   node tools/sfx-editor/pair-hits.mjs
// Reads public/assets/audio/sfx-death-<name>.wav and writes its takes beside
// it, sfx-hit-<name>-1.wav and -2.wav. The second plays a semitone lower.
// A hit that isn't listed was made on its own (templates/candidates/hits/).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AUDIO = join(dirname(fileURLToPath(import.meta.url)), '../../public/assets/audio');

// death → [where the cut starts, how long it is, how many takes], in seconds.
// The start is where that death is most itself, not always its first instant.
export const HIT_CUTS = {
  4: [0.095, 0.07, 2], 5: [0, 0.08, 2], 8: [0.18, 0.11, 2], 10: [0, 0.11, 2],
  18: [0, 0.1, 2], 21: [0.08, 0.1, 2], 22: [0, 0.1, 2], 24: [0, 0.09, 1], 25: [0, 0.045, 2],
  'maze-rat': [0, 0.08, 2], rockwarden: [0, 0.11, 2], 'ice-golem': [0, 0.11, 2],
  risen: [0, 0.09, 2], gravejumper: [0, 0.09, 2], 'voltaic-golem': [0, 0.1, 2],
  mourner: [0.2, 0.12, 2], 'barrow-tyrant': [0.3, 0.11, 2], 'mirror-imp': [0, 0.08, 2],
};
const STEPS = [1, 0.63, 0.4, 0.25, 0.13]; // the chip's volume steps, over the last half
const PEAK = 0.95;
const SECOND_TAKE = 2 ** (-1 / 12);

function cut(death, [at, length]) {
  const rate = death.readUInt32LE(24);
  const data = death.indexOf('data', 12) + 8;
  const first = Math.round(at * rate);
  const count = Math.round(length * rate);
  const ramp = Math.round(rate * 0.001); // no click where the cut starts or ends
  const samples = Float64Array.from({ length: count }, (_, i) => {
    const half = Math.max(0, i / count - 0.5) * 2;
    const step = STEPS[Math.floor(half * STEPS.length)];
    return death.readInt16LE(data + (first + i) * 2) * step * Math.min(1, i / ramp, (count - 1 - i) / ramp);
  });
  const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  const out = Buffer.alloc(44 + count * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + count * 2, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(count * 2, 40);
  samples.forEach((x, i) => out.writeInt16LE(Math.round(x / peak * PEAK * 32767), 44 + i * 2));
  return { out, rate };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [n, window] of Object.entries(HIT_CUTS)) {
    const death = readFileSync(join(AUDIO, `sfx-death-${n}.wav`));
    if (death.readUInt16LE(22) !== 1 || death.readUInt16LE(34) !== 16) throw new Error(`death ${n} is not 16-bit mono`);
    const { out, rate } = cut(death, window);
    [1, SECOND_TAKE].slice(0, window[2]).forEach((speed, i) => {
      out.writeUInt32LE(Math.round(rate * speed), 24);
      out.writeUInt32LE(Math.round(rate * speed) * 2, 28);
      writeFileSync(join(AUDIO, `sfx-hit-${n}-${i + 1}.wav`), out);
    });
  }
  console.log(`${Object.keys(HIT_CUTS).length} deaths cut into hits`);
}
