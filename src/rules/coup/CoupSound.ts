/**
 * CoupSound.ts — WebAudio synthesized cues for Coup (replaces legacy .mp3 assets).
 *
 * Crisp metallic coin clinks, shield clangs for blocks, dramatic tension ping
 * for challenges, paper shuffle for Ambassador exchanges, heavy strike for Coup,
 * and gentle two-note your-turn chime.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('coup_muted');
const { tone, noise } = synth;

export const sfx = {
    tap() {
        tone(1180, 0.03, { type: 'triangle', gain: 0.04 });
    },

    /** Bright coin clinks scaled by count (1–3). */
    coins(n = 1) {
        const count = Math.max(1, Math.min(3, n));
        for (let i = 0; i < count; i += 1) {
            tone(1760 + i * 220, 0.14, { type: 'sine', gain: 0.11, delay: i * 0.085 });
            tone(2640 + i * 330, 0.09, { type: 'triangle', gain: 0.06, delay: i * 0.085 + 0.01 });
        }
    },

    /** Action claim (Steal / Assassinate / Exchange). */
    claim() {
        tone(523, 0.11, { type: 'triangle', gain: 0.12 });
        tone(659, 0.16, { type: 'triangle', gain: 0.12, delay: 0.07 });
    },

    /** Heraldic shield block. */
    block() {
        tone(440, 0.16, { type: 'triangle', gain: 0.16, slideTo: 523 });
        noise(0.08, { band: 2200, bandTo: 1200, gain: 0.09, q: 1.8 });
    },

    /** Dramatic challenge callout! */
    challenge() {
        tone(622, 0.14, { type: 'sawtooth', gain: 0.08, lowpass: 1800 });
        tone(830, 0.24, { type: 'triangle', gain: 0.16, delay: 0.08 });
    },

    /** Challenge failed — player proved they held the card! */
    proven() {
        [523, 659, 784].forEach((f, i) => {
            tone(f, 0.18, { type: 'triangle', gain: 0.13, delay: i * 0.07 });
        });
    },

    /** Bluff caught or influence lost. */
    loseCard() {
        tone(349, 0.16, { type: 'triangle', gain: 0.15, slideTo: 220 });
        tone(196, 0.28, { type: 'sine', gain: 0.16, slideTo: 130, delay: 0.1 });
    },

    /** Heavy Coup launch! */
    coup() {
        tone(160, 0.3, { type: 'sine', gain: 0.24, slideTo: 52 });
        noise(0.22, { band: 1200, bandTo: 300, gain: 0.18, q: 0.8 });
        tone(440, 0.18, { type: 'triangle', gain: 0.12, slideTo: 294, delay: 0.08 });
    },

    /** Ambassador card swap rustle. */
    exchange() {
        noise(0.14, { band: 1800, bandTo: 2800, gain: 0.09, q: 1.1 });
        noise(0.14, { band: 2400, bandTo: 1400, gain: 0.08, q: 1.1, delay: 0.12 });
    },

    /** Standard gentle two-note your-turn chime. */
    turn() {
        tone(880, 0.15, { type: 'triangle', gain: 0.13 });
        tone(1175, 0.22, { type: 'triangle', gain: 0.13, delay: 0.09 });
    },

    win() {
        [523, 659, 784, 1047].forEach((f, i) => {
            tone(f, i === 3 ? 0.5 : 0.18, { type: 'triangle', gain: 0.15, delay: i * 0.09 });
        });
    },

    lose() {
        [392, 349, 311, 262].forEach((f, i) => {
            tone(f, i === 3 ? 0.45 : 0.18, { type: 'triangle', gain: 0.12, delay: i * 0.11 });
        });
    }
};

export default sfx;
