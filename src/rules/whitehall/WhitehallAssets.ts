/**
 * WhitehallAssets.ts - Palette and flat geometric vector icon set for Whitehall Mystery.
 *
 * Every icon is authored in the 0-100 card-renderer viewBox using `primary`
 * (inherits surrounding colour) and `background` (knock-out cutouts), so all
 * pieces stay crisp, cohesive, and playable in greyscale.
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, makeIcon, oval, path } from '../../client/lib/card-renderer/authoring';
import { InvestigatorColor, SpecialMoveType } from './WhitehallData';

export const WH_COLORS = {
    ink: '#27222d',
    muted: '#6e6573',
    paper: '#f6f1e7',
    panel: '#ffffff',
    soft: '#efe8dc',
    line: '#e2d7c5',
    house: '#2f3b52',
    jack: '#231f2b',
    discovery: '#b92b3a',
    discoverySoft: '#f8d5d8',
    clue: '#e09b14',
    clueSoft: '#fcebc2',
    water: '#cde3e8',
    waterDeep: '#2a7899',
    alley: '#8f5f34',
    coach: '#52456e',
};

export interface InvestigatorTone {
    fill: string;
    deep: string;
    ink: string;
    label: string;
}

export const INV_TONES: Record<InvestigatorColor, InvestigatorTone> = {
    yellow: { fill: '#fae5aa', deep: '#cf9112', ink: '#634304', label: 'Yellow' },
    blue: { fill: '#cbe0f6', deep: '#2a6dad', ink: '#143c64', label: 'Blue' },
    red: { fill: '#f6cdca', deep: '#c03b38', ink: '#691b19', label: 'Red' },
};

export const SPECIAL_TONES: Record<SpecialMoveType, { fill: string; deep: string; ink: string; label: string }> = {
    coach: { fill: '#e1dcf2', deep: '#52456e', ink: '#2d2440', label: 'Coach' },
    alley: { fill: '#f1e1cf', deep: '#8f5f34', ink: '#4e3116', label: 'Alley' },
    boat: { fill: '#cce4ee', deep: '#2a7899', ink: '#16455a', label: 'Boat' },
};

const P = 'primary';
const B = 'background';

const RAW_ICONS: Record<string, IconLayer[]> = {
    // Jack's Victorian top hat
    tophat: [
        path('M 27 14 L 73 14 L 68 68 L 32 68 Z', P),
        path('M 10 68 C 10 64 16 62 24 62 L 76 62 C 84 62 90 64 90 68 C 90 76 80 82 50 82 C 20 82 10 76 10 68 Z', P),
        box(50, 56, 40, 8, B),
    ],

    // Yellow Investigator (#1): Magnifying glass (journalist)
    inv_yellow: [
        dot(44, 42, 28, P),
        dot(44, 42, 16, B),
        path('M 60 58 L 69 50 L 90 75 C 93 79 92 85 88 88 C 84 91 78 90 75 86 Z', P),
    ],

    // Blue Investigator (#2): Victorian policeman's helmet
    inv_blue: [
        dot(50, 17, 8, P),
        dot(50, 44, 26, P),
        box(50, 52, 52, 16, P),
        path('M 10 62 C 10 56 26 54 50 54 C 74 54 90 56 90 62 C 90 71 72 78 50 78 C 28 78 10 71 10 62 Z', P),
        dot(50, 43, 8, B),
    ],

    // Red Investigator (#3): Police surgeon crest (bag + cross)
    inv_red: [
        path('M 36 22 C 36 14 42 10 50 10 C 58 10 64 14 64 22 L 64 30 L 56 30 L 56 22 C 56 19 54 17 50 17 C 46 17 44 19 44 22 L 44 30 L 36 30 Z', P),
        path('M 16 28 L 84 28 C 89 28 92 32 92 37 L 92 78 C 92 83 89 86 84 86 L 16 86 C 11 86 8 83 8 78 L 8 37 C 8 32 11 28 16 28 Z', P),
        box(50, 57, 12, 34, B),
        box(50, 57, 34, 12, B),
    ],

    // Special Move: Coach (Victorian hansom carriage)
    coach: [
        path('M 22 24 L 78 24 C 82 24 85 27 85 32 L 85 60 L 15 60 L 15 32 C 15 27 18 24 22 24 Z', P),
        box(34, 41, 18, 16, B),
        box(66, 41, 18, 16, B),
        box(50, 62, 82, 8, P),
        dot(28, 74, 14, P),
        dot(28, 74, 6, B),
        dot(72, 74, 14, P),
        dot(72, 74, 6, B),
    ],

    // Special Move: Alley (gaslamp lantern)
    alley: [
        path('M 36 10 L 64 10 L 60 26 L 40 26 Z', P),
        path('M 24 22 L 76 22 L 66 64 L 34 64 Z', P),
        path('M 34 29 L 66 29 L 60 56 L 40 56 Z', B),
        oval(50, 44, 6.5, 11, P),
        box(50, 75, 11, 28, P),
        box(50, 88, 38, 9, P),
    ],

    // Special Move: Boat (skiff on waves)
    boat: [
        path('M 10 46 L 90 46 L 76 68 L 24 68 Z', P),
        box(50, 34, 8, 26, P),
        path('M 54 14 L 80 40 L 54 40 Z', P),
        path('M 10 80 C 20 72 30 72 40 80 C 50 88 60 88 70 80 C 78 74 84 74 90 78 L 90 86 C 84 82 78 82 70 88 C 60 95 50 95 40 88 C 30 80 20 80 10 88 Z', P),
    ],

    // Mystery / face-down special tile (Murderer at Large)
    mystery_tile: [
        path('M 18 12 L 82 12 C 86 12 88 14 88 18 L 88 82 C 88 86 86 88 82 88 L 18 88 C 14 88 12 86 12 82 L 12 18 C 12 14 14 12 18 12 Z', P),
        path('M 38 38 C 38 29 44 25 51 25 C 59 25 65 30 65 37 C 65 44 60 47 54 51 L 54 58 L 45 58 L 45 48 C 51 44 55 42 55 37 C 55 34 53 32 50 32 C 47 32 45 34 45 38 Z', B),
        dot(50, 70, 5.5, B),
    ],

    // Yellow Clue marker (radiant pin / spark)
    clue: [
        dot(50, 50, 36, P),
        dot(50, 50, 22, B),
        dot(50, 50, 12, P),
    ],

    // Red Discovery Location marker (map pin with center dot)
    discovery: [
        path('M 50 10 C 30 10 16 24 16 42 C 16 64 50 92 50 92 C 50 92 84 64 84 42 C 84 24 70 10 50 10 Z', P),
        dot(50, 41, 14, B),
    ],

    // Execute an Arrest (handcuffs)
    arrest: [
        dot(28, 62, 22, P),
        dot(28, 62, 12, B),
        dot(72, 62, 22, P),
        dot(72, 62, 12, B),
        box(28, 38, 12, 16, P),
        box(72, 38, 12, 16, P),
        path('M 28 32 C 38 18 62 18 72 32 L 66 38 C 58 28 42 28 34 38 Z', P),
    ],

    // Smoker the Spitzbergen dog
    smoker: [
        path('M 22 36 L 30 14 L 44 30 L 56 30 L 70 14 L 78 36 C 84 46 84 62 76 74 C 69 83 60 88 50 88 C 40 88 31 83 24 74 C 16 62 16 46 22 36 Z', P),
        dot(38, 52, 5, B),
        dot(62, 52, 5, B),
        path('M 42 66 L 58 66 L 50 76 Z', B),
    ],

    // Police whistle (Summon Colleague)
    whistle: [
        path('M 12 36 L 60 36 C 75 36 86 47 86 60 C 86 74 75 84 60 84 C 46 84 36 74 36 60 L 36 52 L 12 52 Z', P),
        dot(60, 60, 11, B),
        box(32, 39, 12, 7, B),
    ],

    // Footstep (normal move)
    step: [
        oval(36, 36, 13, 21, P, -8),
        oval(38, 66, 9, 10, P, -8),
        oval(64, 52, 13, 21, P, 8),
        oval(62, 82, 9, 10, P, 8),
    ],

    // Map toolbar icons
    fit: [
        path('M 14 38 L 14 14 L 38 14 L 38 22 L 22 22 L 22 38 Z', P),
        path('M 86 38 L 86 14 L 62 14 L 62 22 L 78 22 L 78 38 Z', P),
        path('M 14 62 L 14 86 L 38 86 L 38 78 L 22 78 L 22 62 Z', P),
        path('M 86 62 L 86 86 L 62 86 L 62 78 L 78 78 L 78 62 Z', P),
    ],

    focus: [
        dot(50, 50, 26, P),
        dot(50, 50, 17, B),
        dot(50, 50, 8, P),
        box(50, 14, 8, 18, P),
        box(50, 86, 8, 18, P),
        box(14, 50, 18, 8, P),
        box(86, 50, 18, 8, P),
    ],

    plus: [
        box(50, 50, 12, 64, P),
        box(50, 50, 64, 12, P),
    ],

    minus: [
        box(50, 50, 64, 12, P),
    ],

    check: [
        path('M 14 52 L 26 40 L 42 56 L 76 22 L 88 34 L 42 80 Z', P),
    ],

    cross: [
        box(50, 50, 14, 78, P, 45),
        box(50, 50, 14, 78, P, -45),
    ],

    dice: [
        path('M 18 14 L 82 14 C 85 14 86 15 86 18 L 86 82 C 86 85 85 86 82 86 L 18 86 C 15 86 14 85 14 82 L 14 18 C 14 15 15 14 18 14 Z', P),
        dot(32, 32, 7.5, B),
        dot(68, 32, 7.5, B),
        dot(50, 50, 7.5, B),
        dot(32, 68, 7.5, B),
        dot(68, 68, 7.5, B),
    ],

    eye: [
        path('M 6 50 C 20 24 36 18 50 18 C 64 18 80 24 94 50 C 80 76 64 82 50 82 C 36 82 20 76 6 50 Z', P),
        dot(50, 50, 18, B),
        dot(50, 50, 10, P),
    ],

    compass: [
        dot(50, 50, 40, P),
        dot(50, 50, 31, B),
        path('M 50 22 L 60 50 L 50 56 L 40 50 Z', P),
        path('M 50 78 L 58 52 L 50 56 L 42 52 Z', P),
    ],

    clock: [
        dot(50, 50, 38, P),
        dot(50, 50, 29, B),
        box(50, 36, 7, 26, P),
        box(60, 52, 22, 7, P),
    ],

    chevron_up: [
        path('M 18 64 L 50 32 L 82 64 L 72 74 L 50 52 L 28 74 Z', P),
    ],

    chevron_down: [
        path('M 18 36 L 50 68 L 82 36 L 72 26 L 50 48 L 28 26 Z', P),
    ],

    trophy: [
        path('M 26 16 L 74 16 L 70 48 C 68 60 60 66 50 66 C 40 66 32 60 30 48 Z', P),
        box(50, 72, 12, 16, P),
        box(50, 84, 44, 10, P),
        path('M 26 24 L 14 24 C 14 40 20 48 30 48 L 30 40 C 24 40 22 35 22 30 L 26 30 Z', P),
        path('M 74 24 L 86 24 C 86 40 80 48 70 48 L 70 40 C 76 40 78 35 78 30 L 74 30 Z', P),
    ],
};

export const WH_ICONS: Record<string, IconObject> = {};
Object.keys(RAW_ICONS).forEach(id => {
    WH_ICONS[id] = makeIcon(id, RAW_ICONS[id]);
});
