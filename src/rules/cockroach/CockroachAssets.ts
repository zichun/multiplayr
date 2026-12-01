/**
 * CockroachAssets.ts — flat-vector iconography, palettes and card builders for
 * Cockroach Poker: Royal.
 *
 * Design language (DESIGN_GUIDE §10): one geometric critter glyph per species,
 * rendered three ways so every surface speaks the same vocabulary:
 *   - art_<kind>  : white glyph with species-coloured knockouts (card faces)
 *   - coin_<kind> : solid species disc with the glyph knocked out in white
 *                   (tableau counts, claim chips, the passing trail, the log)
 *   - card_back   : the shared face-down emblem
 * Royal cards carry a gold crown chip and a gold "ROYAL" band; the Joker is a
 * magenta jester, the Blank a grey "void" ring.
 *
 * Everything is authored in the card-renderer 0–100 `IconObject` DSL using
 * painter's-order layering only (no boolean masks), so icons render the same
 * through `ExpressiveIcon` and `iconToSvg`.
 */

import { CardDefinition, Palette, IconObject, IconLayer, PrimitiveShape } from '../../client/lib/card-renderer/types';
import { Card, Claim, Species, SPECIES_LIST } from './CockroachGameState';

// ---------------------------------------------------------------------------
// shorthand (same helpers as Critter Kitchen)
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

export const INK = '#2f2b3a';
export const WHITE = '#ffffff';
export const GOLD = '#f2b229';
export const GOLD_INK = '#5a3d00';

export type Kind = Species | 'royal' | 'joker' | 'blank';

export const KIND_COLORS: Record<Kind, string> = {
    bat: '#7a5ae0',
    fly: '#2b9bd8',
    cockroach: '#9a5b34',
    toad: '#2fae6e',
    rat: '#7e8599',
    scorpion: '#e2504a',
    stinkbug: '#8e9a24',
    royal: GOLD,
    joker: '#d9428c',
    blank: '#a9a4b3'
};

export const KIND_LABELS: Record<Kind, string> = {
    bat: 'Bat',
    fly: 'Fly',
    cockroach: 'Cockroach',
    toad: 'Toad',
    rat: 'Rat',
    scorpion: 'Scorpion',
    stinkbug: 'Stink Bug',
    royal: 'Royal',
    joker: 'Joker',
    blank: 'Blank'
};

/** The display kind of a physical card (royals keep their species for the face). */
export function cardKind(card: Card): Kind {
    if (card.type === 'joker' || card.type === 'blank') return card.type;
    return card.species as Species;
}

/** Which tableau column the card counts towards (all royals group together). */
export function tableauKind(card: Card): Claim | null {
    if (card.type === 'royal') return 'royal';
    if (card.type === 'animal') return card.species as Species;
    return null;
}

export function cardName(card: Card): string {
    if (card.type === 'royal') return `Royal ${KIND_LABELS[card.species as Species]}`;
    return KIND_LABELS[cardKind(card)];
}

/** Mirrors CockroachGameState.decide_card: is `claim` true for `card`? */
export function isClaimTrue(card: Card, claim: Claim): boolean {
    if (card.type === 'joker') return claim !== 'royal';
    if (card.type === 'blank') return false;
    if (card.type === 'royal') return claim === 'royal' || claim === card.species;
    return claim === card.species;
}

export const CLAIMS: Claim[] = [...SPECIES_LIST, 'royal'];

// ===========================================================================
// critter glyphs — `g` is the silhouette fill, `k` the knockout fill
// ===========================================================================

type Glyph = (g: string, k: string) => IconLayer[];

const bat: Glyph = (g, k) => [
    P('M 50 46 C 45 40 36 37 15 40 C 21 45 21 51 17 57 C 24 54 31 56 34 63 C 38 58 44 57 50 64 ' +
        'C 56 57 62 58 66 63 C 69 56 76 54 83 57 C 79 51 79 45 85 40 C 64 37 55 40 50 46 Z', g),
    L('triangle', 44.5, 34, 0.2, 0.26, g),
    L('triangle', 55.5, 34, 0.2, 0.26, g),
    L('circle', 50, 42, 0.38, 0.38, g),
    L('circle', 50, 54, 0.32, 0.46, g),
    L('circle', 46.5, 42, 0.085, 0.085, k),
    L('circle', 53.5, 42, 0.085, 0.085, k)
];

const fly: Glyph = (g, k) => [
    L('circle', 35, 44, 0.5, 0.28, g, -32, { opacity: 0.62 }),
    L('circle', 65, 44, 0.5, 0.28, g, 32, { opacity: 0.62 }),
    SP('M 42 60 L 30 66', g, 2.6),
    SP('M 43 67 L 33 76', g, 2.6),
    SP('M 58 60 L 70 66', g, 2.6),
    SP('M 57 67 L 67 76', g, 2.6),
    L('circle', 50, 63, 0.4, 0.54, g),
    L('circle', 50, 41, 0.46, 0.42, g),
    L('circle', 44, 39, 0.2, 0.22, k),
    L('circle', 56, 39, 0.2, 0.22, k),
    L('rectangle', 50, 61, 0.38, 0.045, k),
    L('rectangle', 50, 69, 0.3, 0.045, k)
];

const cockroach: Glyph = (g, k) => [
    SP('M 46 28 C 40 18 30 13 19 15', g, 2.4),
    SP('M 54 28 C 60 18 70 13 81 15', g, 2.4),
    SP('M 37 47 L 24 41', g, 2.8),
    SP('M 35 57 L 20 59', g, 2.8),
    SP('M 37 67 L 25 77', g, 2.8),
    SP('M 63 47 L 76 41', g, 2.8),
    SP('M 65 57 L 80 59', g, 2.8),
    SP('M 63 67 L 75 77', g, 2.8),
    L('circle', 50, 58, 0.62, 0.9, g),
    L('circle', 50, 32, 0.4, 0.3, g),
    L('rectangle', 50, 42.5, 0.5, 0.04, k),
    L('rectangle', 50, 63, 0.045, 0.66, k)
];

const toad: Glyph = (g, k) => [
    L('circle', 30, 78, 0.38, 0.16, g),
    L('circle', 70, 78, 0.38, 0.16, g),
    L('circle', 50, 60, 1.22, 0.82, g),
    L('circle', 34, 42, 0.5, 0.5, g),
    L('circle', 66, 42, 0.5, 0.5, g),
    L('circle', 34, 42, 0.26, 0.26, k),
    L('circle', 66, 42, 0.26, 0.26, k),
    L('circle', 35, 43, 0.12, 0.12, g),
    L('circle', 67, 43, 0.12, 0.12, g),
    SP('M 33 62 Q 50 72 67 62', k, 3.2)
];

const rat: Glyph = (g, k) => [
    SP('M 22 64 C 12 68 14 79 25 79 C 33 79 37 76 43 80', g, 3.2),
    L('circle', 35, 74, 0.22, 0.1, g),
    L('circle', 55, 74, 0.22, 0.1, g),
    L('circle', 44, 59, 1.0, 0.64, g),
    P('M 54 45 C 66 45 74 53 85 60 C 74 65 66 71 54 71 Z', g),
    L('circle', 60, 44, 0.38, 0.38, g),
    L('circle', 60, 44, 0.2, 0.2, k),
    L('circle', 71, 55, 0.085, 0.085, k),
    L('circle', 85, 60, 0.11, 0.11, g)
];

const scorpion: Glyph = (g, k) => [
    SP('M 50 72 C 50 86 68 88 74 76 C 78 68 74 60 67 60', g, 5),
    L('triangle', 64, 58, 0.18, 0.18, g, -60),
    SP('M 42 44 C 34 40 30 35 29 28', g, 4.2),
    SP('M 58 44 C 66 40 70 35 71 28', g, 4.2),
    L('circle', 28, 24, 0.36, 0.36, g),
    L('circle', 72, 24, 0.36, 0.36, g),
    L('triangle', 28, 18.5, 0.15, 0.17, k, 180),
    L('triangle', 72, 18.5, 0.15, 0.17, k, 180),
    SP('M 41 55 L 28 50', g, 2.6),
    SP('M 40 61 L 26 63', g, 2.6),
    SP('M 41 67 L 30 74', g, 2.6),
    SP('M 59 55 L 72 50', g, 2.6),
    SP('M 60 61 L 74 63', g, 2.6),
    SP('M 59 67 L 70 74', g, 2.6),
    L('circle', 50, 60, 0.5, 0.6, g),
    L('circle', 50, 46, 0.48, 0.44, g),
    L('rectangle', 50, 58, 0.42, 0.035, k),
    L('rectangle', 50, 66, 0.34, 0.035, k),
    L('circle', 46, 44, 0.07, 0.07, k),
    L('circle', 54, 44, 0.07, 0.07, k)
];

const stinkbug: Glyph = (g, k) => [
    SP('M 47 29 C 44 21 38 19 33 14', g, 2.4),
    SP('M 53 29 C 56 21 62 19 67 14', g, 2.4),
    SP('M 28 53 L 18 51', g, 2.6),
    SP('M 31 64 L 21 69', g, 2.6),
    SP('M 72 53 L 82 51', g, 2.6),
    SP('M 69 64 L 79 69', g, 2.6),
    P('M 30 40 C 32 35 68 35 70 40 L 77 46 C 75 62 65 74 50 81 C 35 74 25 62 23 46 Z', g),
    L('circle', 50, 33, 0.3, 0.24, g),
    SP('M 35 46 L 50 67 L 65 46', k, 2.6),
    SP('M 50 67 L 50 78', k, 2.2)
];

const crown: Glyph = (g, k) => [
    P('M 23 66 L 21 38 L 37 52 L 50 29 L 63 52 L 79 38 L 77 66 Z', g),
    L('circle', 21, 36, 0.15, 0.15, g),
    L('circle', 50, 27, 0.15, 0.15, g),
    L('circle', 79, 36, 0.15, 0.15, g),
    L('rectangle', 50, 72, 1.08, 0.13, g),
    L('circle', 36, 72, 0.075, 0.075, k),
    L('circle', 50, 72, 0.075, 0.075, k),
    L('circle', 64, 72, 0.075, 0.075, k)
];

const joker: Glyph = (g, k) => [
    P('M 27 64 C 29 50 25 40 17 33 C 29 31 39 40 42 50 C 42 38 46 29 50 21 C 54 29 58 38 58 50 ' +
        'C 61 40 71 31 83 33 C 75 40 71 50 73 64 Z', g),
    L('circle', 17, 33, 0.2, 0.2, g),
    L('circle', 50, 20, 0.2, 0.2, g),
    L('circle', 83, 33, 0.2, 0.2, g),
    L('rectangle', 50, 70, 1.0, 0.15, g),
    L('rectangle', 38, 70, 0.1, 0.1, k, 45),
    L('rectangle', 50, 70, 0.1, 0.1, k, 45),
    L('rectangle', 62, 70, 0.1, 0.1, k, 45)
];

const blank: Glyph = (g) => [
    L('circle', 50, 50, 1.2, 1.2, 'none', 0, { stroke: g, strokeWidth: 6 / 1.2 }),
    L('rectangle', 50, 50, 0.13, 1.24, g, 45)
];

export const GLYPHS: Record<Kind, Glyph> = { bat, fly, cockroach, toad, rat, scorpion, stinkbug, royal: crown, joker, blank };

// ===========================================================================
// UI glyphs (drawn in palette `primary`, so they follow the context colour)
// ===========================================================================

const UI_ICONS: Record<string, IconObject> = {
    check: icon('check', [SP('M 24 52 L 42 70 L 78 32', 'primary', 11)]),
    cross: icon('cross', [SP('M 28 28 L 72 72', 'primary', 11), SP('M 72 28 L 28 72', 'primary', 11)]),
    eye: icon('eye', [
        P('M 10 50 C 26 26 74 26 90 50 C 74 74 26 74 10 50 Z', 'primary'),
        L('circle', 50, 50, 0.82, 0.82, 'background'),
        L('circle', 50, 50, 0.44, 0.44, 'primary')
    ]),
    arrow: icon('arrow', [
        L('rectangle', 42, 50, 1.1, 0.24, 'primary'),
        L('triangle', 74, 50, 0.6, 0.6, 'primary', 90)
    ]),
    hand: icon('hand', [
        L('rectangle', 38, 52, 0.62, 0.86, 'primary', -14),
        L('rectangle', 50, 48, 0.62, 0.86, 'background', 0),
        L('rectangle', 50, 48, 0.54, 0.78, 'primary', 0),
        L('rectangle', 62, 52, 0.62, 0.86, 'background', 14),
        L('rectangle', 62, 52, 0.54, 0.78, 'primary', 14)
    ]),
    pile: icon('pile', [
        L('rectangle', 50, 64, 1.3, 0.34, 'primary'),
        L('rectangle', 50, 50, 1.3, 0.34, 'background'),
        L('rectangle', 50, 49, 1.22, 0.26, 'primary'),
        L('rectangle', 50, 35, 1.3, 0.34, 'background'),
        L('rectangle', 50, 34, 1.22, 0.26, 'primary')
    ]),
    skull: icon('skull', [
        L('circle', 50, 43, 1.42, 1.42, 'primary'),
        L('rectangle', 50, 64, 0.66, 0.52, 'primary'),
        L('circle', 37, 43, 0.5, 0.56, 'background'),
        L('circle', 63, 43, 0.5, 0.56, 'background'),
        L('triangle', 50, 57, 0.28, 0.28, 'background', 180),
        L('rectangle', 44, 68, 0.05, 0.3, 'background'),
        L('rectangle', 56, 68, 0.05, 0.3, 'background')
    ])
};

// ===========================================================================
// icon map
// ===========================================================================

export const CP_ICONS: Record<string, IconObject> = { ...UI_ICONS };

const ALL_KINDS: Kind[] = [...SPECIES_LIST, 'royal', 'joker', 'blank'];
for (const kd of ALL_KINDS) {
    const col = KIND_COLORS[kd];
    const glyphInk = kd === 'royal' ? GOLD_INK : WHITE;
    CP_ICONS[`art_${kd}`] = icon(`art_${kd}`, GLYPHS[kd](WHITE, col));
    CP_ICONS[`coin_${kd}`] = icon(`coin_${kd}`, [disc(col), ...shrink(GLYPHS[kd](glyphInk, col), 0.78)]);
    CP_ICONS[`ink_${kd}`] = icon(`ink_${kd}`, GLYPHS[kd](col, WHITE));
}

// The shared card back: an ink field with a ring + a cockroach silhouette.
CP_ICONS.card_back = icon('card_back', [
    L('circle', 50, 50, 1.62, 1.62, 'none', 0, { stroke: '#4a4458', strokeWidth: 3 / 1.62 }),
    L('circle', 50, 50, 1.3, 1.3, '#3a3547'),
    ...shrink(GLYPHS.cockroach('#f2b229', '#3a3547'), 0.62)
]);

/**
 * Scale a glyph's layers about the icon centre so it sits inside a coin with
 * a comfortable margin (painter's-order layers become one transformed group).
 */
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

/** Scale every coordinate pair in an absolute-command SVG path about (50,50). */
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

function kindPalette(kd: Kind): Palette {
    const col = KIND_COLORS[kd];
    return {
        id: `cp_${kd}`,
        name: kd,
        background: col,
        border: INK,
        primary: col,
        secondary: GOLD,
        accent: WHITE,
        charcoal: INK,
        text: WHITE,
        panelBg: col,
        tertiary: GOLD,
        success: '#2fae6e',
        danger: '#e2504a'
    };
}

const CARD = { widthMm: 63, heightMm: 88, borderRadiusMm: 5 };

/**
 * Full-bleed species card: name at the top, a big white critter, a gold band + crown chip for royals.
 * Only cards that actually flip get a back face (`withBack`): every two-sided card is a 3D
 * preserve-3d layer, and a table full of them is needlessly heavy for mobile compositors.
 */
export function cardDef(card: Card, withBack = false): CardDefinition {
    const kd = cardKind(card);
    const royal = card.type === 'royal';
    const def: CardDefinition = {
        id: `cp_card_${card.id}`,
        name: cardName(card),
        ...CARD,
        palette: kindPalette(kd),
        borderWidth: 0,
        ...(withBack ? { backIconId: 'card_back', backIconScaling: 1, backBgColor: INK } : {}),
        header: { title: KIND_LABELS[kd].toUpperCase(), background: 'none' },
        mainArt: { iconId: `art_${kd}`, frameStyle: 'none', scaling: 1 }
    };
    if (royal) {
        def.footer = {
            text: 'ROYAL', align: 'center', verticalAlign: 'center', background: 'secondary',
            color: GOLD_INK, size: 2.1, italic: false, weight: 800
        };
        def.overlays = [{
            position: 'top-right', shape: 'chip', size: 3.4, radius: 1.7, iconId: 'ink_royal',
            backgroundColor: WHITE, offsetX: 0.5, offsetY: 0.5
        }];
    }
    return def;
}

/** A face-down card (used for the in-transit card, opponents' hands and the penalty pile). */
export function backDef(id = 'back'): CardDefinition {
    return {
        id: `cp_${id}`,
        name: 'Card back',
        ...CARD,
        palette: { ...kindPalette('rat'), background: INK, primary: INK },
        borderWidth: 0,
        mainArt: { iconId: 'card_back', frameStyle: 'none', scaling: 1 }
    };
}

/** Every card face once, for the inspector sheet (`npm run inspect -- card …`). */
export const SAMPLE_CARDS: CardDefinition[] = [
    ...SPECIES_LIST.map((sp, i) => cardDef({ id: i + 1, type: 'animal', species: sp })),
    cardDef({ id: 100, type: 'royal', species: 'rat' }),
    cardDef({ id: 101, type: 'joker' }),
    cardDef({ id: 102, type: 'blank' }),
    backDef()
];
