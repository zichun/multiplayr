/**
 * HanabiAssets.ts — palette and vector icon set for Hanabi.
 *
 * Six firework shells, each with its own silhouette so colour is never the only
 * signal: peony (red), star (yellow), palm (green), diamond (blue), crossette
 * (white) and pinwheel (multicolour). Suits are soft pastels with a dark ink of
 * the same hue for numerals and a stronger tone for the glyph.
 *
 * UI icons use the palette key 'primary' (takes the text colour) and
 * 'background' for knock-outs.
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, line, makeIcon, oval, path } from '../../client/lib/card-renderer/authoring';
import { Color } from './HanabiGameState';

export const INK = '#3c3654';

export interface SuitTone {
    /** Pastel card fill. */
    fill: string;
    /** Glyph tone. */
    deep: string;
    /** Numerals and text on the fill. */
    ink: string;
}

export const SUITS: Record<Color, SuitTone> = {
    red: { fill: '#f6b9b3', deep: '#cf4f45', ink: '#7d2720' },
    yellow: { fill: '#fae3a0', deep: '#c78f09', ink: '#6a4d00' },
    green: { fill: '#b8e2c3', deep: '#2f8f5b', ink: '#1c5636' },
    blue: { fill: '#b7d8f5', deep: '#3382c8', ink: '#1d4a77' },
    white: { fill: '#f7f4ee', deep: '#8f88a0', ink: '#565064' },
    rainbow: { fill: '#eadcf7', deep: '#8657c0', ink: '#4c3472' },
};

// ---------------------------------------------------------------------------
// Shells
// ---------------------------------------------------------------------------

const around = (n: number, r: number, fn: (x: number, y: number, deg: number, i: number) => IconLayer): IconLayer[] =>
    Array.from({ length: n }, (_, i) => {
        const deg = (360 / n) * i;
        const a = deg * Math.PI / 180;
        return fn(50 + r * Math.sin(a), 50 - r * Math.cos(a), deg, i);
    });

/** A leaf from (50, 88), leaning `deg` from upright. */
const leaf = (deg: number, len: number, w: number, fill: string): IconLayer => {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
    const at = (along: number, off: number) =>
        `${(50 + along * s + off * c).toFixed(1)} ${(88 - along * c + off * s).toFixed(1)}`;
    return path(`M ${at(0, 0)} C ${at(len * 0.25, -w)} ${at(len * 0.75, -w)} ${at(len, 0)} C ${at(len * 0.75, w)} ${at(len * 0.25, w)} ${at(0, 0)} Z`, fill);
};

type Shell = (g: string, k: string) => IconLayer[];

const SHELLS: Record<Color, Shell> = {
    red: (g, k) => [...around(8, 30, (x, y) => dot(x, y, 15, g)), dot(50, 50, 26, g), dot(50, 50, 11, k)],
    yellow: (g) => [path('M 50 5 L 62.5 35 L 95 37.5 L 70 58.5 L 78 90 L 50 72.5 L 22 90 L 30 58.5 L 5 37.5 L 37.5 35 Z', g)],
    green: (g) => [leaf(-50, 62, 21, g), leaf(50, 62, 21, g), leaf(0, 80, 21, g)],
    blue: (g, k) => [path('M 50 4 L 89 50 L 50 96 L 11 50 Z', g), path('M 50 30 L 67 50 L 50 70 L 33 50 Z', k)],
    white: (g) => [
        box(50, 50, 13, 76, g), box(50, 50, 13, 76, g, 60), box(50, 50, 13, 76, g, 120),
        ...around(6, 38, (x, y) => dot(x, y, 10.5, g)), dot(50, 50, 16, g)
    ],
    rainbow: (_g, k) => {
        const tones = [SUITS.red.deep, '#e0a21a', SUITS.green.deep, SUITS.blue.deep, '#8657c0', '#d2669a'];
        return [...around(6, 27, (x, y, deg, i) => oval(x, y, 12, 21, tones[i], deg)), dot(50, 50, 9, k)];
    },
};

// ---------------------------------------------------------------------------
// UI glyphs
// ---------------------------------------------------------------------------

const P = 'primary', B = 'background';

const UI: Record<string, IconLayer[]> = {
    /** A clue: something said. */
    clue: [
        path('M 22 14 L 78 14 C 88 14 94 20 94 30 L 94 54 C 94 64 88 70 78 70 L 52 70 L 30 90 L 32 70 L 22 70 C 12 70 6 64 6 54 L 6 30 C 6 20 12 14 22 14 Z', P),
        path('M 50 24 L 55 37 L 68 42 L 55 47 L 50 60 L 45 47 L 32 42 L 45 37 Z', B)
    ],
    /** A fuse: a round shell with its fuse lit. */
    fuse: [
        dot(42, 62, 32, P), box(62, 34, 20, 16, P, 45),
        line('M 66 30 C 72 18 82 20 84 26', P, 6),
        path('M 84 10 L 88 20 L 98 24 L 88 28 L 84 38 L 80 28 L 70 24 L 80 20 Z', P),
        path('M 24 62 C 24 52 31 45 40 44 L 41 50 C 34 51 30 56 30 62 Z', B)
    ],
    deck: [box(58, 46, 52, 70, P), path('M 14 18 L 66 18 L 66 92 L 14 92 Z', B), path('M 18 22 L 62 22 L 62 88 L 18 88 Z', P)],
    /** The score: a burst. */
    burst: [
        ...around(8, 33, (x, y, deg) => oval(x, y, 5.5, 13, P, deg)), dot(50, 50, 13, P)
    ],
    /** Play a card: launch it. */
    play: [path('M 50 6 C 66 18 72 36 70 58 L 82 72 L 80 84 L 64 76 L 36 76 L 20 84 L 18 72 L 30 58 C 28 36 34 18 50 6 Z', P), dot(50, 42, 9, B), path('M 42 80 L 58 80 L 50 98 Z', P)],
    discard: [path('M 10 56 L 28 56 L 34 70 L 66 70 L 72 56 L 90 56 L 90 92 L 10 92 Z', P), path('M 42 8 L 58 8 L 58 34 L 72 34 L 50 58 L 28 34 L 42 34 Z', P)],
    left: [path('M 64 14 L 76 26 L 50 50 L 76 74 L 64 86 L 26 50 Z', P)],
    right: [path('M 36 14 L 24 26 L 50 50 L 24 74 L 36 86 L 74 50 Z', P)],
    check: [path('M 12 52 L 26 38 L 42 54 L 76 18 L 90 32 L 42 82 Z', P)],
    cross: [box(50, 50, 16, 88, P, 45), box(50, 50, 16, 88, P, -45)],
    swap: [path('M 8 36 L 34 12 L 34 28 L 80 28 L 80 44 L 34 44 L 34 60 Z', P), path('M 92 68 L 66 44 L 66 60 L 20 60 L 20 76 L 66 76 L 66 92 Z', P)],
    hourglass: [path('M 20 8 L 80 8 L 80 20 L 74 20 C 74 36 62 44 57 50 C 62 56 74 64 74 80 L 80 80 L 80 92 L 20 92 L 20 80 L 26 80 C 26 64 38 56 43 50 C 38 44 26 36 26 20 L 20 20 Z', P), path('M 36 22 L 64 22 C 62 32 54 38 50 43 C 46 38 38 32 36 22 Z', B)],
    /** The far side of a card. */
    spark: [path('M 50 12 L 57 43 L 88 50 L 57 57 L 50 88 L 43 57 L 12 50 L 43 43 Z', P)],
    eye: [path('M 4 50 C 20 22 38 16 50 16 C 62 16 80 22 96 50 C 80 78 62 84 50 84 C 38 84 20 78 4 50 Z', P), dot(50, 50, 20, B), dot(50, 50, 11, P)],
};

export const HB_ICONS: Record<string, IconObject> = {};
(Object.keys(SHELLS) as Color[]).forEach(c => {
    HB_ICONS[`suit_${c}`] = makeIcon(`suit_${c}`, SHELLS[c](SUITS[c].deep, SUITS[c].fill));
});
Object.keys(UI).forEach(id => { HB_ICONS[id] = makeIcon(id, UI[id]); });
