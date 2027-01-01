/**
 * MinesweeperAssets.ts — flat pastel palette and vector icon set for Minesweeper Flags.
 *
 * Strong, unmistakable geometric silhouettes in 0–100 viewBox:
 * - Two distinct flag styles (`flag_pennant` for seat 1, `flag_swallowtail` for seat 2)
 *   so ownership is distinguishable in greyscale as well as by lobby colour.
 * - Bold 8-horn naval sea mine (`mine`) for remaining mine counter, rules, and game-over reveal.
 * - Clean UI icons (`bomb`, `target`, `streak`, `trophy`, `assist`, `zoom_in`, `zoom_out`, `zoom_fit`, etc.).
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, makeIcon, path } from '../../client/lib/card-renderer/authoring';

export const MF_PALETTE = {
    ink: '#2d3340',
    muted: '#6c7585',
    line: '#e5dfd5',
    panel: '#ffffff',
    ground: '#f6f3ed',
    soft: '#eeeae2',
    house: '#4b6b8a',
    houseDark: '#3b5670',
    mineFill: '#f9d5d1',
    mineInk: '#8b2622',
    mineDeep: '#c84b44',
    amber: '#e6a23c',
    mint: '#3d9970'
};

export interface PlayerPastelTone {
    accent: string;
    /** Soft pastel tile background for flagged mines. */
    fill: string;
    /** Very light tint for badges / soft surfaces. */
    subtle: string;
    /** Medium border tone. */
    border: string;
    /** Deep saturated ink of the same hue for glyphs and text on `fill`. */
    ink: string;
}

function parseHex(hex: string): [number, number, number] {
    const clean = (hex || '#4b6b8a').replace('#', '').trim();
    const full = clean.length === 3
        ? clean.split('').map(c => c + c).join('')
        : (clean.length === 6 ? clean : '4b6b8a');
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return [isNaN(r) ? 75 : r, isNaN(g) ? 107 : g, isNaN(b) ? 138 : b];
}

function toHex(r: number, g: number, b: number): string {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
    return toHex(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t
    );
}

/**
 * Derive a harmonious flat pastel family from any lobby accent hex.
 * Ensures high contrast for flags and text even when a player picks a bright accent like yellow/cyan.
 */
export function pastelTone(hex: string): PlayerPastelTone {
    const rgb = parseHex(hex);
    const white: [number, number, number] = [255, 255, 255];
    const dark: [number, number, number] = [30, 34, 46];
    const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    // Darken bright accents more aggressively so the flag glyph stays crisp on its pastel fill
    const inkMix = luma > 165 ? 0.58 : (luma > 125 ? 0.36 : 0.16);
    return {
        accent: toHex(rgb[0], rgb[1], rgb[2]),
        fill: mixRgb(rgb, white, 0.78),
        subtle: mixRgb(rgb, white, 0.9),
        border: mixRgb(rgb, white, 0.38),
        ink: mixRgb(rgb, dark, inkMix)
    };
}

/** Icon id for a seat's distinct flag shape (colour + shape for greyscale accessibility). */
export function seatFlagIcon(seatIndex: number): string {
    return seatIndex === 1 ? 'flag_swallowtail' : 'flag_pennant';
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const P = 'primary';
const B = 'background';

const radial = (
    count: number,
    cx: number,
    cy: number,
    r: number,
    fn: (x: number, y: number, deg: number, i: number) => IconLayer
): IconLayer[] =>
    Array.from({ length: count }, (_, i) => {
        const deg = (360 / count) * i;
        const rad = (deg * Math.PI) / 180;
        return fn(cx + r * Math.sin(rad), cy - r * Math.cos(rad), deg, i);
    });

// ---------------------------------------------------------------------------
// Icon definitions
// ---------------------------------------------------------------------------

const ICONS_RAW: Record<string, IconLayer[]> = {
    /** Hero / general flag: sturdy pole, finial, plinth base, bold pennant. */
    flag: [
        dot(25, 14, 5.5, P),
        box(25, 50, 9.5, 70, P),
        path('M 12 88 C 12 82 17 79 25 79 C 33 79 38 82 38 88 L 40 91 L 10 91 Z', P),
        path('M 29 14 L 89 33 L 29 55 Z', P)
    ],

    /** Seat 0 flag: bold pointed triangular pennant with crisp negative-space chevron notch. */
    flag_pennant: [
        dot(24, 14, 5.5, P),
        box(24, 50, 9.5, 70, P),
        path('M 11 89 C 11 83 16 79 24 79 C 32 79 37 83 37 89 L 39 92 L 9 92 Z', P),
        path('M 28 13 L 90 34 L 28 56 Z', P),
        dot(44, 34.5, 5.5, B)
    ],

    /** Seat 1 flag: bold notched swallowtail banner — distinct silhouette in greyscale! */
    flag_swallowtail: [
        dot(24, 14, 5.5, P),
        box(24, 50, 9.5, 70, P),
        path('M 11 89 C 11 83 16 79 24 79 C 32 79 37 83 37 89 L 39 92 L 9 92 Z', P),
        path('M 28 15 L 89 15 L 72 35 L 89 55 L 28 55 Z', P),
        box(44, 35, 11, 11, B)
    ],

    /** Strong geometric naval sea mine: solid sphere, 8 bold horns, crisp crescent glint. */
    mine: [
        ...radial(8, 50, 50, 35, (x, y, deg) => box(x, y, 10, 18, P, deg)),
        ...radial(8, 50, 50, 44, (x, y) => dot(x, y, 5, P)),
        dot(50, 50, 29, P),
        path('M 33 49 C 33 38 40 32 50 31 L 51 37 C 44 38 39 42 39 49 Z', B),
        dot(57, 56, 5.5, B)
    ],

    /** Optional 5x5 trailing radar bomb: round charge with lit fuse and starburst spark. */
    bomb: [
        dot(42, 60, 29, P),
        box(60, 36, 18, 13, P, 45),
        path('M 61 29 C 68 17 78 16 84 21 L 79 27 C 75 24 70 25 67 33 Z', P),
        path('M 84 5 L 88 18 L 99 22 L 88 26 L 84 39 L 80 26 L 69 22 L 80 18 Z', P),
        path('M 25 60 C 25 50 32 43 41 42 L 42 48 C 35 49 31 54 31 60 Z', B)
    ],

    /** Crosshair reticle for Aim & Confirm mode (solid ring via knockout). */
    target: [
        dot(50, 50, 36, P),
        dot(50, 50, 26, B),
        box(50, 12, 9, 20, P),
        box(50, 88, 9, 20, P),
        box(12, 50, 20, 9, P),
        box(88, 50, 20, 9, P),
        dot(50, 50, 10, P)
    ],

    /** Consecutive mine streak bolt. */
    streak: [
        path('M 58 6 L 20 54 L 47 54 L 38 94 L 80 44 L 53 44 Z', P)
    ],

    /** Victory trophy cup with solid knockout handles and seamless stem. */
    trophy: [
        dot(24, 34, 16, P),
        dot(24, 34, 8, B),
        dot(76, 34, 16, P),
        dot(76, 34, 8, B),
        path('M 25 14 L 75 14 L 71 46 C 69 60 60 68 50 68 C 40 68 31 60 29 46 Z', P),
        box(50, 74, 15, 22, P),
        path('M 28 82 L 72 82 L 76 92 L 24 92 Z', P),
        path('M 50 24 L 54 34 L 64 35 L 56 42 L 58 52 L 50 47 L 42 52 L 44 42 L 36 35 L 46 34 Z', B)
    ],

    /** Safe-tile assist eye. */
    assist: [
        path('M 6 50 C 20 22 36 18 50 18 C 64 18 80 22 94 50 C 80 78 64 82 50 82 C 36 82 20 78 6 50 Z', P),
        dot(50, 50, 20, B),
        dot(50, 50, 11, P)
    ],

    /** Quick-tap vs Safe-tap finger/spark indicator. */
    quick: [
        path('M 56 8 L 22 54 L 48 54 L 42 92 L 78 46 L 52 46 Z', P)
    ],

    /** Zoom in (magnifying glass with solid ring knockout). */
    zoom_in: [
        box(74, 74, 13, 36, P, -45),
        dot(42, 42, 32, P),
        dot(42, 42, 22, B),
        box(42, 42, 28, 8, P),
        box(42, 42, 8, 28, P)
    ],

    /** Zoom out (magnifying glass with solid ring knockout). */
    zoom_out: [
        box(74, 74, 13, 36, P, -45),
        dot(42, 42, 32, P),
        dot(42, 42, 22, B),
        box(42, 42, 28, 8, P)
    ],

    /** Fit board to viewport. */
    zoom_fit: [
        path('M 12 36 L 12 12 L 36 12 L 36 22 L 22 22 L 22 36 Z', P),
        path('M 64 12 L 88 12 L 88 36 L 78 36 L 78 22 L 64 22 Z', P),
        path('M 12 64 L 22 64 L 22 78 L 36 78 L 36 88 L 12 88 Z', P),
        path('M 78 64 L 88 64 L 88 88 L 64 88 L 64 78 L 78 78 Z', P),
        box(50, 50, 22, 22, P)
    ],

    /** Check mark. */
    check: [
        path('M 14 52 L 28 38 L 44 54 L 76 20 L 88 32 L 44 80 Z', P)
    ],

    /** Cross mark. */
    cross: [
        box(50, 50, 14, 78, P, 45),
        box(50, 50, 14, 78, P, -45)
    ],

    /** Stats bar chart. */
    chart: [
        box(22, 66, 16, 44, P),
        box(50, 50, 16, 76, P),
        box(78, 36, 16, 75, P),
        box(50, 91, 84, 7, P)
    ],

    /** Safe / empty tile ring indicator. */
    safe: [
        dot(50, 50, 34, P),
        dot(50, 50, 22, B),
        dot(50, 50, 10, P)
    ]
};

export const MF_ICONS: Record<string, IconObject> = {};
Object.keys(ICONS_RAW).forEach(id => {
    MF_ICONS[id] = makeIcon(id, ICONS_RAW[id]);
});
