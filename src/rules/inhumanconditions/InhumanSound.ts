/**
 * InhumanSound.ts — Synthesized bureaucratic audio cues for Inhuman Conditions.
 *
 * Typewriter ticks, dossier paper slides, pen checkmarks, stopwatch chime,
 * desk timer buzzer, heavy rubber-stamp thud, and Violent Robot alarm pulse.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('ic_muted');
const { tone, noise } = synth;

export const sfx = {
    /** Crisp typewriter-key tap. */
    tap() {
        tone(1100, 0.025, { type: 'square', gain: 0.03 });
    },

    /** Paper card slide / dossier flip. */
    paper() {
        noise(0.14, { band: 1600, bandTo: 2600, gain: 0.09, q: 0.9 });
    },

    /** Checking a box on Form VK-82S. */
    check() {
        tone(760, 0.06, { type: 'triangle', gain: 0.11 });
        tone(1140, 0.09, { type: 'triangle', gain: 0.1, delay: 0.045 });
    },

    /** Gentle attention chime when it is your turn to act during Intake or Verdict. */
    turn() {
        tone(880, 0.15, { type: 'triangle', gain: 0.14 });
        tone(1175, 0.24, { type: 'triangle', gain: 0.14, delay: 0.09 });
    },

    /** Mechanical stopwatch click + crisp bell when the 5-minute interview begins. */
    startClock() {
        tone(1400, 0.035, { type: 'square', gain: 0.06 });
        tone(988, 0.32, { type: 'triangle', gain: 0.16, delay: 0.05 });
        tone(1976, 0.18, { type: 'sine', gain: 0.05, delay: 0.05 });
    },

    /** Subtle low warning double-tick as time runs low. */
    tickWarn() {
        tone(620, 0.08, { type: 'triangle', gain: 0.09 });
        tone(620, 0.08, { type: 'triangle', gain: 0.09, delay: 0.14 });
    },

    /** Bureau desk timer buzzer when 0:00 hits. */
    buzzer() {
        tone(440, 0.35, { type: 'sawtooth', gain: 0.11, lowpass: 1400 });
        tone(392, 0.45, { type: 'sawtooth', gain: 0.11, lowpass: 1200, delay: 0.22 });
        noise(0.18, { band: 1200, bandTo: 600, gain: 0.08, delay: 0.05 });
    },

    /** Tactile rubber stamp slamming onto Form VK-82S. */
    stamp() {
        tone(125, 0.14, { type: 'sine', gain: 0.32, slideTo: 48 });
        noise(0.12, { band: 900, bandTo: 300, gain: 0.22, q: 0.7 });
    },

    /** Violent Robot decommission / elimination alarm. */
    kill() {
        tone(220, 0.22, { type: 'sawtooth', gain: 0.16, slideTo: 520, lowpass: 1800 });
        tone(520, 0.26, { type: 'sawtooth', gain: 0.18, slideTo: 140, lowpass: 1400, delay: 0.18 });
        noise(0.28, { band: 1800, bandTo: 400, gain: 0.18, delay: 0.1 });
    },

    /** Clean case win chime. */
    win() {
        [523, 659, 784, 1047].forEach((f, i) => {
            tone(f, i === 3 ? 0.55 : 0.18, { type: 'triangle', gain: 0.13, delay: 0.12 + i * 0.09 });
        });
    },

    /** Case failure / wrongful termination / eliminated. */
    lose() {
        [392, 349, 311, 247].forEach((f, i) => {
            tone(f, i === 3 ? 0.55 : 0.2, { type: 'triangle', gain: 0.13, delay: 0.15 + i * 0.14 });
        });
    },
};

export default sfx;
