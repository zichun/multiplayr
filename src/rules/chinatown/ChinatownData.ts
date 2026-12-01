/**
 * ChinatownData.ts - Static data and pure helpers for Chinatown.
 *
 * Shared by the host-side game state and the client views (the board is public,
 * so views compute income previews locally with the same scoring function).
 *
 * All money values are expressed in thousands of dollars ($k): 50 === $50,000.
 */

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

export type ShopType =
    'photo' | 'teahouse' | 'seafood' |
    'jewellery' | 'tropicalfish' | 'florist' |
    'takeout' | 'laundry' | 'dimsum' |
    'antiques' | 'factory' | 'restaurant';

export interface ShopInfo {
    id: ShopType;
    name: string;
    short: string;      // compact label for tiny board cells
    glyph: string;      // icon-replacement emoji
    max: 3 | 4 | 5 | 6; // size of a complete business
    color: string;      // tile background
    ink: string;        // text colour on the tile
}

export const SHOPS: Record<ShopType, ShopInfo> = {
    photo:        { id: 'photo',        name: 'Photo',         short: 'PHO', glyph: '📷', max: 3, color: '#9fd9a6', ink: '#123d1a' },
    teahouse:     { id: 'teahouse',     name: 'Tea House',     short: 'TEA', glyph: '🍵', max: 3, color: '#6cc17a', ink: '#0d3315' },
    seafood:      { id: 'seafood',      name: 'Seafood',       short: 'SEA', glyph: '🦐', max: 3, color: '#3fa257', ink: '#ffffff' },
    jewellery:    { id: 'jewellery',    name: 'Jewellery',     short: 'JWL', glyph: '💍', max: 4, color: '#9cc8f0', ink: '#0d2c4d' },
    tropicalfish: { id: 'tropicalfish', name: 'Tropical Fish', short: 'FSH', glyph: '🐠', max: 4, color: '#5ba3e0', ink: '#08223d' },
    florist:      { id: 'florist',      name: 'Florist',       short: 'FLO', glyph: '🌸', max: 4, color: '#2f72b8', ink: '#ffffff' },
    takeout:      { id: 'takeout',      name: 'Take Out',      short: 'TKO', glyph: '🥡', max: 5, color: '#f3a28f', ink: '#4a130a' },
    laundry:      { id: 'laundry',      name: 'Laundry',       short: 'LDY', glyph: '🧺', max: 5, color: '#e66a52', ink: '#2e0a04' },
    dimsum:       { id: 'dimsum',       name: 'Dim Sum',       short: 'DIM', glyph: '🥟', max: 5, color: '#c0392b', ink: '#ffffff' },
    antiques:     { id: 'antiques',     name: 'Antiques',      short: 'ANT', glyph: '🏺', max: 6, color: '#f5d98a', ink: '#4a3608' },
    factory:      { id: 'factory',      name: 'Factory',       short: 'FAC', glyph: '🏭', max: 6, color: '#e2b34a', ink: '#3a2a04' },
    restaurant:   { id: 'restaurant',   name: 'Restaurant',    short: 'RES', glyph: '🍜', max: 6, color: '#b8862b', ink: '#ffffff' },
};

/** Display order: grouped by business size, small to large. */
export const SHOP_TYPES: ShopType[] = [
    'photo', 'teahouse', 'seafood',
    'jewellery', 'tropicalfish', 'florist',
    'takeout', 'laundry', 'dimsum',
    'antiques', 'factory', 'restaurant'
];

/** Each type has (max + 3) tiles: 6/7/8/9 → 90 total. */
export const tileCount = (t: ShopType): number => SHOPS[t].max + 3;

export type TileCounts = Partial<Record<ShopType, number>>;

export const emptyTiles = (): TileCounts => ({});

export const totalTiles = (c: TileCounts): number =>
    SHOP_TYPES.reduce((n, t) => n + (c[t] || 0), 0);

// ---------------------------------------------------------------------------
// Board — 85 buildings in 6 districts. `0` = no building (breaks adjacency).
// ---------------------------------------------------------------------------

export const DISTRICT_GRIDS: number[][][] = [
    [ // District 1
        [0, 1, 2, 0],
        [0, 3, 4, 5],
        [6, 7, 8, 9],
        [10, 11, 12, 0],
        [13, 14, 15, 0],
    ],
    [ // District 2
        [16, 17, 18],
        [19, 20, 21],
        [22, 23, 0],
        [24, 25, 0],
        [26, 27, 0],
    ],
    [ // District 3
        [28, 29, 30, 0],
        [31, 32, 33, 0],
        [34, 35, 36, 0],
        [0, 37, 38, 39],
        [0, 40, 41, 42],
    ],
    [ // District 4
        [43, 44, 45, 46],
        [47, 48, 49, 50],
        [51, 52, 53, 54],
        [0, 0, 55, 56],
        [0, 0, 57, 58],
    ],
    [ // District 5
        [59, 60, 0],
        [61, 62, 0],
        [63, 64, 65],
        [66, 67, 68],
        [0, 69, 70],
    ],
    [ // District 6
        [71, 72, 73, 74],
        [75, 76, 77, 78],
        [79, 80, 81, 82],
        [83, 84, 85, 0],
    ],
];

export const BUILDING_COUNT = 85;

export interface BuildingPos { district: number; row: number; col: number; }

export const BUILDING_POS: Record<number, BuildingPos> = {};
DISTRICT_GRIDS.forEach((grid, d) => {
    grid.forEach((row, r) => row.forEach((id, c) => {
        if (id) BUILDING_POS[id] = { district: d, row: r, col: c };
    }));
});

/** Orthogonal neighbours within the same district. */
export const ADJ: Record<number, number[]> = {};
DISTRICT_GRIDS.forEach((grid) => {
    grid.forEach((row, r) => row.forEach((id, c) => {
        if (!id) return;
        const n: number[] = [];
        const at = (rr: number, cc: number) => (grid[rr] && grid[rr][cc]) || 0;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nb = at(r + dr, c + dc);
            if (nb) n.push(nb);
        }
        ADJ[id] = n;
    }));
});

export const ALL_BUILDINGS: number[] = Array.from({ length: BUILDING_COUNT }, (_, i) => i + 1);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

export const ROUNDS = 6;
export const START_YEAR = 1965;
export const START_MONEY = 50; // $50k
export const YEAR_ANIMALS = ['Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog'];

/** Table 1: [cards dealt, cards kept, tiles drawn] per round (index 0..5). */
export const DEAL_TABLE: Record<number, [number, number, number][]> = {
    3: [[7, 5, 7], [6, 4, 4], [6, 4, 4], [6, 4, 4], [6, 4, 4], [6, 4, 4]],
    4: [[6, 4, 6], [5, 3, 3], [5, 3, 3], [5, 3, 3], [5, 3, 3], [5, 3, 3]],
    5: [[5, 3, 5], [5, 3, 3], [5, 3, 3], [4, 2, 2], [4, 2, 2], [4, 2, 2]],
};

export const dealFor = (players: number, round: number): { dealt: number; kept: number; tiles: number } => {
    const row = DEAL_TABLE[players][round - 1];
    return { dealt: row[0], kept: row[1], tiles: row[2] };
};

/** Table 2 (in $k). Index = business size. */
export const INCOME_INCOMPLETE = [0, 10, 20, 40, 60, 80, 0];
export const INCOME_COMPLETE = [0, 0, 0, 50, 80, 110, 140];

export const fmtMoney = (k: number): string => {
    const sign = k < 0 ? '-' : '';
    const a = Math.abs(k);
    if (a >= 1000) return `${sign}$${(a / 1000).toFixed(a % 1000 === 0 ? 0 : 2).replace(/0$/, '')}M`;
    return `${sign}$${a}k`;
};

// ---------------------------------------------------------------------------
// Board cells & scoring
// ---------------------------------------------------------------------------

export interface Cell {
    owner: string | null;
    shop: ShopType | null;
}

/** Board indexed by building id (index 0 unused). */
export type Board = Cell[];

export const emptyBoard = (): Board =>
    Array.from({ length: BUILDING_COUNT + 1 }, () => ({ owner: null, shop: null }));

export interface Business {
    shop: ShopType;
    size: number;
    complete: boolean;
    income: number;
    buildings: number[];
}

/** Income for a business of `size` tiles of a type whose complete size is `max`. */
export const businessIncome = (size: number, max: number): number =>
    size >= max ? INCOME_COMPLETE[max] : INCOME_INCOMPLETE[size];

/**
 * All businesses owned by `owner`. Connected same-type same-owner groups are
 * found by flood fill; groups larger than the max size split into complete
 * businesses of size `max` plus one with the remainder.
 */
export const businessesOf = (board: Board, owner: string): Business[] => {
    const seen = new Set<number>();
    const out: Business[] = [];
    for (let id = 1; id <= BUILDING_COUNT; id++) {
        const cell = board[id];
        if (!cell || cell.owner !== owner || !cell.shop || seen.has(id)) continue;
        const shop = cell.shop;
        const group: number[] = [];
        const stack = [id];
        seen.add(id);
        while (stack.length) {
            const cur = stack.pop() as number;
            group.push(cur);
            for (const nb of ADJ[cur]) {
                const c = board[nb];
                if (!seen.has(nb) && c && c.owner === owner && c.shop === shop) {
                    seen.add(nb);
                    stack.push(nb);
                }
            }
        }
        group.sort((a, b) => a - b);
        const max = SHOPS[shop].max;
        let rest = group;
        while (rest.length >= max) {
            out.push({ shop, size: max, complete: true, income: INCOME_COMPLETE[max], buildings: rest.slice(0, max) });
            rest = rest.slice(max);
        }
        if (rest.length > 0) {
            out.push({ shop, size: rest.length, complete: false, income: INCOME_INCOMPLETE[rest.length], buildings: rest });
        }
    }
    return out;
};

export const incomeOf = (board: Board, owner: string): number =>
    businessesOf(board, owner).reduce((n, b) => n + b.income, 0);

export const tilesOnBoard = (board: Board, owner: string): number => {
    let n = 0;
    for (let id = 1; id <= BUILDING_COUNT; id++) {
        if (board[id] && board[id].owner === owner && board[id].shop) n++;
    }
    return n;
};

export const buildingsOf = (board: Board, owner: string): number[] => {
    const out: number[] = [];
    for (let id = 1; id <= BUILDING_COUNT; id++) {
        if (board[id] && board[id].owner === owner) out.push(id);
    }
    return out;
};

/**
 * Best marginal income gain from placing one tile of `shop` on vacant building
 * `id` for `owner` (used for placement hints).
 */
export const placementGain = (board: Board, owner: string, id: number, shop: ShopType): number => {
    const before = incomeOf(board, owner);
    const copy = board.map(c => ({ ...c }));
    copy[id] = { owner, shop };
    return incomeOf(copy, owner) - before;
};

// ---------------------------------------------------------------------------
// Seeded RNG (mulberry32) so shuffles are reproducible from state.
// ---------------------------------------------------------------------------

export const nextRandom = (seed: number): [number, number] => {
    let t = (seed + 0x6D2B79F5) | 0;
    const nextSeed = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return [value, nextSeed];
};
