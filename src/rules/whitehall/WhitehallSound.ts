/**
 * WhitehallSound.ts - Synthesized Victorian soundscape for Whitehall Mystery.
 *
 * Quiet, brief (<400ms) tactile cues generated via `createSynth`: cobblestone
 * steps, coach hooves, alley whisper, river splash, brass clue chime, police
 * whistle, and a gentle turn chime.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('wh_muted');
const { tone, noise } = synth;

export const sfx = {
    tap() {
        tone(1100, 0.03, { type: 'triangle', gain: 0.04 });
    },
    /** Quiet cobblestone step (Jack or Investigator). */
    step(steps = 1) {
        const count = Math.max(1, Math.min(steps, 3));
        for (let i = 0; i < count; i++) {
            noise(0.05, { band: 750 + i * 90, bandTo: 420, gain: 0.12, q: 1.4, delay: i * 0.11 });
            tone(190 + i * 22, 0.05, { type: 'triangle', gain: 0.08, slideTo: 120, delay: i * 0.11 });
        }
    },
    /** Double-move carriage clatter. */
    coach() {
        [0, 0.08, 0.19, 0.27].forEach((d, i) => {
            noise(0.045, { band: 1300 + (i % 2) * 350, bandTo: 650, gain: 0.13, q: 1.6, delay: d });
            tone(280 + (i % 2) * 60, 0.04, { type: 'triangle', gain: 0.07, delay: d });
        });
    },
    /** Hushed back-alley shortcut. */
    alley() {
        noise(0.26, { band: 1200, bandTo: 360, gain: 0.11, q: 1.1 });
        tone(340, 0.2, { type: 'sine', gain: 0.06, slideTo: 210, delay: 0.04 });
    },
    /** River Thames boat crossing. */
    boat() {
        noise(0.3, { band: 600, bandTo: 1400, gain: 0.1, q: 0.9 });
        tone(260, 0.22, { type: 'sine', gain: 0.07, slideTo: 390, delay: 0.06 });
    },
    /** Hidden special move (Murderer at Large). */
    mystery() {
        tone(440, 0.18, { type: 'sine', gain: 0.08, slideTo: 311 });
        noise(0.18, { band: 900, bandTo: 380, gain: 0.08, q: 1.2, delay: 0.04 });
    },
    /** Yellow clue found! Crisp rising brass harmonic. */
    clueFound() {
        tone(659, 0.16, { type: 'triangle', gain: 0.15 });
        tone(880, 0.22, { type: 'triangle', gain: 0.16, delay: 0.09 });
        tone(1319, 0.26, { type: 'sine', gain: 0.09, delay: 0.16 });
    },
    /** Empty search: subtle muted wood tick. */
    clueMiss() {
        tone(310, 0.08, { type: 'triangle', gain: 0.09, slideTo: 240 });
    },
    /** Failed arrest: low tense thud. */
    arrestMiss() {
        tone(220, 0.14, { type: 'sawtooth', gain: 0.08, lowpass: 600, slideTo: 140 });
        tone(155, 0.2, { type: 'triangle', gain: 0.12, slideTo: 110, delay: 0.11 });
    },
    /** Discovery Location revealed (red marker placed). */
    discovery() {
        tone(294, 0.35, { type: 'triangle', gain: 0.15 });
        tone(349, 0.32, { type: 'triangle', gain: 0.13, delay: 0.12 });
        tone(220, 0.45, { type: 'sine', gain: 0.15, delay: 0.22 });
    },
    /** Investigator special ability (police whistle / summon). */
    ability() {
        tone(1175, 0.14, { type: 'sine', gain: 0.09, slideTo: 1397 });
        tone(1397, 0.16, { type: 'sine', gain: 0.08, slideTo: 1245, delay: 0.12 });
    },
    /** Gentle two-note turn cue. */
    turn() {
        tone(784, 0.14, { type: 'triangle', gain: 0.14 });
        tone(1047, 0.22, { type: 'triangle', gain: 0.14, delay: 0.09 });
    },
    /** Victory fanfare. */
    victory() {
        [523, 659, 784, 1047].forEach((f, i) =>
            tone(f, i === 3 ? 0.48 : 0.18, { type: 'triangle', gain: 0.14, delay: i * 0.09 })
        );
    },
    /** Defeat cadence. */
    defeat() {
        [392, 349, 311, 262].forEach((f, i) =>
            tone(f, i === 3 ? 0.5 : 0.2, { type: 'triangle', gain: 0.13, delay: 0.15 + i * 0.16 })
        );
    },
};

export default sfx;
