/**
 * InhumanAssets.ts — Bureau palette and geometric vector icon set for
 * Inhuman Conditions.
 *
 * Uses card-renderer authoring helpers in 0–100 viewBox space (painter's order,
 * no boolean masks). Icons that tint with context use 'primary' for ink and
 * 'background' for knock-outs.
 */

import { IconLayer, IconObject } from '../../client/lib/card-renderer/types';
import { box, dot, makeIcon, oval, path } from '../../client/lib/card-renderer/authoring';

export const IC_COLORS = {
    ink: '#24262b',
    muted: '#686d76',
    line: '#dfd9cc',
    panel: '#ffffff',
    soft: '#f5f1e6',
    paper: '#faf7f0',
    house: '#2f4d6e',
    houseDark: '#233b55',
    human: '#237455',
    humanSoft: '#d7efe4',
    humanInk: '#154d38',
    robot: '#b83a36',
    robotSoft: '#f9dedd',
    robotInk: '#721e1b',
    patient: '#2e6d82',
    patientSoft: '#d9edf4',
    patientInk: '#1b4654',
    violent: '#9f2c3f',
    violentSoft: '#f7dce1',
    violentInk: '#661724',
    amber: '#c9861a',
    amberSoft: '#fbf0d5',
    amberInk: '#6e4707',
};

const P = 'primary';
const B = 'background';

const RAW_ICONS: Record<string, IconLayer[]> = {
    /** Bureau crest: geometric aperture eye. */
    bureau: [
        path('M 6 50 C 20 22 36 16 50 16 C 64 16 80 22 94 50 C 80 78 64 84 50 84 C 36 84 20 78 6 50 Z', P),
        dot(50, 50, 22, B),
        dot(50, 50, 12, P),
        dot(56, 44, 4, B),
    ],

    /** Investigator: official clipboard badge with magnifying glass. */
    investigator: [
        path('M 20 14 L 74 14 L 74 86 L 20 86 Z', P),
        box(47, 14, 24, 12, P),
        box(47, 14, 14, 5, B),
        box(42, 36, 30, 6, B),
        box(38, 49, 22, 6, B),
        dot(68, 66, 17, B),
        dot(68, 66, 13, P),
        dot(68, 66, 7, B),
        box(82, 80, 7, 18, P, -45),
    ],

    /** Suspect: seated silhouette inside dossier frame. */
    suspect: [
        dot(50, 32, 16, P),
        path('M 20 84 C 20 62 32 54 50 54 C 68 54 80 62 80 84 Z', P),
        box(50, 74, 26, 5, B),
    ],

    /** Human stamp emblem: warm organic silhouette with heart mark. */
    human: [
        dot(50, 30, 15, P),
        path('M 20 86 C 20 62 32 52 50 52 C 68 52 80 62 80 86 Z', P),
        dot(46, 68, 6, B),
        dot(54, 68, 6, B),
        path('M 40.5 70 L 59.5 70 L 50 81 Z', B),
    ],

    /** Robot emblem: blocky visor head + antenna. */
    robot: [
        box(50, 16, 6, 16, P),
        dot(50, 10, 6, P),
        path('M 18 28 L 82 28 Q 88 28 88 34 L 88 76 Q 88 82 82 82 L 18 82 Q 12 82 12 76 L 12 34 Q 12 28 18 28 Z', P),
        box(50, 48, 52, 16, B),
        dot(36, 48, 5, P),
        dot(64, 48, 5, P),
        box(36, 69, 8, 6, B),
        box(50, 69, 8, 6, B),
        box(64, 69, 8, 6, B),
    ],

    /** Patient Robot: automaton shield / calm paused visor. */
    patient: [
        path('M 18 22 L 82 22 L 82 78 L 18 78 Z', P),
        box(50, 12, 6, 12, P),
        box(39, 46, 10, 26, B),
        box(61, 46, 10, 26, B),
        box(50, 68, 36, 5, B),
    ],

    /** Violent Robot: automaton with lightning bolt fault. */
    violent: [
        path('M 18 22 L 82 22 L 82 78 L 18 78 Z', P),
        box(50, 12, 6, 12, P),
        path('M 54 30 L 34 54 L 49 54 L 44 72 L 66 46 L 51 46 Z', B),
    ],

    /** Rubber stamp silhouette. */
    stamp: [
        dot(50, 24, 14, P),
        path('M 42 32 L 58 32 L 62 56 L 38 56 Z', P),
        path('M 14 56 L 86 56 Q 90 56 90 62 L 90 74 L 10 74 L 10 62 Q 10 56 14 56 Z', P),
        box(50, 82, 76, 8, P),
    ],

    /** Penalty slip: warning diamond with exclamation mark. */
    penalty: [
        path('M 50 8 L 92 50 L 50 92 L 8 50 Z', P),
        box(50, 41, 10, 26, B),
        dot(50, 66, 6, B),
    ],

    /** Background dossier ID card. */
    background: [
        path('M 10 22 L 90 22 Q 94 22 94 26 L 94 74 Q 94 78 90 78 L 10 78 Q 6 78 6 74 L 6 26 Q 6 22 10 22 Z', P),
        dot(30, 44, 9, B),
        path('M 18 66 C 18 57 23 54 30 54 C 37 54 42 57 42 66 Z', B),
        box(67, 40, 32, 6, B),
        box(64, 52, 26, 6, B),
        box(60, 64, 18, 6, B),
    ],

    /** Interference Maze nodes & path. */
    maze: [
        box(50, 24, 56, 8, P),
        box(50, 50, 74, 8, P, -45),
        box(50, 76, 56, 8, P),
        dot(22, 24, 13, P),
        dot(78, 24, 13, P),
        dot(22, 76, 13, P),
        dot(78, 76, 13, P),
        dot(22, 24, 5.5, B),
        dot(78, 24, 5.5, B),
        dot(22, 76, 5.5, B),
        dot(78, 76, 5.5, B),
    ],

    /** Stopwatch timer. */
    timer: [
        box(50, 12, 22, 7, P),
        box(50, 19, 8, 8, P),
        box(76, 28, 12, 7, P, 45),
        dot(50, 56, 34, P),
        dot(50, 56, 25, B),
        box(50, 45, 6, 22, P),
        box(58, 56, 16, 6, P),
    ],

    /** Primary Prompt card. */
    prompt_primary: [
        path('M 18 12 L 82 12 L 82 88 L 18 88 Z', P),
        box(50, 28, 42, 8, B),
        box(46, 46, 34, 6, B),
        box(46, 58, 34, 6, B),
        box(38, 70, 18, 6, B),
    ],

    /** Secondary follow-up prompt card. */
    prompt_secondary: [
        path('M 14 22 L 70 22 L 70 68 L 42 68 L 24 84 L 26 68 L 14 68 Z', P),
        box(42, 39, 34, 6, B),
        box(36, 52, 22, 6, B),
        path('M 76 34 L 90 48 L 76 62 Z', P),
    ],

    /** Violent Robot drive / checklist target. */
    task: [
        dot(50, 50, 38, P),
        dot(50, 50, 26, B),
        dot(50, 50, 15, P),
        dot(50, 50, 6, B),
    ],

    /** Fault / malfunction warning triangle. */
    fault: [
        path('M 50 10 L 92 84 L 8 84 Z', P),
        box(50, 48, 9, 24, B),
        dot(50, 71, 5.5, B),
    ],

    /** Decommission / Kill Investigator lightning strike. */
    kill: [
        path('M 58 6 L 22 54 L 48 54 L 40 94 L 78 44 L 52 44 Z', P),
    ],

    /** Module emblem: Small Talk (classic telephone handset). */
    mod_small_talk: [
        path('M 26 16 C 14 28 18 54 34 70 C 50 86 76 90 88 78 L 74 62 C 68 68 58 64 48 54 C 38 44 34 34 40 28 Z', P),
        oval(32, 23, 10, 13, P, -45),
        oval(80, 71, 13, 10, P, -45),
    ],

    /** Module emblem: Imagination (4-point star + crescent spark). */
    mod_imagination: [
        path('M 50 8 L 60 40 L 92 50 L 60 60 L 50 92 L 40 60 L 8 50 L 40 40 Z', P),
        dot(50, 50, 10, B),
        dot(78, 22, 7, P),
        dot(22, 78, 6, P),
    ],

    /** Module emblem: Creative Problem Solving (lightbulb). */
    mod_creative: [
        dot(50, 38, 27, P),
        path('M 34 56 L 66 56 L 62 74 L 38 74 Z', P),
        box(50, 82, 22, 6, P),
        box(50, 90, 14, 5, P),
        dot(50, 36, 11, B),
        box(50, 48, 7, 14, B),
    ],

    /** Module emblem: Grief (teardrop with subtle inner crescent). */
    mod_grief: [
        path('M 50 10 C 50 10 82 46 82 64 C 82 81 68 92 50 92 C 32 92 18 81 18 64 C 18 46 50 10 50 10 Z', P),
        path('M 35 64 C 35 55 41 47 47 42 C 44 50 43 58 45 66 C 46 72 42 74 39 72 C 36 70 35 67 35 64 Z', B),
    ],

    /** Module emblem: Threat Assessment (radar shield). */
    mod_threat: [
        path('M 50 8 L 86 22 L 82 58 C 79 74 66 86 50 92 C 34 86 21 74 18 58 L 14 22 Z', P),
        dot(50, 48, 20, B),
        dot(50, 48, 10, P),
        box(50, 48, 36, 4, B),
        box(50, 48, 4, 36, B),
    ],

    /** Standard UI utility icons. */
    check: [path('M 14 52 L 26 40 L 42 56 L 76 20 L 88 32 L 42 80 Z', P)],
    cross: [box(50, 50, 15, 82, P, 45), box(50, 50, 15, 82, P, -45)],
    eye: [
        path('M 6 50 C 20 24 36 18 50 18 C 64 18 80 24 94 50 C 80 76 64 82 50 82 C 36 82 20 76 6 50 Z', P),
        dot(50, 50, 18, B),
        dot(50, 50, 9, P),
    ],
    eye_off: [
        path('M 6 50 C 20 24 36 18 50 18 C 64 18 80 24 94 50 C 80 76 64 82 50 82 C 36 82 20 76 6 50 Z', P),
        dot(50, 50, 16, B),
        box(50, 50, 12, 92, B, 45),
        box(50, 50, 7, 92, P, 45),
    ],
    swap: [
        path('M 10 34 L 34 12 L 34 26 L 82 26 L 82 42 L 34 42 L 34 56 Z', P),
        path('M 90 66 L 66 44 L 66 58 L 18 58 L 18 74 L 66 74 L 66 88 Z', P),
    ],
    dice: [
        path('M 14 14 L 86 14 L 86 86 L 14 86 Z', P),
        dot(32, 32, 7.5, B),
        dot(68, 32, 7.5, B),
        dot(50, 50, 7.5, B),
        dot(32, 68, 7.5, B),
        dot(68, 68, 7.5, B),
    ],
    play: [path('M 26 16 L 84 50 L 26 84 Z', P)],
    pause: [box(34, 50, 18, 64, P), box(66, 50, 18, 64, P)],
    clipboard: [
        path('M 20 16 L 80 16 L 80 88 L 20 88 Z', P),
        box(50, 14, 28, 12, P),
        box(50, 14, 16, 5, B),
        box(50, 38, 38, 6, B),
        box(50, 54, 38, 6, B),
        box(42, 70, 22, 6, B),
    ],
    plus: [box(50, 50, 14, 68, P), box(50, 50, 68, 14, P)],
    minus: [box(50, 50, 68, 14, P)],
};

export const IC_ICONS: Record<string, IconObject> = {};
Object.keys(RAW_ICONS).forEach(id => {
    IC_ICONS[id] = makeIcon(id, RAW_ICONS[id]);
});
