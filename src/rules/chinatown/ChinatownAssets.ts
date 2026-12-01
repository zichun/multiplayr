/**
 * ChinatownAssets.ts — shop colours and the vector icon set for Chinatown.
 *
 * Shops are grouped by the size of a complete business, one hue family each:
 * greens need 3, blues 4, reds 5, golds 6. Every shop also has its own silhouette.
 * Icons use the palette key 'primary' (takes the tile's ink) and 'background'
 * (knock-outs, takes the tile's colour).
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, line, makeIcon, oval, path } from '../../client/lib/card-renderer/authoring';
import { ShopType } from './ChinatownData';

export const INK = '#231c1a';

export const SHOP_TONES: Record<ShopType, { color: string; ink: string }> = {
    photo: { color: '#b4e0b4', ink: '#14401d' },
    teahouse: { color: '#79c98b', ink: '#0d3315' },
    seafood: { color: '#3b9a5b', ink: '#ffffff' },
    jewellery: { color: '#b3d6f4', ink: '#0d2c4d' },
    tropicalfish: { color: '#6cb0e6', ink: '#08223d' },
    florist: { color: '#2f72b8', ink: '#ffffff' },
    takeout: { color: '#f7b5a3', ink: '#4a130a' },
    laundry: { color: '#ec7d66', ink: '#360c04' },
    dimsum: { color: '#c23b2e', ink: '#ffffff' },
    antiques: { color: '#f8e0a0', ink: '#4a3608' },
    factory: { color: '#e8bd58', ink: '#3a2a04' },
    restaurant: { color: '#ad7d26', ink: '#ffffff' },
};

const P = 'primary', B = 'background';

const around = (n: number, cx: number, cy: number, r: number, fn: (x: number, y: number, deg: number) => IconLayer): IconLayer[] =>
    Array.from({ length: n }, (_, i) => {
        const deg = (360 / n) * i, a = deg * Math.PI / 180;
        return fn(cx + r * Math.sin(a), cy - r * Math.cos(a), deg);
    });

const SHOP_ART: Record<ShopType, IconLayer[]> = {
    photo: [
        path('M 34 24 L 40 14 L 60 14 L 66 24 L 84 24 C 89 24 92 27 92 32 L 92 78 C 92 83 89 86 84 86 L 16 86 C 11 86 8 83 8 78 L 8 32 C 8 27 11 24 16 24 Z', P),
        dot(50, 55, 22, B), dot(50, 55, 14, P), dot(80, 36, 4.5, B)
    ],
    teahouse: [
        line('M 72 50 C 96 42 96 78 70 76', P, 8),
        path('M 28 52 L 6 38 L 12 32 L 34 42 Z', P),
        path('M 22 52 C 22 36 78 36 78 52 C 78 74 70 88 50 88 C 30 88 22 74 22 52 Z', P),
        dot(50, 24, 8, P), path('M 32 38 C 34 28 66 28 68 38 Z', P),
        line('M 25 52 L 75 52', B, 4)
    ],
    seafood: [
        line('M 30 62 L 8 72 M 32 72 L 14 88 M 70 62 L 92 72 M 68 72 L 86 88', P, 6),
        line('M 28 54 L 18 40 M 72 54 L 82 40', P, 7),
        dot(18, 28, 16, P), path('M 18 28 L 10 8 L 30 10 Z', B), dot(82, 28, 16, P), path('M 82 28 L 90 8 L 70 10 Z', B),
        oval(50, 64, 28, 21, P), dot(41, 40, 6, P), dot(59, 40, 6, P), line('M 41 42 L 43 52 M 59 42 L 57 52', P, 4),
        line('M 42 70 C 46 76 54 76 58 70', B, 4)
    ],
    jewellery: [
        dot(50, 66, 30, P), dot(50, 66, 20, B),
        path('M 36 6 L 64 6 L 76 20 L 50 46 L 24 20 Z', P), line('M 26 20 L 74 20 M 42 7 L 38 20 L 50 43 L 62 20 L 58 7', B, 3)
    ],
    tropicalfish: [
        path('M 66 50 L 96 22 C 90 40 90 60 96 78 Z', P),
        path('M 4 52 C 16 22 52 14 76 50 C 52 88 16 82 4 52 Z', P),
        path('M 34 22 C 46 8 58 8 64 14 L 52 28 Z', P),
        line('M 44 24 C 54 40 54 64 44 80 M 60 32 C 66 44 66 58 60 70', B, 5), dot(22, 46, 5, B)
    ],
    florist: [
        line('M 50 52 L 50 96', P, 6), path('M 50 88 C 60 68 78 66 88 70 C 82 84 68 92 50 88 Z', P), path('M 50 92 C 40 76 24 74 14 78 C 20 90 34 96 50 92 Z', P),
        ...around(6, 50, 34, 19, (x, y) => dot(x, y, 12, P)), dot(50, 34, 14, P), dot(50, 34, 9, B)
    ],
    takeout: [
        line('M 28 32 C 30 4 70 4 72 32', P, 5),
        path('M 12 36 L 88 36 L 78 92 L 22 92 Z', P), path('M 12 36 L 28 26 L 72 26 L 88 36 Z', P),
        line('M 14 37 L 86 37', B, 4),
        path('M 50 50 L 70 62 L 62 62 L 62 78 L 38 78 L 38 62 L 30 62 Z', B)
    ],
    laundry: [
        path('M 32 12 L 42 12 C 44 22 56 22 58 12 L 68 12 L 94 28 L 82 50 L 72 44 L 72 90 L 28 90 L 28 44 L 18 50 L 6 28 Z', P),
        dot(50, 46, 4, B), dot(50, 60, 4, B), dot(50, 74, 4, B)
    ],
    dimsum: [
        dot(30, 36, 15, P), dot(70, 36, 15, P), dot(50, 30, 18, P),
        line('M 44 22 L 50 16 L 56 22', B, 3.5),
        box(50, 48, 92, 10, P), box(50, 65, 80, 20, P), box(50, 87, 80, 14, P),
        line('M 26 56 L 26 74 M 42 56 L 42 74 M 58 56 L 58 74 M 74 56 L 74 74', B, 4)
    ],
    antiques: [
        path('M 36 6 L 64 6 L 64 14 L 59 18 C 58 30 84 40 82 62 C 80 78 68 84 64 88 L 64 94 L 36 94 L 36 88 C 32 84 20 78 18 62 C 16 40 42 30 41 18 L 36 14 Z', P),
        line('M 21 52 L 79 52 M 22 70 L 78 70', B, 4), path('M 50 54 L 57 61 L 50 68 L 43 61 Z', B), path('M 30 54 L 37 61 L 30 68 L 23 61 Z', B), path('M 70 54 L 77 61 L 70 68 L 63 61 Z', B)
    ],
    factory: [
        path('M 8 92 L 8 50 L 32 34 L 32 50 L 56 34 L 56 50 L 70 42 L 73 8 L 87 8 L 92 92 Z', P),
        box(24, 72, 12, 14, B), box(46, 72, 12, 14, B), box(68, 72, 12, 14, B)
    ],
    restaurant: [
        line('M 58 48 L 84 4 M 70 48 L 96 10', P, 6),
        path('M 20 48 C 20 30 34 30 36 38 C 40 26 54 28 54 38 C 60 30 70 36 70 48 Z', P),
        path('M 6 50 L 94 50 C 94 72 82 84 68 88 L 68 94 L 32 94 L 32 88 C 18 84 6 72 6 50 Z', P),
        line('M 12 60 L 88 60', B, 4)
    ],
};

const UI: Record<string, IconLayer[]> = {
    cash: [path('M 6 24 L 94 24 L 94 76 L 6 76 Z', P), dot(50, 50, 16, B), dot(50, 50, 8, P), dot(18, 50, 5, B), dot(82, 50, 5, B)],
    income: [box(20, 76, 18, 32, P), box(50, 66, 18, 52, P), box(80, 54, 18, 76, P), path('M 8 46 L 44 18 L 40 8 L 64 8 L 58 32 L 50 26 L 16 54 Z', P)],
    tile: [path('M 22 8 L 78 8 C 84 8 88 12 88 18 L 88 82 C 88 88 84 92 78 92 L 22 92 C 16 92 12 88 12 82 L 12 18 C 12 12 16 8 22 8 Z', P), dot(50, 50, 20, B), dot(50, 50, 10, P)],
    building: [path('M 4 30 C 26 26 40 18 50 6 C 60 18 74 26 96 30 L 90 38 L 84 38 L 84 92 L 16 92 L 16 38 L 10 38 Z', P), box(50, 76, 18, 32, B), box(30, 54, 12, 14, B), box(70, 54, 12, 14, B)],
    deed: [path('M 18 6 L 64 6 L 84 26 L 84 94 L 18 94 Z', P), line('M 32 36 L 70 36 M 32 50 L 70 50', B, 6), dot(60, 74, 10, B)],
    swap: [path('M 6 36 L 32 10 L 32 27 L 80 27 L 80 45 L 32 45 L 32 62 Z', P), path('M 94 66 L 68 40 L 68 57 L 20 57 L 20 75 L 68 75 L 68 92 Z', P)],
    build: [path('M 12 22 L 30 8 L 62 8 C 74 8 80 16 84 26 L 70 26 L 62 34 L 62 40 L 38 40 L 38 34 L 24 34 Z', P), box(50, 68, 17, 54, P)],
    check: [path('M 10 52 L 25 37 L 42 54 L 76 17 L 91 32 L 42 84 Z', P)],
    cross: [box(50, 50, 18, 92, P, 45), box(50, 50, 18, 92, P, -45)],
    wait: [dot(50, 50, 42, P), line('M 50 26 L 50 52 L 68 62', B, 8)],
    undo: [path('M 6 40 L 38 10 L 38 28 C 74 26 94 46 92 88 C 82 64 66 54 38 54 L 38 70 Z', P)],
    star: [path('M 50 5 L 62.5 35 L 95 37.5 L 70 58.5 L 78 90 L 50 72.5 L 22 90 L 30 58.5 L 5 37.5 L 37.5 35 Z', P)],
    trophy: [path('M 24 8 L 76 8 L 76 18 L 94 18 C 94 42 84 52 70 54 C 66 62 60 66 56 68 L 56 80 L 72 80 L 72 92 L 28 92 L 28 80 L 44 80 L 44 68 C 40 66 34 62 30 54 C 16 52 6 42 6 18 L 24 18 Z', P), path('M 14 26 L 24 26 L 26 44 C 18 40 15 34 14 26 Z', B), path('M 86 26 L 76 26 L 74 44 C 82 40 85 34 86 26 Z', B)],
    secret: [path('M 24 44 L 24 34 C 24 2 76 2 76 34 L 76 44 L 86 44 L 86 94 L 14 94 L 14 44 Z', P), path('M 37 44 L 37 34 C 37 18 63 18 63 34 L 63 44 Z', B), dot(50, 66, 7, B), box(50, 76, 6, 14, B)],
    lantern: [box(50, 10, 5, 16, P), box(50, 20, 36, 8, P), oval(50, 50, 38, 28, P), box(50, 80, 36, 8, P), box(50, 91, 6, 16, P), line('M 34 24 C 26 40 26 60 34 76 M 66 24 C 74 40 74 60 66 76 M 50 22 L 50 78', B, 4)],
    info: [dot(50, 50, 42, P), dot(50, 28, 7, B), box(50, 60, 12, 36, B)],
};

export const CT_ICONS: Record<string, IconObject> = {};
(Object.keys(SHOP_ART) as ShopType[]).forEach(t => { CT_ICONS[t] = makeIcon(t, SHOP_ART[t]); });
Object.keys(UI).forEach(id => { CT_ICONS[id] = makeIcon(id, UI[id]); });
