/**
 * HanabiSound.ts — sound cues for Hanabi, synthesized on the fly.
 *
 * Paper for cards, small bells for clues, a whistle and a soft pop for a shell
 * that goes up, a fizzle for one that doesn't.
 */

import { createSynth } from '../../client/lib/game-kit/synth';

export const synth = createSynth('hb_muted');
const { tone, noise } = synth;

export const sfx = {
    tap() { tone(1300, 0.03, { type: 'square', gain: 0.035 }); },
    /** One bell per card pointed at. */
    clue(n = 1) {
        for (let i = 0; i < Math.min(n, 5); i++) {
            tone(1175 + i * 147, 0.28, { type: 'triangle', gain: 0.13, delay: i * 0.1 });
            tone(2350 + i * 294, 0.14, { gain: 0.04, delay: i * 0.1 });
        }
    },
    /** A shell whistles up and bursts; a bigger burst when it finishes a firework. */
    launch(value = 1, complete = false) {
        tone(520, 0.36, { gain: 0.08, slideTo: 1500 + value * 90 });
        noise(0.36, { band: 900, bandTo: 3000, gain: 0.05, q: 0.8 });
        noise(0.4, { band: 2600, bandTo: 500, gain: complete ? 0.32 : 0.2, q: 0.5, delay: 0.36 });
        tone(150, 0.22, { gain: complete ? 0.3 : 0.18, slideTo: 60, delay: 0.36 });
        const notes = complete ? [1047, 1319, 1568, 2093] : [1047 + value * 70];
        notes.forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: 0.46 + i * 0.09 }));
        if (complete) for (let i = 0; i < 8; i++) noise(0.05, { band: 4200 + (i % 3) * 700, gain: 0.07, delay: 0.6 + i * 0.07 });
    },
    /** A dud: it sputters out. */
    misplay() {
        noise(0.5, { band: 1800, bandTo: 260, gain: 0.2, q: 0.7 });
        tone(330, 0.5, { type: 'sawtooth', gain: 0.07, slideTo: 90, lowpass: 900, delay: 0.1 });
        tone(95, 0.3, { gain: 0.3, slideTo: 50, delay: 0.42 });
    },
    discard() {
        noise(0.2, { band: 2400, bandTo: 700, gain: 0.14, q: 0.8 });
        tone(880, 0.16, { type: 'triangle', gain: 0.07, delay: 0.18 });
    },
    move() { noise(0.12, { band: 1500, bandTo: 2400, gain: 0.08, q: 0.8 }); },
    turn() {
        tone(988, 0.16, { type: 'triangle', gain: 0.18 });
        tone(1319, 0.26, { type: 'triangle', gain: 0.18, delay: 0.1 });
    },
    /** The last card is drawn. */
    lastRound() { [659, 587, 523].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.14, delay: i * 0.16 })); },
    finale(great: boolean) {
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.14, delay: i * 0.1 }));
        [1047, 1319, 1568].forEach(f => tone(f, 0.8, { type: 'triangle', gain: 0.09, delay: 0.42 }));
        for (let i = 0; i < (great ? 6 : 3); i++) {
            noise(0.4, { band: 2400, bandTo: 500, gain: 0.14, q: 0.5, delay: 0.5 + i * 0.35 });
        }
    },
    lose() { [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.2, { type: 'triangle', gain: 0.14, delay: 0.3 + i * 0.2 })); }
};

export default sfx;
