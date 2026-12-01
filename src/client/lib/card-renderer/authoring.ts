/**
 * authoring.ts — shorthand for writing IconObjects by hand.
 *
 * Everything is in the 0–100 icon space, painter's order, no boolean masks.
 */

import { IconLayer, IconObject, PrimitiveShape } from './types';

type Extra = Partial<Pick<PrimitiveShape, 'stroke' | 'strokeWidth' | 'opacity' | 'customPath'>>;

let uid = 0;

/** Rotated primitives with unequal scale shear in the engine; emit the exact path instead. */
function rotatedPath(type: PrimitiveShape['type'], x: number, y: number, sx: number, sy: number, rot: number): string | null {
    const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const at = (px: number, py: number) => {
        const X = px * sx, Y = py * sy;
        return `${(x + X * c - Y * s).toFixed(2)} ${(y + X * s + Y * c).toFixed(2)}`;
    };
    if (type === 'rectangle') return `M ${at(-25, -25)} L ${at(25, -25)} L ${at(25, 25)} L ${at(-25, 25)} Z`;
    if (type === 'triangle') return `M ${at(0, -25)} L ${at(25, 22)} L ${at(-25, 22)} Z`;
    if (type === 'circle') {
        const k = 0.5523 * 25;
        return `M ${at(25, 0)} C ${at(25, k)} ${at(k, 25)} ${at(0, 25)} C ${at(-k, 25)} ${at(-25, k)} ${at(-25, 0)} ` +
            `C ${at(-25, -k)} ${at(-k, -25)} ${at(0, -25)} C ${at(k, -25)} ${at(25, -k)} ${at(25, 0)} Z`;
    }
    return null;
}

/** A primitive centred on (x, y). Circles have r = 25 and rectangles are 50×50 at scale 1. */
export const shape = (
    type: PrimitiveShape['type'], x: number, y: number, sx: number, sy: number,
    fill: string, rot = 0, extra: Extra = {}
): IconLayer => {
    if (rot % 360 !== 0 && sx !== sy) {
        const d = rotatedPath(type, x, y, sx, sy, rot);
        if (d) return { id: `l${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill, customPath: d, ...extra };
    }
    return { id: `l${uid++}`, type, x, y, scaleX: sx, scaleY: sy, rotation: rot, fill, ...extra };
};

/** A filled path in 0–100 space. */
export const path = (d: string, fill: string, extra: Extra = {}): IconLayer =>
    ({ id: `p${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill, customPath: d, ...extra });

/** A stroked path in 0–100 space. */
export const line = (d: string, stroke: string, width: number): IconLayer =>
    ({ id: `s${uid++}`, type: 'bezier', x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, fill: 'none', stroke, strokeWidth: width, customPath: d });

/** A circle by centre and radius. */
export const dot = (x: number, y: number, r: number, fill: string): IconLayer =>
    shape('circle', x, y, r / 25, r / 25, fill);

/** A box by centre, width and height. */
export const box = (x: number, y: number, w: number, h: number, fill: string, rot = 0): IconLayer =>
    shape('rectangle', x, y, w / 50, h / 50, fill, rot);

/** An ellipse by centre and radii, optionally rotated. */
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, rot = 0): IconLayer =>
    shape('circle', x, y, rx / 25, ry / 25, fill, rot);

export const makeIcon = (id: string, layers: IconLayer[]): IconObject => ({ id, name: id, layers });
