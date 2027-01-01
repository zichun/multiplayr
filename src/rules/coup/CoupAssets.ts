/**
 * CoupAssets.ts — Flat minimalist palette and primitive-built vector iconography for Coup.
 *
 * All five court characters (Duke, Assassin, Contessa, Captain, Ambassador) and
 * every UI emblem are authored purely in Multiplayr's 0–100 `IconObject` DSL
 * using painter's-order primitives (no raster PNGs, no boolean masks, no emoji).
 *
 * Each character renders two unified variants (DESIGN_GUIDE §10.3):
 *   - `char_<key>` : bold character emblem in rich role ink over its pastel card fill
 *   - `coin_<key>` : solid role-coloured medallion disc with the emblem knocked out in white
 *                    (for action buttons, block badges, move ticker, and log lines)
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, makeIcon, oval, path } from '../../client/lib/card-renderer/authoring';
import { CoupAction, CoupAllegiance, CoupCard } from './CoupTypes';

export interface RoleMeta {
    card: CoupCard;
    key: 'duke' | 'assassin' | 'contessa' | 'captain' | 'ambassador' | 'inquisitor';
    name: string;
    actionName: string;
    ability: string;
    blockAbility: string | null;
    /** Vibrant flat pastel card fill. */
    fill: string;
    /** Saturated medallion & accent tone. */
    deep: string;
    /** Rich dark matching-hue ink on `fill`. */
    ink: string;
    /** Crisp subtle border on `fill`. */
    border: string;
}

export interface AllegianceMeta {
    id: CoupAllegiance;
    name: string;
    icon: 'reformist' | 'loyalist';
    fill: string;
    deep: string;
    ink: string;
    border: string;
}

export const ALLEGIANCES: Record<CoupAllegiance, AllegianceMeta> = {
    [CoupAllegiance.Reformist]: {
        id: CoupAllegiance.Reformist,
        name: 'Reformist',
        icon: 'reformist',
        fill: '#ffe6dc',
        deep: '#ea580c',
        ink: '#9a3412',
        border: '#fdba74'
    },
    [CoupAllegiance.Loyalist]: {
        id: CoupAllegiance.Loyalist,
        name: 'Loyalist',
        icon: 'loyalist',
        fill: '#dbeafe',
        deep: '#2563eb',
        ink: '#1e3a8a',
        border: '#93c5fd'
    }
};

export const CP_PALETTE = {
    ink: '#1e2433',
    muted: '#647087',
    line: '#dfe5f0',
    panel: '#ffffff',
    ground: '#f5f7fc',
    soft: '#ebeef7',
    house: '#5b3cc4',
    houseDark: '#472ca3',
    goldFill: '#fef0c7',
    goldDeep: '#e59a0c',
    goldInk: '#7c4a03',
    dangerFill: '#ffe0e7',
    dangerDeep: '#e11d48',
    dangerInk: '#9f1239',
    mintFill: '#d3f9e8',
    mintDeep: '#059669',
    mintInk: '#065f46'
};

export const ROLES: Record<number, RoleMeta> = {
    [CoupCard.Duke]: {
        card: CoupCard.Duke,
        key: 'duke',
        name: 'Duke',
        actionName: 'Tax',
        ability: 'Take 3 coins from the treasury',
        blockAbility: 'Blocks Foreign Aid',
        fill: '#efe5ff',
        deep: '#7c3aed',
        ink: '#4c1d95',
        border: '#d4bfff'
    },
    [CoupCard.Assassin]: {
        card: CoupCard.Assassin,
        key: 'assassin',
        name: 'Assassin',
        actionName: 'Assassinate',
        ability: 'Pay 3 coins to eliminate an influence',
        blockAbility: null,
        fill: '#e2e8f2',
        deep: '#334155',
        ink: '#0f172a',
        border: '#bec9dc'
    },
    [CoupCard.Contessa]: {
        card: CoupCard.Contessa,
        key: 'contessa',
        name: 'Contessa',
        actionName: 'Block',
        ability: 'Blocks assassination attempts against you',
        blockAbility: 'Blocks Assassinate',
        fill: '#ffe0ea',
        deep: '#e11d48',
        ink: '#9f1239',
        border: '#ffb8ce'
    },
    [CoupCard.Captain]: {
        card: CoupCard.Captain,
        key: 'captain',
        name: 'Captain',
        actionName: 'Steal',
        ability: 'Steal 2 coins from another player',
        blockAbility: 'Blocks Steal',
        fill: '#daf1ff',
        deep: '#0284c7',
        ink: '#075985',
        border: '#a9dcff'
    },
    [CoupCard.Ambassador]: {
        card: CoupCard.Ambassador,
        key: 'ambassador',
        name: 'Ambassador',
        actionName: 'Exchange',
        ability: 'Draw 2 cards and swap with your hand',
        blockAbility: 'Blocks Steal',
        fill: '#d3f9e8',
        deep: '#059669',
        ink: '#065f46',
        border: '#9debc8'
    },
    [CoupCard.Inquisitor]: {
        card: CoupCard.Inquisitor,
        key: 'inquisitor',
        name: 'Inquisitor',
        actionName: 'Examine',
        ability: 'Exchange 1 card or secretly examine a foe',
        blockAbility: 'Blocks Steal',
        fill: '#ffedd5',
        deep: '#ea580c',
        ink: '#9a3412',
        border: '#fdba74'
    }
};

export function roleFor(card: CoupCard): RoleMeta | null {
    return ROLES[card] || null;
}

export function actionLabel(action: CoupAction, useInquisitor = false): string {
    switch (action) {
        case CoupAction.Income: return 'Income';
        case CoupAction.ForeignAid: return 'Foreign Aid';
        case CoupAction.Coup: return 'Coup';
        case CoupAction.Duke: return 'Tax (Duke)';
        case CoupAction.Assassin: return 'Assassinate';
        case CoupAction.Captain: return 'Steal (Captain)';
        case CoupAction.Ambassador: return useInquisitor ? 'Exchange (Inquisitor)' : 'Exchange';
        case CoupAction.Convert: return 'Convert';
        case CoupAction.Embezzle: return 'Embezzle';
        case CoupAction.InquisitorExamine: return 'Examine (Inquisitor)';
        default: return 'Action';
    }
}

export function actionIconId(action: CoupAction, useInquisitor = false): string {
    switch (action) {
        case CoupAction.Income: return 'coin';
        case CoupAction.ForeignAid: return 'coins_two';
        case CoupAction.Coup: return 'coup';
        case CoupAction.Duke: return 'coin_duke';
        case CoupAction.Assassin: return 'coin_assassin';
        case CoupAction.Captain: return 'coin_captain';
        case CoupAction.Ambassador: return useInquisitor ? 'coin_inquisitor' : 'coin_ambassador';
        case CoupAction.Convert: return 'convert';
        case CoupAction.Embezzle: return 'embezzle';
        case CoupAction.InquisitorExamine: return 'coin_inquisitor';
        default: return 'coin';
    }
}

// ---------------------------------------------------------------------------
// Character glyph builders (`g` = silhouette fill, `k` = negative-space cutout)
// ---------------------------------------------------------------------------

type GlyphFn = (g: string, k: string) => IconLayer[];

/** Scale & centre layers inside a medallion disc (factor around 50,50). */
function scaleInDisc(layers: IconLayer[], s: number): IconLayer[] {
    const o = 50 * (1 - s);
    return layers.map((l, idx) => {
        if (!('x' in l) || !('scaleX' in l)) return l;
        if (l.type === 'bezier' && l.customPath) {
            // Transform numeric coordinates in M/L/C/Q/Z path strings
            const tokens = l.customPath.match(/[A-Za-z]|-?\d*\.?\d+/g) || [];
            const out = tokens.map((tok) => {
                if (/^[A-Za-z]$/.test(tok)) return tok;
                return (parseFloat(tok) * s + o).toFixed(1);
            }).join(' ');
            return { ...l, id: `${l.id}_d${idx}`, customPath: out };
        }
        return {
            ...l,
            id: `${l.id}_d${idx}`,
            x: l.x * s + o,
            y: l.y * s + o,
            scaleX: l.scaleX * s,
            scaleY: l.scaleY * s
        };
    });
}

const CHAR_GLYPHS: Record<RoleMeta['key'], GlyphFn> = {
    /** Duke: 3-spired sovereign crown with orb finials and diamond-studded band. */
    duke: (g, k) => [
        // Three crown spires rising from the band
        path('M 14 70 L 10 30 L 33 48 L 50 20 L 67 48 L 90 30 L 86 70 Z', g),
        // Sturdy sovereign headband & velvet base rim
        path('M 14 73 L 86 73 L 83 86 L 17 86 Z', g),
        // Orb finials crowning the three peaks
        dot(10, 25, 5.5, g),
        dot(50, 15, 6.5, g),
        dot(90, 25, 5.5, g),
        // Crisp negative-space band separator & three faceted jewels
        box(50, 71, 76, 5, k),
        path('M 50 45 L 57 54 L 50 63 L 43 54 Z', k),
        dot(29, 58, 4.5, k),
        dot(71, 58, 4.5, k)
    ],

    /** Assassin: pointed hooded cowl with fierce eye slits + horizontal stiletto dagger. */
    assassin: (g, k) => [
        // Pointed hood silhouette
        path('M 50 7 C 27 13 18 32 16 58 L 35 63 L 65 63 L 84 58 C 82 32 73 13 50 7 Z', g),
        // Deep shadowed inner face cutout
        path('M 50 21 C 36 25 30 37 30 55 L 70 55 C 70 37 64 25 50 21 Z', k),
        // Twin sharp angled eye glints floating clearly inside the dark face cavity
        path('M 35 38 L 47 42 L 46 47 L 35 44 Z', g),
        path('M 65 38 L 53 42 L 54 47 L 65 44 Z', g),
        // Gleaming horizontal stiletto dagger across the lower foreground
        path('M 9 78 L 28 70 L 66 70 L 66 86 L 28 86 Z', g),
        // Dagger crossguard, grip, and pommel
        box(69, 78, 8, 28, g),
        box(80, 78, 16, 9, g),
        dot(89, 78, 6, g),
        // Fuller ridge cutout down the blade
        box(42, 78, 28, 3.5, k)
    ],

    /** Contessa: tiara-crowned Venetian masquerade mask with winged corners & pendant. */
    contessa: (g, k) => [
        // Delicate 3-point royal tiara seated directly onto the mask brow
        path('M 31 41 L 29 21 L 42 32 L 50 14 L 58 32 L 71 21 L 69 41 Z', g),
        dot(50, 12, 4.5, g),
        // Graceful winged masquerade mask body
        path('M 8 43 C 16 35 34 36 50 43 C 66 36 84 35 92 43 C 91 59 81 72 67 72 C 59 72 54 66 50 62 C 46 66 41 72 33 72 C 19 72 9 59 8 43 Z', g),
        // Ornate teardrop jewel hanging below the bridge
        path('M 50 66 L 58 78 C 58 84 54.5 88 50 88 C 45.5 88 42 84 42 78 Z', g),
        // Almond masquerade eye cutouts
        oval(31, 53, 11.5, 6.8, k, -10),
        oval(69, 53, 11.5, 6.8, k, 10),
        // Tiara forehead diamond cutout
        path('M 50 25 L 54 31 L 50 37 L 46 31 Z', k)
    ],

    /** Captain: bold naval officer's anchor with crossbar, barbed flukes, and star crest. */
    captain: (g, k) => [
        // Top shackle ring
        dot(50, 18, 11, g),
        dot(50, 18, 5, k),
        // Central vertical shank
        box(50, 52, 11, 56, g),
        // Officer's crossbar stock with end knobs
        box(50, 36, 46, 9, g),
        dot(26, 36, 5.5, g),
        dot(74, 36, 5.5, g),
        // Sweeping anchor crown arc
        path('M 16 56 C 17 79 34 90 50 90 C 66 90 83 79 84 56 L 73 59 C 71 72 61 79 50 79 C 39 79 29 72 27 59 Z', g),
        // Left & right barbed fluke arrowheads
        path('M 11 63 L 18 44 L 31 58 Z', g),
        path('M 89 63 L 82 44 L 69 58 Z', g),
        // Center diamond rivet cutout at stock junction
        path('M 50 31 L 55 36 L 50 41 L 45 36 Z', k)
    ],

    /** Ambassador: diplomatic treaty scroll stamped with a rosette wax seal & ribbons. */
    ambassador: (g, k) => [
        // Parchment scroll body
        path('M 18 14 L 72 14 L 72 80 L 18 80 Z', g),
        // Top & bottom rolled scroll handles
        path('M 12 10 L 78 10 C 83 10 84 22 78 22 L 12 22 C 6 22 6 10 12 10 Z', g),
        path('M 12 72 L 54 72 L 54 84 L 12 84 C 6 84 6 72 12 72 Z', g),
        // Treaty lines punched out on the parchment
        box(44, 32, 36, 5, k),
        box(44, 43, 36, 5, k),
        box(36, 54, 20, 5, k),
        // Wax seal halo cutout so rosette & ribbons pop cleanly off the parchment corner
        dot(72, 63, 21, k),
        // Twin ribbon tails descending from the wax seal
        path('M 61 73 L 57 94 L 65 88 L 70 94 L 70 76 Z', g),
        path('M 74 76 L 74 94 L 79 88 L 87 94 L 83 73 Z', g),
        // Bold circular wax seal rosette with center crest cutout
        dot(72, 63, 17, g),
        dot(72, 63, 10, k),
        dot(72, 63, 5.5, g)
    ],

    /** Inquisitor: ornate magnifying glass framing a piercing all-seeing eye. */
    inquisitor: (g, k) => [
        // Heavy angled magnifying handle extending to bottom-right
        box(76, 76, 15, 38, g, -45),
        dot(87, 87, 7.5, g),
        // Circular ornate inquisitor lens rim
        dot(44, 44, 34, g),
        dot(44, 44, 24, k),
        // All-seeing almond eye inside the lens
        path('M 23 44 C 30 31 37 29 44 29 C 51 29 58 31 65 44 C 58 57 51 59 44 59 C 37 59 30 57 23 44 Z', g),
        dot(44, 44, 9.5, k),
        dot(44, 44, 5, g)
    ]
};

// ---------------------------------------------------------------------------
// UI & Action Icons (`P` = primary / currentColor, `B` = background knockout)
// ---------------------------------------------------------------------------

const P = 'primary';
const B = 'background';

const UI_GLYPHS: Record<string, IconLayer[]> = {
    /** Face-down Coup card back emblem: faceted diamond crest with crossed blades. */
    card_back: [
        path('M 50 8 L 88 50 L 50 92 L 12 50 Z', P),
        path('M 50 20 L 76 50 L 50 80 L 24 50 Z', B),
        box(50, 50, 9, 44, P, 45),
        box(50, 50, 9, 44, P, -45),
        dot(50, 50, 8, B),
        dot(50, 50, 4, P)
    ],

    /** Single treasury coin (Income / Coin counter). */
    coin: [
        dot(50, 50, 42, P),
        dot(50, 50, 32, B),
        dot(50, 50, 26, P),
        path('M 50 32 L 55 45 L 68 50 L 55 55 L 50 68 L 45 55 L 32 50 L 45 45 Z', B)
    ],

    /** Twin stacked coins (Foreign Aid +2). */
    coins_two: [
        dot(37, 46, 29, P),
        dot(37, 46, 21, B),
        dot(37, 46, 16, P),
        dot(63, 56, 31, B),
        dot(63, 56, 28, P),
        dot(63, 56, 20, B),
        dot(63, 56, 15, P)
    ],

    /** Coup strike: bold crossed swords over a shattered crest. */
    coup: [
        box(50, 47, 13, 74, P, 45),
        box(50, 47, 13, 74, P, -45),
        box(32, 66, 26, 9, P, 45),
        box(68, 66, 26, 9, P, -45),
        dot(24, 74, 8, P),
        dot(76, 74, 8, P),
        path('M 50 10 L 56 22 L 50 28 L 44 22 Z', P)
    ],

    /** Block: heraldic shield with chevron cutout. */
    block: [
        path('M 16 14 L 84 14 L 84 48 C 84 70 67 84 50 92 C 33 84 16 70 16 48 Z', P),
        path('M 30 34 L 50 50 L 70 34 L 70 46 L 50 62 L 30 46 Z', B)
    ],

    /** Challenge: sharp diamond exclamation clash. */
    challenge: [
        path('M 50 6 L 94 50 L 50 94 L 6 50 Z', P),
        box(50, 40, 12, 30, B),
        dot(50, 68, 7, B)
    ],

    /** Exchange arrows (Ambassador swap). */
    exchange: [
        path('M 10 34 L 36 12 L 36 26 L 82 26 L 82 42 L 36 42 L 36 56 Z', P),
        path('M 90 66 L 64 44 L 64 58 L 18 58 L 18 74 L 64 74 L 64 88 Z', P)
    ],

    /** Lost influence / eliminated skull. */
    skull: [
        dot(50, 43, 34, P),
        path('M 28 60 L 72 60 L 68 84 L 32 84 Z', P),
        dot(37, 45, 10, B),
        dot(63, 45, 10, B),
        path('M 50 54 L 56 64 L 44 64 Z', B),
        box(42, 78, 4.5, 12, B),
        box(50, 78, 4.5, 12, B),
        box(58, 78, 4.5, 12, B)
    ],

    /** Bluff stat icon: court mask with split expression. */
    bluff: [
        path('M 14 20 L 86 20 L 86 52 C 86 73 69 88 50 88 C 31 88 14 73 14 52 Z', P),
        box(50, 54, 4, 68, B),
        oval(33, 44, 8, 5, B, -12),
        oval(67, 44, 8, 5, B, 12),
        path('M 28 64 C 36 74 64 74 72 64 L 68 59 C 61 67 39 67 32 59 Z', B)
    ],

    /** Victory trophy. */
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

    /** Deck stack. */
    deck: [
        box(58, 44, 52, 68, P),
        box(42, 54, 54, 72, B),
        box(42, 54, 48, 66, P),
        path('M 42 36 L 54 54 L 42 72 L 30 54 Z', B)
    ],

    check: [
        path('M 14 52 L 28 38 L 44 54 L 76 20 L 88 32 L 44 80 Z', P)
    ],

    cross: [
        box(50, 50, 14, 78, P, 45),
        box(50, 50, 14, 78, P, -45)
    ],

    /** Reformist allegiance emblem: rising revolutionary torch flame. */
    reformist: [
        path('M 50 8 C 36 24 24 38 26 54 C 28 65 37 72 50 72 C 63 72 72 65 74 54 C 76 38 64 24 50 8 Z', P),
        path('M 50 32 C 43 42 38 49 40 57 C 42 63 46 66 50 66 C 54 66 58 63 60 57 C 62 49 57 42 50 32 Z', B),
        path('M 50 45 C 47 50 46 55 48 60 L 52 60 C 54 55 53 50 50 45 Z', P),
        box(50, 79, 34, 8, P),
        path('M 39 83 L 61 83 L 57 94 L 43 94 Z', P)
    ],

    /** Loyalist allegiance emblem: imperial bastion shield with crown battlements. */
    loyalist: [
        path('M 18 18 L 82 18 L 82 50 C 82 71 66 84 50 92 C 34 84 18 71 18 50 Z', P),
        path('M 30 30 L 38 30 L 38 38 L 46 38 L 46 30 L 54 30 L 54 38 L 62 38 L 62 30 L 70 30 L 70 50 L 30 50 Z', B),
        path('M 36 55 L 64 55 L 60 72 L 50 78 L 40 72 Z', B),
        box(50, 64, 7, 15, P)
    ],

    /** Treasury Reserve vault (Reformation separate pot). */
    treasury: [
        path('M 12 34 L 50 12 L 88 34 Z', P),
        box(50, 39, 76, 7, P),
        box(24, 59, 10, 32, P),
        box(50, 59, 10, 32, P),
        box(76, 59, 10, 32, P),
        box(50, 80, 82, 9, P),
        dot(50, 26, 6, B)
    ],

    /** Convert allegiance action: opposing flip arrows around split emblem. */
    convert: [
        path('M 16 34 L 42 12 L 42 25 L 82 25 L 82 41 L 42 41 L 42 54 Z', P),
        path('M 84 66 L 58 46 L 58 59 L 18 59 L 18 75 L 58 75 L 58 88 Z', P),
        dot(50, 50, 11, B),
        dot(50, 50, 6, P)
    ],

    /** Embezzle action: coins exiting the treasury vault. */
    embezzle: [
        path('M 12 36 L 44 16 L 76 36 Z', P),
        box(44, 41, 64, 6.5, P),
        box(24, 59, 9, 28, P),
        box(44, 59, 9, 28, P),
        box(44, 78, 68, 8, P),
        dot(76, 68, 22, B),
        dot(76, 68, 18, P),
        path('M 76 57 L 79 65 L 87 68 L 79 71 L 76 79 L 73 71 L 65 68 L 73 65 Z', B)
    ],

    /** Show cards (open eye). */
    eye: [
        path('M 6 50 C 20 22 36 18 50 18 C 64 18 80 22 94 50 C 80 78 64 82 50 82 C 36 82 20 78 6 50 Z', P),
        dot(50, 50, 20, B),
        dot(50, 50, 11, P)
    ],

    /** Hide cards (slashed eye). */
    eye_off: [
        path('M 6 50 C 20 22 36 18 50 18 C 64 18 80 22 94 50 C 80 78 64 82 50 82 C 36 82 20 78 6 50 Z', P),
        dot(50, 50, 20, B),
        dot(50, 50, 11, P),
        box(50, 50, 108, 18, B, -45),
        box(50, 50, 104, 10, P, -45)
    ]
};

export const CP_ICONS: Record<string, IconObject> = {};

// Register character emblems (adaptive `primary`/`background` + medallion `coin_<key>`)
Object.values(ROLES).forEach((role) => {
    const fn = CHAR_GLYPHS[role.key];
    CP_ICONS[`char_${role.key}`] = makeIcon(`char_${role.key}`, fn(P, B));
    CP_ICONS[`coin_${role.key}`] = makeIcon(`coin_${role.key}`, [
        dot(50, 50, 47, role.deep),
        ...scaleInDisc(fn('#ffffff', role.deep), 0.72)
    ]);
});

Object.keys(UI_GLYPHS).forEach((id) => {
    CP_ICONS[id] = makeIcon(id, UI_GLYPHS[id]);
});
