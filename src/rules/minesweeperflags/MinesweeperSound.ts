/**
 * MinesweeperSound.ts — synthesized WebAudio cues for Minesweeper Flags.
 *
 * Tactile clicks for aiming, bright rising chimes for mine flags (pitching up
 * with consecutive streaks), soft woody pops for safe tiles, gentle cascade
 * arpeggio for zero-floodfills, and a warm radar blast for the 5x5 bomb.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('mf_muted');
const { tone, noise } = synth;

export const sfx = {
    /** Faint tactile tick when aiming a tile or toggling a control. */
    tap() {
        tone(1100, 0.03, { type: 'triangle', gain: 0.045 });
    },

    /** Flagging a mine: crisp bright double-chime that climbs slightly on streaks. */
    flag(streak = 1) {
        const step = Math.min(Math.max(streak - 1, 0), 7);
        const base = 587 * Math.pow(1.06, step);
        tone(base, 0.14, { type: 'triangle', gain: 0.17 });
        tone(base * 1.5, 0.24, { type: 'triangle', gain: 0.15, delay: 0.07 });
        tone(base * 2, 0.14, { type: 'sine', gain: 0.06, delay: 0.09 });
    },

    /** Revealing a safe numbered tile or triggering a zero-tile cascade. */
    open(cascade = false) {
        if (cascade) {
            [440, 523, 659, 784].forEach((f, i) => {
                tone(f, 0.12, { type: 'sine', gain: 0.09, delay: i * 0.04 });
            });
            noise(0.14, { band: 1600, bandTo: 2600, gain: 0.06, q: 1.0 });
        } else {
            tone(340, 0.07, { type: 'sine', gain: 0.11, slideTo: 260 });
            noise(0.05, { band: 1200, bandTo: 700, gain: 0.06, q: 1.4 });
        }
    },

    /** 5x5 trailing radar bomb. */
    bomb(minesFound = 0) {
        tone(160, 0.28, { type: 'sine', gain: 0.24, slideTo: 55 });
        noise(0.32, { band: 900, bandTo: 240, gain: 0.2, q: 0.7 });
        for (let i = 0; i < Math.min(minesFound, 5); i++) {
            tone(660 + i * 110, 0.2, { type: 'triangle', gain: 0.13, delay: 0.18 + i * 0.075 });
        }
    },

    /** Standard gentle two-note your-turn chime. */
    turn() {
        tone(880, 0.14, { type: 'triangle', gain: 0.13 });
        tone(1175, 0.22, { type: 'triangle', gain: 0.13, delay: 0.09 });
    },

    /** Victory fanfare. */
    win() {
        [523, 659, 784, 1047].forEach((f, i) => {
            tone(f, i === 3 ? 0.48 : 0.18, { type: 'triangle', gain: 0.15, delay: i * 0.09 });
        });
    },

    /** Soft defeat cadence. */
    lose() {
        [440, 392, 349, 294].forEach((f, i) => {
            tone(f, i === 3 ? 0.44 : 0.16, { type: 'triangle', gain: 0.11, delay: i * 0.11 });
        });
    }
};

export default sfx;
