/**
 * ChinatownSound.ts — sound cues for Chinatown, synthesized on the fly.
 *
 * Gongs mark the year, wood blocks are tiles, a knock at the door is an offer,
 * coins are money.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('ct_muted');
const { tone, noise } = synth;

const gong = (gain = 0.2) => {
    [98, 147, 196, 277, 415].forEach((f, i) => tone(f, 1.4 - i * 0.18, { type: i ? 'triangle' : 'sine', gain: gain / (1 + i * 0.6), attack: 0.02 }));
    noise(0.5, { band: 900, bandTo: 300, gain: gain * 0.3, q: 0.6 });
};

export const sfx = {
    tap() { tone(1200, 0.03, { type: 'square', gain: 0.035 }); },
    /** A new year begins. */
    year() { gong(0.22); },
    /** The next step of the year. */
    phase() { tone(784, 0.14, { type: 'triangle', gain: 0.16 }); tone(1047, 0.22, { type: 'triangle', gain: 0.16, delay: 0.1 }); },
    /** Deeds and tiles are turned over. */
    reveal() { for (let i = 0; i < 4; i++) noise(0.12, { band: 800, bandTo: 2600, gain: 0.13, q: 0.8, delay: i * 0.09 }); tone(1047, 0.3, { type: 'triangle', gain: 0.1, delay: 0.4 }); },
    /** An offer for you: two knocks and a chime. */
    offer() {
        [0, 0.13].forEach(d => { tone(190, 0.08, { gain: 0.3, slideTo: 110, delay: d }); noise(0.05, { band: 500, gain: 0.14, delay: d }); });
        tone(1175, 0.24, { type: 'triangle', gain: 0.13, delay: 0.3 });
    },
    deal() {
        tone(130, 0.14, { gain: 0.32, slideTo: 60 });
        noise(0.1, { band: 400, gain: 0.16 });
        for (let i = 0; i < 3; i++) tone(2093 + i * 200, 0.12, { type: 'triangle', gain: 0.1, delay: 0.18 + i * 0.09 });
    },
    declined() { tone(294, 0.16, { type: 'triangle', gain: 0.15 }); tone(220, 0.24, { type: 'triangle', gain: 0.15, delay: 0.12 }); },
    /** A wooden tile is set down. */
    place() { tone(420, 0.07, { gain: 0.2, slideTo: 210 }); noise(0.05, { band: 1400, gain: 0.16 }); },
    lift() { tone(260, 0.07, { gain: 0.12, slideTo: 420 }); },
    coins(n = 3) {
        for (let i = 0; i < Math.min(Math.max(n, 2), 7); i++) {
            tone(2093 + (i % 3) * 180, 0.12, { type: 'triangle', gain: 0.1, delay: i * 0.1 });
            tone(3136 + (i % 3) * 240, 0.08, { gain: 0.05, delay: i * 0.1 + 0.02 });
        }
    },
    win() {
        gong(0.18);
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.14, delay: 0.5 + i * 0.1 }));
        [1047, 1319, 1568].forEach(f => tone(f, 0.8, { type: 'triangle', gain: 0.09, delay: 0.95 }));
    },
    end() { gong(0.22); }
};

export default sfx;
