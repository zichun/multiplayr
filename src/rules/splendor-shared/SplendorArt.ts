/**
 * SplendorArt.ts
 * Shared iconography, soft pastel palettes, and deck-back card definitions for the
 * Splendor family of games (SplendorDuel + Splendor). Keeping the gem/coin/bonus
 * glyphs, the star / crown / scroll / castle glyphs, and the palettes in one place
 * means both games render the exact same jewels platform-wide (see DESIGN_GUIDE §10.9)
 * and there is a single source of truth to maintain.
 *
 * Game-specific art (SplendorDuel's ability + royal medallions, Splendor's noble
 * medallion) lives in each game's own `*Assets.ts`, which spreads these shared
 * icons and adds its extras.
 */

import { CardDefinition, Palette, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, makeIcon, path } from '../../client/lib/card-renderer/authoring';

// ==========================================
// 1. Color Palettes (Soft Pastel Variations)
// ==========================================
export const SPLENDOR_PALETTES: Record<string, Palette> = {
    blue: {
        id: 'splendor_blue',
        name: 'Bold Sapphire',
        background: '#ffffff',
        border: '#2f8bb0',
        primary: '#3d9dc4', // Bold Sapphire header band
        secondary: '#ffd062', // Gold accents
        accent: '#3d9dc4',
        charcoal: '#1e2530',
        text: '#12333f',
        panelBg: '#e4f2f8',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    red: {
        id: 'splendor_red',
        name: 'Bold Ruby',
        background: '#ffffff',
        border: '#e0504f',
        primary: '#ef6a6a', // Bold coral Ruby header band
        secondary: '#ffd062',
        accent: '#ef6a6a',
        charcoal: '#1e2530',
        text: '#4a1414',
        panelBg: '#fdeaea',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    green: {
        id: 'splendor_green',
        name: 'Bold Emerald',
        background: '#ffffff',
        border: '#20a978',
        primary: '#34c491', // Bold Emerald header band
        secondary: '#ffd062',
        accent: '#34c491',
        charcoal: '#1e2530',
        text: '#0f3b2a',
        panelBg: '#e6f7f0',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    white: {
        id: 'splendor_white',
        name: 'Bold Diamond',
        background: '#ffffff',
        border: '#aeb6c2',
        primary: '#d5dae2', // Cool steel Diamond header band
        secondary: '#ffd062',
        accent: '#aeb6c2',
        charcoal: '#1e2530',
        text: '#2b3340',
        panelBg: '#f2f4f7',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    black: {
        id: 'splendor_black',
        name: 'Bold Onyx',
        background: '#ffffff',
        border: '#835ec4',
        primary: '#9d7bd4', // Bold amethyst Onyx header band
        secondary: '#ffd062',
        accent: '#9d7bd4',
        charcoal: '#1e2530',
        text: '#2c1a45',
        panelBg: '#f0eafa',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    pearl: {
        id: 'splendor_pearl',
        name: 'Bold Pearl',
        background: '#ffffff',
        border: '#f0934f',
        primary: '#ffab6e', // Bold peach Pearl header band
        secondary: '#ffd062',
        accent: '#ffab6e',
        charcoal: '#1e2530',
        text: '#5a3010',
        panelBg: '#fff1e6',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    wild: {
        id: 'splendor_wild',
        name: 'Bold Joker',
        background: '#ffffff',
        border: '#c05fc0',
        primary: '#d878c8', // Bold magenta Joker header band
        secondary: '#ffd062',
        accent: '#d878c8',
        charcoal: '#1e2530',
        text: '#4a1245',
        panelBg: '#faeaf6',
        tertiary: '#ffabe1',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    gold: {
        id: 'splendor_gold',
        name: 'Bold Gold',
        background: '#ffffff',
        border: '#d3a92f',
        primary: '#e3b52e',
        secondary: '#d9a520',
        accent: '#d9a520',
        charcoal: '#4a3608',
        text: '#3f2f06',
        panelBg: '#faf1d6',
        tertiary: '#ffd3b6',
        success: '#2ec27e',
        danger: '#e01b24'
    },
    gray: {
        id: 'splendor_gray',
        name: 'Bold Grey',
        background: '#ffffff',
        border: '#7f8c99',
        primary: '#9aa7b4', // Bold slate Grey header band
        secondary: '#ffd062',
        accent: '#9aa7b4',
        charcoal: '#1e2530',
        text: '#2b3440',
        panelBg: '#eef1f4',
        tertiary: '#f1f5f9',
        success: '#2ec27e',
        danger: '#e01b24'
    }
};

// Resolve a soft palette from a colour key; falls back to neutral grey.
export function getSplendorPalette(color: string | null | undefined): Palette {
    if (!color) return SPLENDOR_PALETTES.gray;
    return SPLENDOR_PALETTES[color] || SPLENDOR_PALETTES.gray;
}

// ==========================================
// 2. Custom Flat Vector Geometric Iconography (shared)
// ==========================================
// Literal hex fills keep the brand gem colours stable across every card palette;
// palette keys ('primary', 'border', …) follow the host card's palette.
export const SPLENDOR_SHARED_ICONS: Record<string, IconObject> = {
    // --- NATIVE GEM ICONS (Full Color) ---
    gem_blue: {
        id: 'gem_blue',
        name: 'Sapphire',
        layers: [
            { id: 'c1', type: 'circle', x: 50, y: 35, scaleX: 0.45, scaleY: 0.45, fill: '#258fb4' },
            { id: 'c2', type: 'circle', x: 35, y: 62, scaleX: 0.45, scaleY: 0.45, fill: '#258fb4' },
            { id: 'c3', type: 'circle', x: 65, y: 62, scaleX: 0.45, scaleY: 0.45, fill: '#258fb4' },
            { id: 'c_mid', type: 'circle', x: 50, y: 51, scaleX: 0.2, scaleY: 0.2, fill: '#ffd175' }
        ]
    },
    gem_white: {
        id: 'gem_white',
        name: 'Diamond',
        layers: [
            { id: 's1', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.5, rotation: 0, fill: '#a0a1a5' },
            { id: 's2', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.5, rotation: 45, fill: '#a0a1a5' },
            { id: 'mid', type: 'circle', x: 50, y: 50, scaleX: 0.3, scaleY: 0.3, fill: '#ffffff' },
            { id: 'mid2', type: 'circle', x: 50, y: 50, scaleX: 0.15, scaleY: 0.15, fill: '#a0a1a5' }
        ]
    },
    gem_green: {
        id: 'gem_green',
        name: 'Emerald',
        layers: [
            { id: 'c1', type: 'circle', x: 50, y: 32, scaleX: 0.4, scaleY: 0.4, fill: '#2ec27e' },
            { id: 'c2', type: 'circle', x: 50, y: 68, scaleX: 0.4, scaleY: 0.4, fill: '#2ec27e' },
            { id: 'c3', type: 'circle', x: 32, y: 50, scaleX: 0.4, scaleY: 0.4, fill: '#2ec27e' },
            { id: 'c4', type: 'circle', x: 68, y: 50, scaleX: 0.4, scaleY: 0.4, fill: '#2ec27e' },
            { id: 'mid', type: 'circle', x: 50, y: 50, scaleX: 0.35, scaleY: 0.35, fill: '#ffd175' },
            { id: 'mid2', type: 'circle', x: 50, y: 50, scaleX: 0.18, scaleY: 0.18, fill: '#2ec27e' }
        ]
    },
    gem_red: {
        id: 'gem_red',
        name: 'Ruby',
        layers: [
            { id: 'r1', type: 'rectangle', x: 50, y: 36, scaleX: 0.25, scaleY: 0.4, rotation: 45, fill: '#e01b24' },
            { id: 'r2', type: 'rectangle', x: 50, y: 64, scaleX: 0.25, scaleY: 0.4, rotation: 45, fill: '#e01b24' },
            { id: 'r3', type: 'rectangle', x: 36, y: 50, scaleX: 0.4, scaleY: 0.25, rotation: 45, fill: '#e01b24' },
            { id: 'r4', type: 'rectangle', x: 64, y: 50, scaleX: 0.4, scaleY: 0.25, rotation: 45, fill: '#e01b24' },
            { id: 'mid', type: 'circle', x: 50, y: 50, scaleX: 0.2, scaleY: 0.2, fill: '#ffd175' }
        ]
    },
    gem_black: {
        id: 'gem_black',
        name: 'Onyx',
        layers: [
            { id: 'd1', type: 'rectangle', x: 50, y: 50, scaleX: 0.6, scaleY: 0.8, rotation: 45, fill: '#241f31' },
            { id: 'd2', type: 'rectangle', x: 50, y: 50, scaleX: 0.4, scaleY: 0.6, rotation: 45, fill: '#ffffff' },
            { id: 'd3', type: 'rectangle', x: 50, y: 50, scaleX: 0.2, scaleY: 0.3, rotation: 45, fill: '#241f31' }
        ]
    },
    gem_pearl: {
        id: 'gem_pearl',
        name: 'Pearl',
        layers: [
            { id: 'p_base', type: 'circle', x: 50, y: 50, scaleX: 0.75, scaleY: 0.75, fill: '#e5b46e' },
            { id: 'p_inner1', type: 'circle', x: 50, y: 50, scaleX: 0.62, scaleY: 0.62, fill: '#ffffff' },
            { id: 'p_inner2', type: 'circle', x: 50, y: 40, scaleX: 0.4, scaleY: 0.2, fill: '#ffd175' },
            { id: 'p_inner3', type: 'circle', x: 50, y: 60, scaleX: 0.4, scaleY: 0.2, fill: '#ffd175' },
            { id: 'p_inner4', type: 'circle', x: 50, y: 50, scaleX: 0.32, scaleY: 0.32, fill: '#e5b46e' }
        ]
    },
    gem_gold: {
        id: 'gem_gold',
        name: 'Gold',
        layers: [
            { id: 'g_base', type: 'circle', x: 50, y: 50, scaleX: 0.78, scaleY: 0.78, fill: '#f6d32d' },
            { id: 'g_ring', type: 'circle', x: 50, y: 50, scaleX: 0.6, scaleY: 0.6, fill: '#ffffff' },
            { id: 'g_inner', type: 'rectangle', x: 50, y: 50, scaleX: 0.28, scaleY: 0.28, rotation: 45, fill: '#f6d32d' }
        ]
    },
    // Prismatic 5-facet wildcard gem (Ruby, Sapphire, Emerald, Onyx, Gold around a bright crystal core)
    gem_wild: makeIcon('gem_wild', [
        path('M 50 50 L 50 10 L 84 36 Z', '#e0433f'),
        path('M 50 50 L 84 36 L 72 82 Z', '#2f93c2'),
        path('M 50 50 L 72 82 L 28 82 Z', '#2eb87a'),
        path('M 50 50 L 28 82 L 16 36 Z', '#7a5fb0'),
        path('M 50 50 L 16 36 L 50 10 Z', '#f2b705'),
        path('M 50 32 L 66 44 L 60 64 L 40 64 L 34 44 Z', '#ffffff'),
        path('M 50 40 L 59 47 L 55 58 L 45 58 L 41 47 Z', '#f5effc')
    ]),

    // --- FAINT ART SILHOUETTE ICONS (Faint Colored Circle + Solid White Silhouette) ---
    gem_blue_silhouette: {
        id: 'gem_blue_silhouette',
        name: 'Sapphire Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'c1', type: 'circle', x: 50, y: 35, scaleX: 0.45, scaleY: 0.45, fill: '#ffffff' },
            { id: 'c2', type: 'circle', x: 35, y: 62, scaleX: 0.45, scaleY: 0.45, fill: '#ffffff' },
            { id: 'c3', type: 'circle', x: 65, y: 62, scaleX: 0.45, scaleY: 0.45, fill: '#ffffff' }
        ]
    },
    gem_white_silhouette: {
        id: 'gem_white_silhouette',
        name: 'Diamond Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 's1', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.5, rotation: 0, fill: '#ffffff' },
            { id: 's2', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.5, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_green_silhouette: {
        id: 'gem_green_silhouette',
        name: 'Emerald Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'c1', type: 'circle', x: 50, y: 32, scaleX: 0.4, scaleY: 0.4, fill: '#ffffff' },
            { id: 'c2', type: 'circle', x: 50, y: 68, scaleX: 0.4, scaleY: 0.4, fill: '#ffffff' },
            { id: 'c3', type: 'circle', x: 32, y: 50, scaleX: 0.4, scaleY: 0.4, fill: '#ffffff' },
            { id: 'c4', type: 'circle', x: 68, y: 50, scaleX: 0.4, scaleY: 0.4, fill: '#ffffff' }
        ]
    },
    gem_red_silhouette: {
        id: 'gem_red_silhouette',
        name: 'Ruby Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'r1', type: 'rectangle', x: 50, y: 36, scaleX: 0.25, scaleY: 0.4, rotation: 45, fill: '#ffffff' },
            { id: 'r2', type: 'rectangle', x: 50, y: 64, scaleX: 0.25, scaleY: 0.4, rotation: 45, fill: '#ffffff' },
            { id: 'r3', type: 'rectangle', x: 36, y: 50, scaleX: 0.4, scaleY: 0.25, rotation: 45, fill: '#ffffff' },
            { id: 'r4', type: 'rectangle', x: 64, y: 50, scaleX: 0.4, scaleY: 0.25, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_black_silhouette: {
        id: 'gem_black_silhouette',
        name: 'Onyx Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'd1', type: 'rectangle', x: 50, y: 50, scaleX: 0.6, scaleY: 0.8, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_pearl_silhouette: {
        id: 'gem_pearl_silhouette',
        name: 'Pearl Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'p_base', type: 'circle', x: 50, y: 50, scaleX: 0.75, scaleY: 0.75, fill: '#ffffff' }
        ]
    },
    // Watermark: faint circle + crisp white 5-point prismatic crystal matching gem_wild_bonus
    gem_wild_silhouette: makeIcon('gem_wild_silhouette', [
        { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
        path('M 50 18 L 62 36 L 82 40 L 68 56 L 72 78 L 50 68 L 28 78 L 32 56 L 18 40 L 38 36 Z', '#ffffff'),
        path('M 50 36 L 61 45 L 57 59 L 43 59 L 39 45 Z', 'primary', { opacity: 0.35 })
    ]),
    star_silhouette: {
        id: 'star_silhouette',
        name: 'Star Silhouette',
        layers: [
            { id: 'bg', type: 'circle', x: 50, y: 50, scaleX: 1.6, scaleY: 1.6, fill: 'primary', opacity: 0.22 },
            { id: 'st1', type: 'triangle', x: 50, y: 43, scaleX: 0.5, scaleY: 0.5, rotation: 0, fill: '#ffffff' },
            { id: 'st2', type: 'triangle', x: 50, y: 57, scaleX: 0.5, scaleY: 0.5, rotation: 180, fill: '#ffffff' }
        ]
    },

    // --- COIN COST ICONS (Solid token-colored disc, gem glyph knocked out as white negative space) ---
    gem_blue_coin: {
        id: 'gem_blue_coin', name: 'Sapphire Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#2f93c2' },
            { id: 's1', type: 'circle', x: 50, y: 36, scaleX: 0.42, scaleY: 0.42, fill: '#ffffff' },
            { id: 's2', type: 'circle', x: 36, y: 62, scaleX: 0.42, scaleY: 0.42, fill: '#ffffff' },
            { id: 's3', type: 'circle', x: 64, y: 62, scaleX: 0.42, scaleY: 0.42, fill: '#ffffff' }
        ]
    },
    gem_white_coin: {
        id: 'gem_white_coin', name: 'Diamond Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#9ca3ad' },
            { id: 's1', type: 'rectangle', x: 50, y: 50, scaleX: 0.46, scaleY: 0.46, rotation: 0, fill: '#ffffff' },
            { id: 's2', type: 'rectangle', x: 50, y: 50, scaleX: 0.46, scaleY: 0.46, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_green_coin: {
        id: 'gem_green_coin', name: 'Emerald Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#2eb87a' },
            { id: 's1', type: 'circle', x: 50, y: 33, scaleX: 0.37, scaleY: 0.37, fill: '#ffffff' },
            { id: 's2', type: 'circle', x: 50, y: 67, scaleX: 0.37, scaleY: 0.37, fill: '#ffffff' },
            { id: 's3', type: 'circle', x: 33, y: 50, scaleX: 0.37, scaleY: 0.37, fill: '#ffffff' },
            { id: 's4', type: 'circle', x: 67, y: 50, scaleX: 0.37, scaleY: 0.37, fill: '#ffffff' }
        ]
    },
    gem_red_coin: {
        id: 'gem_red_coin', name: 'Ruby Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#e0433f' },
            { id: 'r1', type: 'rectangle', x: 50, y: 37, scaleX: 0.22, scaleY: 0.36, rotation: 45, fill: '#ffffff' },
            { id: 'r2', type: 'rectangle', x: 50, y: 63, scaleX: 0.22, scaleY: 0.36, rotation: 45, fill: '#ffffff' },
            { id: 'r3', type: 'rectangle', x: 37, y: 50, scaleX: 0.36, scaleY: 0.22, rotation: 45, fill: '#ffffff' },
            { id: 'r4', type: 'rectangle', x: 63, y: 50, scaleX: 0.36, scaleY: 0.22, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_black_coin: {
        id: 'gem_black_coin', name: 'Onyx Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#7a5fb0' },
            { id: 'd1', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.72, rotation: 45, fill: '#ffffff' }
        ]
    },
    gem_pearl_coin: {
        id: 'gem_pearl_coin', name: 'Pearl Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#d8a35e' },
            { id: 'p1', type: 'circle', x: 50, y: 50, scaleX: 0.52, scaleY: 0.52, fill: '#ffffff' }
        ]
    },
    gem_gold_coin: {
        id: 'gem_gold_coin', name: 'Gold Coin',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#f2c419' },
            { id: 'ring', type: 'circle', x: 50, y: 50, scaleX: 1.1, scaleY: 1.1, fill: 'none', stroke: '#ffffff', strokeWidth: 5 },
            { id: 's1', type: 'rectangle', x: 50, y: 50, scaleX: 0.4, scaleY: 0.4, rotation: 45, fill: '#ffffff' }
        ]
    },

    // --- HEADER BONUS ICONS (White disc, gem glyph knocked out as accent-colored negative space) ---
    gem_blue_bonus: {
        id: 'gem_blue_bonus', name: 'Sapphire Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 's1', type: 'circle', x: 50, y: 36, scaleX: 0.42, scaleY: 0.42, fill: 'primary' },
            { id: 's2', type: 'circle', x: 36, y: 62, scaleX: 0.42, scaleY: 0.42, fill: 'primary' },
            { id: 's3', type: 'circle', x: 64, y: 62, scaleX: 0.42, scaleY: 0.42, fill: 'primary' }
        ]
    },
    gem_white_bonus: {
        id: 'gem_white_bonus', name: 'Diamond Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 'ring', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: 'none', stroke: 'border', strokeWidth: 2 },
            { id: 's1', type: 'rectangle', x: 50, y: 50, scaleX: 0.46, scaleY: 0.46, rotation: 0, fill: 'primary' },
            { id: 's2', type: 'rectangle', x: 50, y: 50, scaleX: 0.46, scaleY: 0.46, rotation: 45, fill: 'primary' }
        ]
    },
    gem_green_bonus: {
        id: 'gem_green_bonus', name: 'Emerald Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 's1', type: 'circle', x: 50, y: 33, scaleX: 0.37, scaleY: 0.37, fill: 'primary' },
            { id: 's2', type: 'circle', x: 50, y: 67, scaleX: 0.37, scaleY: 0.37, fill: 'primary' },
            { id: 's3', type: 'circle', x: 33, y: 50, scaleX: 0.37, scaleY: 0.37, fill: 'primary' },
            { id: 's4', type: 'circle', x: 67, y: 50, scaleX: 0.37, scaleY: 0.37, fill: 'primary' }
        ]
    },
    gem_red_bonus: {
        id: 'gem_red_bonus', name: 'Ruby Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 'r1', type: 'rectangle', x: 50, y: 37, scaleX: 0.22, scaleY: 0.36, rotation: 45, fill: 'primary' },
            { id: 'r2', type: 'rectangle', x: 50, y: 63, scaleX: 0.22, scaleY: 0.36, rotation: 45, fill: 'primary' },
            { id: 'r3', type: 'rectangle', x: 37, y: 50, scaleX: 0.36, scaleY: 0.22, rotation: 45, fill: 'primary' },
            { id: 'r4', type: 'rectangle', x: 63, y: 50, scaleX: 0.36, scaleY: 0.22, rotation: 45, fill: 'primary' }
        ]
    },
    gem_black_bonus: {
        id: 'gem_black_bonus', name: 'Onyx Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 'd1', type: 'rectangle', x: 50, y: 50, scaleX: 0.5, scaleY: 0.72, rotation: 45, fill: 'primary' }
        ]
    },
    gem_pearl_bonus: {
        id: 'gem_pearl_bonus', name: 'Pearl Bonus',
        layers: [
            { id: 'disc', type: 'circle', x: 50, y: 50, scaleX: 1.9, scaleY: 1.9, fill: '#ffffff' },
            { id: 'p1', type: 'circle', x: 50, y: 50, scaleX: 0.52, scaleY: 0.52, fill: 'primary' }
        ]
    },
    // White coin + crisp 5-facet prismatic gem wheel (unmistakably "any gem colour")
    gem_wild_bonus: makeIcon('gem_wild_bonus', [
        dot(50, 50, 47.5, '#ffffff'),
        path('M 50 50 L 50 14 L 83 38 Z', '#e0433f'),
        path('M 50 50 L 83 38 L 71 79 Z', '#2f93c2'),
        path('M 50 50 L 71 79 L 29 79 Z', '#2eb87a'),
        path('M 50 50 L 29 79 L 17 38 Z', '#7a5fb0'),
        path('M 50 50 L 17 38 L 50 14 Z', '#f2b705'),
        path('M 50 34 L 65 45 L 59 62 L 41 62 L 35 45 Z', '#ffffff'),
        dot(50, 50, 6.5, '#6c5ce7')
    ]),

    // --- OTHERS ---
    // Flared 3-point royal crown with tall center peak, pearl finials, and jewelled band.
    crown: makeIcon('crown', [
        path('M 20 73 L 12 32 L 34 51 L 50 22 L 66 51 L 88 32 L 80 73 Z', '#f6b928'),
        path('M 50 22 L 66 51 L 88 32 L 80 73 L 50 73 Z', '#e39610'),
        dot(50, 19, 7, '#ffd766'),
        dot(13, 30, 6, '#ffd766'),
        dot(87, 30, 6, '#e39610'),
        path('M 20 76 L 80 76 L 80 88 L 20 88 Z', '#c9780a'),
        dot(50, 82, 3.8, '#fff4cc'),
        dot(33, 82, 3, '#ffd766'),
        dot(67, 82, 3, '#ffd766')
    ]),

    // Solid flat badge glyph (prestige), matching the crown icon style.
    star: {
        id: 'star',
        name: 'Star',
        layers: [
            { id: 'star_shape', type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, fill: '#ffce4d', customPath: 'M 50 8 L 63 37 L 94 37 L 69 57 L 79 88 L 50 68 L 21 88 L 31 57 L 6 37 L 37 37 Z' }
        ]
    },

    // Rolled parchment privilege scroll with connected cylinders, crimson ribbon, and wax seal.
    scroll: makeIcon('scroll', [
        box(50, 50, 52, 58, '#f6e7c4'),
        box(69, 50, 14, 58, '#e6cfa0'),
        // Top connected roller with curled end-caps
        box(50, 20, 64, 15, '#c99338'),
        dot(18, 20, 7.5, '#b37d24'),
        dot(82, 20, 7.5, '#d9a74c'),
        dot(82, 20, 3.2, '#7d5418'),
        // Bottom connected roller with curled end-caps
        box(50, 80, 64, 15, '#c99338'),
        dot(18, 80, 7.5, '#b37d24'),
        dot(82, 80, 7.5, '#d9a74c'),
        dot(82, 80, 3.2, '#7d5418'),
        // Crimson ribbon & wax seal
        box(50, 50, 56, 10, '#d64545'),
        dot(50, 50, 11.5, '#c42f2f'),
        dot(50, 50, 5.2, '#ffd166')
    ]),
    lock: {
        id: 'lock',
        name: 'Lock',
        layers: [
            { id: 'lk_body', type: 'rectangle', x: 50, y: 62, scaleX: 0.5, scaleY: 0.34, fill: '#8a6bd0' },
            { id: 'lk_shackle', type: 'arch', x: 50, y: 42, scaleX: 0.3, scaleY: 0.34, fill: 'none', stroke: '#8a6bd0', strokeWidth: 7 },
            { id: 'lk_hole', type: 'circle', x: 50, y: 60, scaleX: 0.12, scaleY: 0.12, fill: '#ffffff' }
        ]
    },

    // Tier castles: the number of towers encodes the pyramid level (1 / 2 / 3).
    // Towers overlap the wall body (no floating gaps); one flat white silhouette.
    castle_1: {
        id: 'castle_1',
        name: 'Castle I',
        layers: [
            { id: 'cas_base', type: 'rectangle', x: 50, y: 60, scaleX: 0.66, scaleY: 0.42, fill: '#ffffff' },
            { id: 'cas_t1', type: 'rectangle', x: 50, y: 42, scaleX: 0.18, scaleY: 0.5, fill: '#ffffff' }
        ]
    },
    castle_2: {
        id: 'castle_2',
        name: 'Castle II',
        layers: [
            { id: 'cas_base', type: 'rectangle', x: 50, y: 60, scaleX: 0.66, scaleY: 0.42, fill: '#ffffff' },
            { id: 'cas_t1', type: 'rectangle', x: 41, y: 42, scaleX: 0.15, scaleY: 0.48, fill: '#ffffff' },
            { id: 'cas_t2', type: 'rectangle', x: 59, y: 42, scaleX: 0.15, scaleY: 0.48, fill: '#ffffff' }
        ]
    },
    castle_3: {
        id: 'castle_3',
        name: 'Castle III',
        layers: [
            { id: 'cas_base', type: 'rectangle', x: 50, y: 60, scaleX: 0.66, scaleY: 0.42, fill: '#ffffff' },
            { id: 'cas_t1', type: 'rectangle', x: 38, y: 42, scaleX: 0.14, scaleY: 0.46, fill: '#ffffff' },
            { id: 'cas_t2', type: 'rectangle', x: 50, y: 42, scaleX: 0.14, scaleY: 0.46, fill: '#ffffff' },
            { id: 'cas_t3', type: 'rectangle', x: 62, y: 42, scaleX: 0.14, scaleY: 0.46, fill: '#ffffff' }
        ]
    }
};

// ==========================================
// 3. Shared deck-back card definition (single amethyst-slate back for every tier;
// the tier is read from the tower count on the castle glyph).
// ==========================================
export const DECK_BACK_PALETTE: Palette = {
    id: 'splendor_deck',
    name: 'Deck Back',
    background: '#ffffff',
    border: '#2a2340',
    primary: '#4a4363', // deep amethyst-slate, uniform across all tiers
    secondary: '#ffd062',
    accent: '#4a4363',
    charcoal: '#1e2530',
    text: '#ffffff',
    panelBg: '#ffffff',
    tertiary: '#ffabe1',
    success: '#2ec27e',
    danger: '#e01b24'
};

export function getDeckBackDefinition(level: number): CardDefinition {
    const castleId = level <= 1 ? 'castle_1' : level === 2 ? 'castle_2' : 'castle_3';

    return {
        id: `deck-back-L${level}`,
        name: `Deck Level ${level}`,
        widthMm: 63.5,
        heightMm: 88.9,
        borderRadiusMm: 4,
        palette: DECK_BACK_PALETTE,
        backIconId: castleId,
        backIconScaling: 1.2,
        backBgColor: 'primary',
        borderWidth: 0
    };
}
