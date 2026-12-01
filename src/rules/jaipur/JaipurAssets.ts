/**
 * JaipurAssets.ts — flat-vector iconography, palettes and card builders for Jaipur.
 *
 * Design language (DESIGN_GUIDE §10): one geometric glyph per ware, rendered
 * three ways so every surface speaks the same vocabulary:
 *   - art_<type>  : light glyph with ware-coloured knockouts (card faces)
 *   - coin_<type> : solid ware-coloured disc with the glyph knocked out
 *                   (token ladders, prices, the move ticker, the score sheet)
 *   - card_back   : the shared face-down emblem
 * Wares take six well-separated hues; camels are the one teal card, because
 * they are not goods. Money is always the gold rupee, a round is always the seal.
 *
 * Everything is authored in the card-renderer 0–100 `IconObject` DSL using
 * painter's-order layering only (no boolean masks).
 */

import { CardDefinition, Palette, IconObject, IconLayer, PrimitiveShape } from '../../client/lib/card-renderer/types';
import { CardType, GOODS } from './JaipurGameState';

// ---------------------------------------------------------------------------
// shorthand (same helpers as Cockroach Poker / Critter Kitchen)
// ---------------------------------------------------------------------------

type Extra = Partial<Pick<PrimitiveShape, 'stroke' | 'strokeWidth' | 'opacity' | 'customPath'>>;
let uid = 0;

/** Rotated primitives with unequal scale would shear in the engine; emit exact paths instead. */
function rotPath(type: PrimitiveShape['type'], x: number, y: number, sx: number, sy: number, rot: number): string | null {
    const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const tf = (px: number, py: number) => {
        const X = px * sx, Y = py * sy;
        return `${(x + X * c - Y * s).toFixed(2)} ${(y + X * s + Y * c).toFixed(2)}`;
    };
    if (type === 'rectangle') return `M ${tf(-25, -25)} L ${tf(25, -25)} L ${tf(25, 25)} L ${tf(-25, 25)} Z`;
    if (type === 'triangle') return `M ${tf(0, -25)} L ${tf(25, 22)} L ${tf(-25, 22)} Z`;
    if (type === 'circle') {
        const k = 0.5523 * 25;
        return `M ${tf(25, 0)} C ${tf(25, k)} ${tf(k, 25)} ${tf(0, 25)} C ${tf(-k, 25)} ${tf(-25, k)} ${tf(-25, 0)} ` +
            `C ${tf(-25, -k)} ${tf(-k, -25)} ${tf(0, -25)} C ${tf(k, -25)} ${tf(25, -k)} ${tf(25, 0)} Z`;
    }
    return null;
}
const L = (
    type: PrimitiveShape['type'], x: number, y: number, sx: number, sy: number,
    fill: string, rot = 0, extra: Extra = {}
): IconLayer => {
    if (rot % 360 !== 0 && sx !== sy) {
        const d = rotPath(type, x, y, sx, sy, rot);
        if (d) return { id: `l${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill, customPath: d, ...extra };
    }
    return { id: `l${uid++}`, type, x, y, scaleX: sx, scaleY: sy, rotation: rot, fill, ...extra };
};
const P = (path: string, fill: string, extra: Extra = {}): IconLayer =>
    ({ id: `p${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill, customPath: path, ...extra });
const SP = (path: string, stroke: string, w: number): IconLayer =>
    ({ id: `s${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill: 'none', stroke, strokeWidth: w, customPath: path });
const icon = (id: string, layers: IconLayer[]): IconObject => ({ id, name: id, layers });
const disc = (color: string, s = 1.9): IconLayer => L('circle', 50, 50, s, s, color);

// ===========================================================================
// colours
// ===========================================================================

export const INK = '#3a2a33';
export const WHITE = '#ffffff';
export const GOLD = '#f0b429';
export const GOLD_INK = '#5c3d00';
export const PLUM = '#7c2f4f';

export const TYPES: CardType[] = [...GOODS, 'camels'];

export const TYPE_COLORS: Record<CardType, string> = {
    diamonds: '#2f8fd0',
    gold: '#e9ab23',
    silver: '#7f8c9c',
    cloth: '#8c50c4',
    spice: '#d8452f',
    leather: '#94592f',
    camels: '#2a9d8a'
};

/** Glyph ink on the ware's own colour: white everywhere but gold, where it would wash out. */
export const TYPE_INK: Record<CardType, string> = {
    diamonds: WHITE,
    gold: GOLD_INK,
    silver: WHITE,
    cloth: WHITE,
    spice: WHITE,
    leather: WHITE,
    camels: '#fff3d9'
};

export const TYPE_LABELS: Record<CardType, string> = {
    diamonds: 'Diamond',
    gold: 'Gold',
    silver: 'Silver',
    cloth: 'Cloth',
    spice: 'Spice',
    leather: 'Leather',
    camels: 'Camel'
};

/** "3 diamonds", "1 diamond", "4 cloth". */
export function countLabel(type: CardType, n: number): string {
    const base = TYPE_LABELS[type].toLowerCase();
    return `${n} ${base}${n !== 1 && (type === 'diamonds' || type === 'camels') ? 's' : ''}`;
}

// ===========================================================================
// ware glyphs — `g` is the silhouette fill, `k` the knockout fill
// ===========================================================================

type Glyph = (g: string, k: string) => IconLayer[];

const diamonds: Glyph = (g, k) => [
    P('M 31 26 L 69 26 L 86 46 L 50 84 L 14 46 Z', g),
    SP('M 14 46 L 86 46', k, 2.6),
    SP('M 31 26 L 38 46 L 50 84 L 62 46 L 69 26', k, 2.6),
    SP('M 38 46 L 50 26 L 62 46', k, 2.6)
];

const gold: Glyph = (g, k) => [
    P('M 12 76 L 19 55 L 42 55 L 49 76 Z', g),
    P('M 51 76 L 58 55 L 81 55 L 88 76 Z', g),
    P('M 31 51 L 38 30 L 62 30 L 69 51 Z', g),
    SP('M 41 37 L 59 37', k, 3),
    SP('M 22 62 L 39 62', k, 3),
    SP('M 61 62 L 78 62', k, 3)
];

const silver: Glyph = (g, k) => [
    P('M 27 20 L 73 20 C 74 42 66 55 55 58 L 55 69 C 62 70 68 74 69 80 L 31 80 C 32 74 38 70 45 69 L 45 58 ' +
        'C 34 55 26 42 27 20 Z', g),
    SP('M 29.5 32 L 70.5 32', k, 3),
    L('rectangle', 50, 43, 0.17, 0.17, k, 45),
    SP('M 45 63 L 55 63', k, 2.6)
];

const cloth: Glyph = (g, k) => [
    P('M 32 34 L 80 34 L 80 80 L 72 74 L 64 80 L 56 74 L 48 80 L 40 74 L 32 80 Z', g),
    P('M 28 18 L 76 18 C 84 18 84 40 76 40 L 28 40 Z', g),
    L('circle', 28, 29, 0.44, 0.44, g),
    L('circle', 28, 29, 0.29, 0.29, k),
    L('circle', 28, 29, 0.13, 0.13, g),
    SP('M 40 41.5 L 80 41.5', k, 2.6),
    SP('M 34 52 L 79 52', k, 3),
    L('rectangle', 45, 62, 0.13, 0.13, k, 45),
    L('rectangle', 56, 62, 0.13, 0.13, k, 45),
    L('rectangle', 67, 62, 0.13, 0.13, k, 45)
];

const spice: Glyph = (g, k) => [
    SP('M 37 34 C 38 26 34 20 26 18', g, 5.5),
    P('M 26 36 C 30 29 45 29 50 37 C 54 46 54 62 84 68 C 74 82 50 84 36 70 C 26 60 22 46 26 36 Z', g),
    P('M 25 39 C 30 31 46 31 51 40 C 46 44 43 39 38 42 C 34 45 30 40 25 39 Z', k),
    SP('M 37 52 C 39 62 46 69 57 72', k, 3)
];

const leather: Glyph = (g, k) => [
    L('circle', 50, 31, 0.82, 0.82, 'none', 0, { stroke: g, strokeWidth: 5.5 / 0.82 }),
    P('M 24 36 L 76 36 C 81 36 83 39 84 44 L 87 74 C 87 79 85 82 80 82 L 20 82 C 15 82 13 79 13 74 L 16 44 ' +
        'C 17 39 19 36 24 36 Z', g),
    SP('M 16 46 C 24 62 40 62 50 62 C 60 62 76 62 84 46', k, 3),
    L('rectangle', 50, 62, 0.3, 0.34, k),
    L('rectangle', 50, 62, 0.14, 0.18, g)
];

const camels: Glyph = (g, k) => [
    SP('M 17 52 C 12 56 12 62 13 68', g, 3),
    L('rectangle', 32, 70, 0.12, 0.5, g),
    L('rectangle', 57, 70, 0.12, 0.5, g),
    P('M 19 83 L 20 62 C 15 58 15 49 22 46 C 31 43 32 27 44 27 C 55 27 56 42 62 46 C 68 48 70 43 70 36 L 70 27 ' +
        'C 70 20 75 17 80 18 L 91 23 C 94 25 94 29 91 30 L 81 32 C 81 46 80 55 70 62 L 70 83 L 63 83 L 62 64 ' +
        'L 28 64 L 26 83 Z', g),
    L('triangle', 74, 17, 0.1, 0.16, g, -16),
    L('circle', 81, 23.5, 0.07, 0.07, k),
    P('M 34 34 C 40 28 48 28 54 36 L 57 54 L 31 54 Z', k),
    P('M 37 37 C 41 33 47 33 51.5 38 L 53.5 50 L 34.5 50 Z', g),
    L('rectangle', 44, 43, 0.15, 0.15, k, 45)
];

export const GLYPHS: Record<CardType, Glyph> = { diamonds, gold, silver, cloth, spice, leather, camels };

// ===========================================================================
// money, seals & UI glyphs (UI ones follow palette `primary`)
// ===========================================================================

function ring(n: number, cx: number, cy: number, r: number, s: number, color: string): IconLayer[] {
    return Array.from({ length: n }, (_, i) => {
        const a = i / n * Math.PI * 2;
        return L('circle', cx + Math.cos(a) * r, cy + Math.sin(a) * r, s, s, color);
    });
}

function star(cx: number, cy: number, r: number, inner = 0.42, points = 5): string {
    const pts: string[] = [];
    for (let i = 0; i < points * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / points;
        const rr = i % 2 ? r * inner : r;
        pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`);
    }
    return `M ${pts.join(' L ')} Z`;
}

const UI_ICONS: Record<string, IconObject> = {
    check: icon('check', [SP('M 24 52 L 42 70 L 78 32', 'primary', 11)]),
    cross: icon('cross', [SP('M 28 28 L 72 72', 'primary', 11), SP('M 72 28 L 28 72', 'primary', 11)]),
    hand: icon('hand', [
        L('rectangle', 38, 52, 0.62, 0.86, 'primary', -14),
        L('rectangle', 50, 48, 0.62, 0.86, 'background', 0),
        L('rectangle', 50, 48, 0.54, 0.78, 'primary', 0),
        L('rectangle', 62, 52, 0.62, 0.86, 'background', 14),
        L('rectangle', 62, 52, 0.54, 0.78, 'primary', 14)
    ]),
    deck: icon('deck', [
        L('rectangle', 58, 58, 0.86, 1.1, 'primary', 0, { opacity: 0.45 }),
        L('rectangle', 46, 46, 0.98, 1.22, 'background'),
        L('rectangle', 45, 45, 0.86, 1.1, 'primary')
    ]),
    swap: icon('swap', [
        L('rectangle', 43, 34, 1.04, 0.2, 'primary'),
        L('triangle', 76, 34, 0.52, 0.52, 'primary', 90),
        L('rectangle', 57, 66, 1.04, 0.2, 'primary'),
        L('triangle', 24, 66, 0.52, 0.52, 'primary', -90)
    ]),
    take: icon('take', [
        L('rectangle', 50, 36, 0.24, 0.84, 'primary'),
        L('triangle', 50, 62, 0.66, 0.54, 'primary', 180),
        L('rectangle', 50, 84, 1.3, 0.18, 'primary')
    ]),
    hourglass: icon('hourglass', [
        P('M 28 18 L 72 18 L 72 26 C 72 38 60 44 55 50 C 60 56 72 62 72 74 L 72 82 L 28 82 L 28 74 C 28 62 40 56 45 50 ' +
            'C 40 44 28 38 28 26 Z', 'primary'),
        P('M 36 26 L 64 26 C 63 33 55 38 50 43 C 45 38 37 33 36 26 Z', 'background'),
        P('M 36 74 C 38 68 46 66 50 60 C 54 66 62 68 64 74 Z', 'background')
    ]),
    bonus: icon('bonus', [P(star(50, 52, 42), 'primary')])
};

// ===========================================================================
// icon map
// ===========================================================================

export const JP_ICONS: Record<string, IconObject> = { ...UI_ICONS };

for (const t of TYPES) {
    const col = TYPE_COLORS[t];
    JP_ICONS[`art_${t}`] = icon(`art_${t}`, GLYPHS[t](TYPE_INK[t], col));
    JP_ICONS[`coin_${t}`] = icon(`coin_${t}`, [disc(col), ...shrink(GLYPHS[t](TYPE_INK[t], col), 0.74)]);
}

JP_ICONS.rupee = icon('rupee', [
    disc('#d1931a'),
    disc(GOLD, 1.72),
    SP('M 33 31 L 67 31', GOLD_INK, 6),
    SP('M 33 44 L 67 44', GOLD_INK, 6),
    SP('M 34 31 C 64 29 64 58 35 56 L 59 77', GOLD_INK, 6)
]);

JP_ICONS.seal = icon('seal', [
    P('M 34 60 L 26 97 L 40 89 L 48 97 L 52 66 Z', '#a3341f'),
    P('M 66 60 L 74 97 L 60 89 L 52 97 L 48 66 Z', '#a3341f'),
    ...ring(14, 50, 42, 33, 0.36, '#d8452f'),
    L('circle', 50, 42, 1.42, 1.42, '#d8452f'),
    L('circle', 50, 42, 1.12, 1.12, GOLD),
    P(star(50, 43, 21), '#a3341f')
]);

JP_ICONS.seal_empty = icon('seal_empty', [
    ...ring(14, 50, 42, 33, 0.36, '#dfcfc3'),
    L('circle', 50, 42, 1.42, 1.42, '#dfcfc3'),
    L('circle', 50, 42, 1.12, 1.12, '#efe4da')
]);

// The shared card back: a plum field with an eight-petal rosette.
JP_ICONS.card_back = icon('card_back', [
    L('circle', 50, 50, 1.66, 1.66, 'none', 0, { stroke: '#a45274', strokeWidth: 3 / 1.66 }),
    ...ring(8, 50, 50, 22, 0.52, '#a45274'),
    L('circle', 50, 50, 0.94, 0.94, GOLD),
    P(star(50, 50, 20, 0.5, 8), PLUM)
]);

/** Scale a glyph's layers about the icon centre so it sits inside a coin with a comfortable margin. */
function shrink(layers: IconLayer[], f: number): IconLayer[] {
    return layers.map(l => {
        if (l.type === 'ref' || l.type === 'boolean') return l;
        const s = l as PrimitiveShape;
        if (s.type === 'bezier' && s.customPath) {
            return {
                ...s,
                customPath: scalePath(s.customPath, f),
                strokeWidth: s.strokeWidth ? s.strokeWidth * f : s.strokeWidth
            };
        }
        return {
            ...s,
            x: 50 + (s.x - 50) * f,
            y: 50 + (s.y - 50) * f,
            scaleX: (s.scaleX ?? 1) * f,
            scaleY: (s.scaleY ?? 1) * f
        };
    });
}
function scalePath(d: string, f: number): string {
    let axis = 0;
    return d.replace(/[A-Za-z]|-?\d*\.?\d+/g, tok => {
        if (/^[A-Za-z]$/.test(tok)) { axis = 0; return tok; }
        const v = parseFloat(tok);
        const out = 50 + (v - 50) * f;
        axis = 1 - axis;
        return out.toFixed(2);
    });
}

// ===========================================================================
// palettes & card definitions
// ===========================================================================

function typePalette(t: CardType): Palette {
    const col = TYPE_COLORS[t];
    return {
        id: `jp_${t}`,
        name: t,
        background: col,
        border: INK,
        primary: col,
        secondary: GOLD,
        accent: WHITE,
        charcoal: INK,
        text: TYPE_INK[t],
        panelBg: col,
        tertiary: GOLD,
        success: '#2f9e64',
        danger: '#d8452f'
    };
}

const CARD = { widthMm: 63, heightMm: 88, borderRadiusMm: 5 };

/** Full-bleed ware card: name at the top, one big glyph. */
export function cardDef(type: CardType): CardDefinition {
    return {
        id: `jp_card_${type}`,
        name: TYPE_LABELS[type],
        ...CARD,
        palette: typePalette(type),
        borderWidth: 0,
        header: { title: TYPE_LABELS[type].toUpperCase(), background: 'none' },
        mainArt: { iconId: `art_${type}`, frameStyle: 'none', scaling: 1 }
    };
}

/** A face-down card (the deck, the opponent's hand). */
export function backDef(): CardDefinition {
    return {
        id: 'jp_back',
        name: 'Card back',
        ...CARD,
        palette: { ...typePalette('leather'), background: PLUM, primary: PLUM },
        borderWidth: 0,
        mainArt: { iconId: 'card_back', frameStyle: 'none', scaling: 1 }
    };
}

/** Every card face once, for the inspector (`npm run inspect -- card …`). */
export const SAMPLE_CARDS: CardDefinition[] = [...TYPES.map(cardDef), backDef()];
