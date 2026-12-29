/**
 * SchadenfreudeSound.ts — synthesized WebAudio cues for "Seconds, Please!".
 *
 * Playful dessert-picnic foley with zero audio files: crisp card snaps,
 * rainbow sparkles, bubbling twin-cancel pops, ceramic plate clinks, a gentle
 * your-turn chime, and celebratory / "too full" game-over stings.
 * Safe in Node tests (no-op without AudioContext).
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('sf_muted', 0.52);
const { tone, noise } = synth;

const C5 = 523, E5 = 659, G5 = 784, B5 = 988, C6 = 1047, E6 = 1319;

export const sfx = {
    /** Local card selection tap. */
    tap() {
        tone(1280, 0.032, { type: 'triangle', gain: 0.055, slideTo: 1520 });
    },

    /** Playing a treat card onto the picnic table (extra shimmer for Rainbow). */
    play(isWild = false) {
        noise(0.14, { band: 1100, bandTo: 2600, gain: 0.13, q: 0.9 });
        tone(680, 0.08, { type: 'triangle', gain: 0.1, slideTo: 860 });
        if (isWild) {
            [C6, E6, 1568].forEach((f, i) =>
                tone(f, 0.14, { type: 'sine', gain: 0.09, delay: 0.04 + i * 0.05 })
            );
        }
    },

    /** Trick completes: subtle rising reveal ping as 1st / 2nd badges appear. */
    rank() {
        tone(659, 0.11, { type: 'triangle', gain: 0.11 });
        tone(880, 0.16, { type: 'triangle', gain: 0.11, delay: 0.09 });
    },

    /** Twin treats cancel: bubbly playful pop-pop! */
    twin(pairs = 1) {
        const n = Math.max(1, Math.min(3, pairs));
        for (let i = 0; i < n; i++) {
            const d = i * 0.14;
            tone(420, 0.09, { type: 'sine', gain: 0.17, slideTo: 1180, delay: d });
            noise(0.05, { band: 2600, gain: 0.1, delay: d + 0.05, q: 1.4 });
        }
    },

    /** Taken treats gather onto the winner's plate: warm ceramic/chime clinks. */
    collect(count = 1) {
        const n = Math.max(1, Math.min(4, count));
        for (let i = 0; i < n; i++) {
            tone(1175 + i * 160, 0.13, { type: 'triangle', gain: 0.12, delay: i * 0.07 });
        }
    },

    /** Round scored (nobody busted yet): warm picnic bell chord. */
    roundEnd() {
        [C5, E5, G5].forEach((f, i) =>
            tone(f, 0.24, { type: 'triangle', gain: 0.12, delay: i * 0.08 })
        );
    },

    /** Gentle two-note chime when it becomes your turn. */
    turn() {
        tone(B5, 0.16, { type: 'triangle', gain: 0.16 });
        tone(E6, 0.26, { type: 'triangle', gain: 0.16, delay: 0.1 });
    },

    /** Victory fanfare. */
    win() {
        [C5, E5, G5, C6].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.14, delay: i * 0.09 }));
        [C6, E6, 1568].forEach(f => tone(f, 0.65, { type: 'triangle', gain: 0.1, delay: 0.38 }));
        noise(0.3, { band: 5000, gain: 0.04, delay: 0.4 });
    },

    /** Whimsical descending cadence when someone is "too full" / you didn't win. */
    bust() {
        [440, 392, 349, 262].forEach((f, i) =>
            tone(f, i === 3 ? 0.55 : 0.19, { type: 'triangle', gain: 0.14, delay: i * 0.18 })
        );
    }
};

export default sfx;
