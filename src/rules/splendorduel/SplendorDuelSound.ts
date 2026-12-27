/**
 * SplendorDuelSound.ts — synthesized WebAudio cues for Splendor Duel.
 *
 * No audio files: gem clinks, parchment scrolls, bag rattles, jewel chords,
 * golden royal fanfares and a gentle your-turn chime, all driven through the
 * shared game-kit synth. Safe in Node tests (no-op without AudioContext).
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('sd_muted', 0.52);
const { tone, noise } = synth;

const C5 = 523, D5 = 587, E5 = 659, G5 = 784, A5 = 880, B5 = 988, C6 = 1047, E6 = 1319;

export const sfx = {
    /** Crisp tactile tap on a board cell or button. */
    tap() {
        tone(1380, 0.032, { type: 'triangle', gain: 0.06, slideTo: 1620 });
    },

    /** Crystalline gem clinks when taking 1–3 tokens from the board. */
    takeTokens(count = 1, gavePrivilege = false) {
        const pitches = [1568, 1760, 2093];
        const n = Math.max(1, Math.min(3, count));
        for (let i = 0; i < n; i++) {
            tone(pitches[i], 0.14, { type: 'triangle', gain: 0.14, delay: i * 0.085 });
            tone(pitches[i] * 1.5, 0.07, { type: 'sine', gain: 0.05, delay: i * 0.085 + 0.01 });
        }
        if (gavePrivilege) {
            // Subtle scroll rustle + low amber interval when opponent gains a privilege
            noise(0.14, { band: 1600, bandTo: 900, gain: 0.1, delay: n * 0.085 + 0.04, q: 1.1 });
            tone(440, 0.16, { type: 'triangle', gain: 0.1, slideTo: 370, delay: n * 0.085 + 0.05 });
        }
    },

    /** Spending a privilege scroll: crisp parchment rustle + bright gem pick. */
    privilege() {
        noise(0.15, { band: 1800, bandTo: 3200, gain: 0.12, q: 1.0 });
        tone(1319, 0.15, { type: 'triangle', gain: 0.14, delay: 0.06 });
        tone(1760, 0.18, { type: 'sine', gain: 0.09, delay: 0.12 });
    },

    /** Replenishing the board: tumbling tokens spilling out of the bag. */
    replenish(count = 4) {
        const clicks = Math.max(2, Math.min(6, Math.ceil(count / 2)));
        noise(0.24, { band: 900, bandTo: 2200, gain: 0.12, q: 0.9 });
        for (let i = 0; i < clicks; i++) {
            tone(920 + (i % 4) * 210, 0.08, { type: 'triangle', gain: 0.09, delay: 0.04 + i * 0.055 });
        }
    },

    /** Reserving a card + claiming 1 Gold: warm metallic chime + card slide. */
    reserve() {
        tone(1047, 0.14, { type: 'triangle', gain: 0.16 });
        tone(1568, 0.22, { type: 'sine', gain: 0.12, delay: 0.04 });
        noise(0.18, { band: 1000, bandTo: 2400, gain: 0.11, delay: 0.08, q: 0.9 });
    },

    /** Purchasing a jewel card: rich rising jewel chord scaled to prestige. */
    purchase(points = 0, hasAbility = false) {
        const notes = points >= 3 ? [C5, E5, G5, C6] : points >= 1 ? [E5, G5, C6] : [G5, B5];
        notes.forEach((f, i) => {
            tone(f, 0.18, { type: 'triangle', gain: 0.13, delay: i * 0.065 });
        });
        if (hasAbility) {
            tone(E6, 0.22, { type: 'sine', gain: 0.11, delay: notes.length * 0.065 + 0.03 });
        }
    },

    /** Stealing a token from opponent: sneaky quick slide. */
    steal() {
        tone(620, 0.11, { type: 'triangle', gain: 0.14, slideTo: 420 });
        tone(520, 0.15, { type: 'triangle', gain: 0.14, slideTo: 880, delay: 0.09 });
    },

    /** Claiming a Royal card: regal golden arpeggio. */
    royal() {
        [D5, G5, B5, D5 * 2].forEach((f, i) => {
            tone(f, i === 3 ? 0.36 : 0.16, { type: 'triangle', gain: 0.14, delay: i * 0.075 });
        });
    },

    /** Discarding excess tokens back into the bag. */
    discard(count = 1) {
        const n = Math.max(1, Math.min(4, count));
        for (let i = 0; i < n; i++) {
            tone(560 - i * 55, 0.1, { type: 'triangle', gain: 0.11, slideTo: 320, delay: i * 0.07 });
        }
    },

    /** Extra turn sparkle. */
    extraTurn() {
        tone(C6, 0.14, { type: 'triangle', gain: 0.13 });
        tone(E6, 0.24, { type: 'triangle', gain: 0.13, delay: 0.09 });
    },

    /** Gentle two-note chime when it becomes your turn. */
    turn() {
        tone(B5, 0.16, { type: 'triangle', gain: 0.16 });
        tone(E6, 0.26, { type: 'triangle', gain: 0.16, delay: 0.1 });
    },

    /** Invalid tap / blocked action. */
    nope() {
        tone(210, 0.14, { type: 'triangle', gain: 0.1, slideTo: 150 });
    },

    /** Victory fanfare. */
    win() {
        [C5, E5, G5, C6].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.14, delay: i * 0.09 }));
        [C6, E6, 1568].forEach(f => tone(f, 0.65, { type: 'triangle', gain: 0.1, delay: 0.38 }));
        noise(0.32, { band: 4800, gain: 0.04, delay: 0.4 });
    },

    /** Gentle defeat cadence. */
    lose() {
        [392, 370, 349, 294].forEach((f, i) =>
            tone(f, i === 3 ? 0.55 : 0.2, { type: 'triangle', gain: 0.13, delay: i * 0.2 })
        );
    }
};

export default sfx;
