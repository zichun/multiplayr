/**
 * WhitehallMap.tsx - Mobile-first interactive pan/zoom Victorian London SVG map.
 *
 * Key mobile ergonomics:
 *  - Unified PointerEvents for 1-finger pan, 2-finger pinch-to-zoom around midpoint,
 *    desktop scroll-wheel zoom around cursor, and double-tap zoom toggle
 *  - 8px drag threshold so panning never triggers accidental taps
 *  - Smooth animated camera glides (respects prefers-reduced-motion)
 *  - Semantic LOD: macro 1.0x view dims dense circle labels while scaling up pawns,
 *    clues, discoveries, and legal targets; street zoom reveals crisp numerals
 *  - Interactive Minimap PIP (top-right when zoomed in) with live viewport box
 *  - One-tap Fit All (Macro toggle with zoom-position memory), Focus Active, and +/-
 *  - Quadrant jump chips during Jack's Discovery Setup
 *  - Smooth animated piece transitions, street path previews, block/water highlights,
 *    event ripples, and Game Over full-hunt path replay
 */

import * as React from 'react';
import {
    ALLEY_BLOCKS,
    ALLEY_BLOCKS_BY_CIRCLE,
    ALLEY_BLOCKS_BY_CROSSING,
    CIRCLE_BY_ID,
    CIRCLES,
    CROSSING_BY_ID,
    CROSSINGS,
    DECOR_BLOCK_POLYS,
    INVESTIGATOR_META,
    INVESTIGATOR_ORDER,
    InvestigatorColor,
    MAP_SIZE,
    QUADRANT_META,
    QUADRANTS,
    Quadrant,
    STREET_EDGES,
    WATER_BLOCK_BY_CIRCLE,
    WATER_BLOCK_CROSSINGS,
    WATER_BLOCKS,
    nodeCoords,
} from '../WhitehallData';
import { INV_TONES, WH_COLORS } from '../WhitehallAssets';
import { ActionRecord, Phase, ViewState } from '../WhitehallGameState';
import { Icon, cx, invIconId } from './WhitehallBits';
import sfx from '../WhitehallSound';

export interface CameraState {
    cx: number;
    cy: number;
    zoom: number;
}

export interface MapHighlightState {
    /** Circles that can be tapped right now. */
    interactiveCircles: Set<number>;
    /** Crossings that can be tapped right now. */
    interactiveCrossings: Set<string>;
    /** Currently staged (tapped once, pending confirmation) circle(s). */
    stagedCircles: number[];
    /** Currently staged crossing. */
    stagedCrossing: string | null;
    /** Optional intermediate circle during Coach 2-step move. */
    coachMidCircle: number | null;
    /** Highlight mode for special visuals (alley blocks, water blocks, arrest red ring). */
    mode: 'normal' | 'coach' | 'alley' | 'boat' | 'arrest' | 'clues' | 'summon' | 'setup';
    /** Preview polyline of raw node keys (circles & crossings) for staged move. */
    previewPath: string[];
    /** Active piece coords for auto-focusing when focusTrigger bumps. */
    focusPoint: { x: number; y: number; zoom: number } | null;
    /** Key that triggers a gentle auto-focus glide when changed. */
    focusKey: string;
}

export interface WhitehallMapProps {
    game: ViewState;
    highlights: MapHighlightState;
    isMyTurn: boolean;
    statusText: string;
    rippleAction: ActionRecord | null;
    /** Selected white circles by quadrant during SetupDiscoveries. */
    draftDiscoveries: Partial<Record<Quadrant, number>>;
    onTapCircle: (circleId: number) => void;
    onTapCrossing: (crossingId: string) => void;
}

const MIN_ZOOM = 1.0;
const MAX_ZOOM = 4.2;
const DRAG_THRESHOLD_PX = 8;

const ROUND_TRAIL_COLORS = ['#b92b3a', '#2a6dad', '#2a7f55'];

function clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v));
}

function prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clampCamera(cam: CameraState, w: number, h: number): CameraState {
    const zoom = clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM);
    if (w <= 0 || h <= 0) return { cx: MAP_SIZE / 2, cy: MAP_SIZE / 2, zoom };
    const baseScale = Math.min(w, h) / MAP_SIZE;
    const viewW = w / (baseScale * zoom);
    const viewH = h / (baseScale * zoom);
    const pad = 44;

    const cxVal =
        viewW >= MAP_SIZE
            ? MAP_SIZE / 2
            : clamp(cam.cx, viewW / 2 - pad, MAP_SIZE - viewW / 2 + pad);
    const cyVal =
        viewH >= MAP_SIZE
            ? MAP_SIZE / 2
            : clamp(cam.cy, viewH / 2 - pad, MAP_SIZE - viewH / 2 + pad);

    return { cx: cxVal, cy: cyVal, zoom };
}

function computeViewBox(cam: CameraState, w: number, h: number) {
    const safeW = Math.max(w, 100);
    const safeH = Math.max(h, 100);
    const baseScale = Math.min(safeW, safeH) / MAP_SIZE;
    const scale = baseScale * cam.zoom;
    const viewW = safeW / scale;
    const viewH = safeH / scale;
    const minX = cam.cx - viewW / 2;
    const minY = cam.cy - viewH / 2;
    return { minX, minY, viewW, viewH, scale };
}

/** Static street edges + base blocks memoized once so panning at 60fps stays silky smooth. */
const StaticCartography: React.FC = React.memo(() => (
    <g className="wh-static-carto" pointerEvents="none">
        {/* Subtle quadrant paper tints */}
        <rect x={16} y={16} width={520} height={515} rx={18} fill="#f2ece0" opacity={0.65} />
        <rect x={564} y={16} width={520} height={515} rx={18} fill="#efe9dd" opacity={0.65} />
        <rect x={16} y={569} width={520} height={515} rx={18} fill="#efe9dd" opacity={0.65} />
        <rect x={564} y={569} width={520} height={515} rx={18} fill="#f2ece0" opacity={0.65} />

        {/* Central belt subtle guide lines */}
        <line x1={550} y1={24} x2={550} y2={1076} stroke="#dfd3be" strokeWidth={1.5} strokeDasharray="6 8" />
        <line x1={24} y1={550} x2={1076} y2={550} stroke="#dfd3be" strokeWidth={1.5} strokeDasharray="6 8" />

        {/* Decorative non-alley city blocks */}
        {DECOR_BLOCK_POLYS.map((pts, i) => (
            <polygon key={`db-${i}`} points={pts} fill="#e7decb" stroke="#dad0bc" strokeWidth={1} strokeLinejoin="round" />
        ))}

        {/* Base Alley blocks (dry city blocks) */}
        {ALLEY_BLOCKS.map(blk => (
            <polygon
                key={`ab-${blk.id}`}
                points={blk.points}
                fill="#ebe1cf"
                stroke="#dcd0ba"
                strokeWidth={1}
                strokeLinejoin="round"
            />
        ))}

        {/* Water bodies (River Thames & St. James's Park Lake) */}
        {WATER_BLOCKS.map(wb => (
            <polygon
                key={`wb-${wb.id}`}
                points={wb.points}
                fill="#cde3e8"
                stroke="#5c97ab"
                strokeWidth={2}
                strokeDasharray="6 5"
                strokeLinejoin="round"
            />
        ))}

        {/* Subtle Thames river label */}
        <text
            x={870}
            y={795}
            transform="rotate(-68 870 795)"
            fill="#4e8496"
            fontSize={16}
            fontWeight={700}
            letterSpacing="4"
            opacity={0.55}
            textAnchor="middle"
        >
            RIVER THAMES
        </text>
        <text
            x={300}
            y={862}
            transform="rotate(-14 300 862)"
            fill="#4e8496"
            fontSize={11}
            fontWeight={700}
            letterSpacing="2"
            opacity={0.55}
            textAnchor="middle"
        >
            ST. JAMES&apos;S PARK
        </text>

        {/* Dotted London streets */}
        {STREET_EDGES.map(([u, v], i) => {
            const p1 = nodeCoords(u);
            const p2 = nodeCoords(v);
            return (
                <line
                    key={`e-${i}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#6b6058"
                    strokeWidth={2.1}
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                />
            );
        })}
    </g>
));

/** Investigator pawn emblem drawn directly in SVG for razor-sharp rendering at every zoom. */
const InvestigatorPawnSvg: React.FC<{
    color: InvestigatorColor;
    x: number;
    y: number;
    scale: number;
    isActive: boolean;
    onClick?: () => void;
}> = ({ color, x, y, scale, isActive, onClick }) => {
    const tone = INV_TONES[color];
    const meta = INVESTIGATOR_META[color];
    return (
        <g
            className="wh-pawn-group"
            style={{ transform: `translate(${x}px, ${y}px)` }}
            onClick={onClick}
            pointerEvents={onClick ? 'auto' : 'none'}
        >
            <g transform={`scale(${scale})`}>
                {isActive && (
                    <circle
                        cx={0}
                        cy={0}
                        r={21}
                        fill="none"
                        stroke={WH_COLORS.clue}
                        strokeWidth={3}
                        className="wh-pulse-ring"
                    />
                )}
                {/* Soft drop shadow disc */}
                <circle cx={0} cy={2.5} r={15.5} fill="#27222d" opacity={0.18} />
                {/* Pawn badge disc */}
                <circle cx={0} cy={0} r={15} fill={tone.deep} stroke="#ffffff" strokeWidth={2.5} />
                {/* Distinct shape inside disc for greyscale accessibility */}
                {color === 'yellow' && (
                    /* Diamond / lens emblem */
                    <g>
                        <circle cx={-1.5} cy={-1.5} r={5.5} fill="none" stroke="#ffffff" strokeWidth={2.4} />
                        <line x1={2.5} y1={2.5} x2={7} y2={7} stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" />
                    </g>
                )}
                {color === 'blue' && (
                    /* Constable helmet dome emblem */
                    <g>
                        <path d="M -6.5 3 C -6.5 -4.5 -3.5 -7.5 0 -7.5 C 3.5 -7.5 6.5 -4.5 6.5 3 Z" fill="#ffffff" />
                        <rect x={-8.5} y={2.5} width={17} height={3} rx={1.5} fill="#ffffff" />
                    </g>
                )}
                {color === 'red' && (
                    /* Surgeon cross emblem */
                    <g>
                        <rect x={-2.5} y={-7} width={5} height={14} rx={1} fill="#ffffff" />
                        <rect x={-7} y={-2.5} width={14} height={5} rx={1} fill="#ffffff" />
                    </g>
                )}
                {/* Priority badge pill (1, 2, 3) */}
                <circle cx={11} cy={-11} r={6.5} fill="#ffffff" stroke={tone.deep} strokeWidth={1.6} />
                <text
                    x={11}
                    y={-10.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={8.5}
                    fontWeight={800}
                    fill={tone.ink}
                >
                    {meta.priority}
                </text>
            </g>
        </g>
    );
};

/** Jack's shadow top-hat token (only visible to Jack or at Game Over). */
const JackTokenSvg: React.FC<{ x: number; y: number; scale: number; isActive: boolean }> = ({
    x,
    y,
    scale,
    isActive,
}) => (
    <g className="wh-jack-token" style={{ transform: `translate(${x}px, ${y}px)` }} pointerEvents="none">
        <g transform={`scale(${scale})`}>
            {isActive && (
                <circle
                    cx={0}
                    cy={0}
                    r={22}
                    fill="none"
                    stroke={WH_COLORS.discovery}
                    strokeWidth={3}
                    className="wh-pulse-ring"
                />
            )}
            <circle cx={0} cy={2.5} r={16.5} fill="#231f2b" opacity={0.22} />
            <circle cx={0} cy={0} r={16} fill={WH_COLORS.jack} stroke="#ffffff" strokeWidth={2.5} />
            {/* Crisp top hat silhouette */}
            <path d="M -5.5 -8.5 L 5.5 -8.5 L 4.5 2 L -4.5 2 Z" fill="#ffffff" />
            <rect x={-4.8} y={-1.5} width={9.6} height={2} fill={WH_COLORS.discovery} />
            <ellipse cx={0} cy={3.5} rx={9.5} ry={2.6} fill="#ffffff" />
        </g>
    </g>
);

export const WhitehallMap: React.FC<WhitehallMapProps> = ({
    game,
    highlights,
    isMyTurn,
    statusText,
    rippleAction,
    draftDiscoveries,
    onTapCircle,
    onTapCrossing,
}) => {
    const stageRef = React.useRef<HTMLDivElement | null>(null);
    const [stageSize, setStageSize] = React.useState({ w: 400, h: 420 });
    const [camera, setCamera] = React.useState<CameraState>({ cx: MAP_SIZE / 2, cy: MAP_SIZE / 2, zoom: 1.0 });
    const cameraRef = React.useRef<CameraState>(camera);
    cameraRef.current = camera;

    const [isDragging, setIsDragging] = React.useState(false);

    // Remembered zoomed camera for toggling Macro View <-> Working Zoom
    const savedZoomCam = React.useRef<CameraState | null>(null);
    const animFrame = React.useRef<number | null>(null);
    const lastFocusKey = React.useRef<string>('');

    // Active pointer tracking for 1-finger pan, 2-finger pinch, and double-tap
    const pointers = React.useRef<Map<number, { x: number; y: number }>>(new Map());
    const dragStart = React.useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
    const pinchStart = React.useRef<{ dist: number; zoom: number; mapX: number; mapY: number } | null>(null);
    const suppressClickUntil = React.useRef<number>(0);
    const lastTapRef = React.useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });

    // Measure stage container cleanly with ResizeObserver
    React.useEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const update = () => {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                setStageSize({ w: rect.width, h: rect.height });
            }
        };
        update();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(update);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);

    const stopAnimation = React.useCallback(() => {
        if (animFrame.current !== null) {
            cancelAnimationFrame(animFrame.current);
            animFrame.current = null;
        }
    }, []);

    React.useEffect(() => stopAnimation, [stopAnimation]);

    const glideTo = React.useCallback(
        (targetCx: number, targetCy: number, targetZoom: number) => {
            stopAnimation();
            const goal = clampCamera({ cx: targetCx, cy: targetCy, zoom: targetZoom }, stageSize.w, stageSize.h);
            if (prefersReducedMotion()) {
                setCamera(goal);
                return;
            }
            const start = { ...cameraRef.current };
            const t0 = performance.now();
            const duration = 300;
            const step = (now: number) => {
                const p = Math.min(1, (now - t0) / duration);
                const ease = 1 - Math.pow(1 - p, 3);
                const next = clampCamera(
                    {
                        cx: start.cx + (goal.cx - start.cx) * ease,
                        cy: start.cy + (goal.cy - start.cy) * ease,
                        zoom: start.zoom + (goal.zoom - start.zoom) * ease,
                    },
                    stageSize.w,
                    stageSize.h
                );
                setCamera(next);
                if (p < 1) {
                    animFrame.current = requestAnimationFrame(step);
                } else {
                    animFrame.current = null;
                }
            };
            animFrame.current = requestAnimationFrame(step);
        },
        [stageSize.w, stageSize.h, stopAnimation]
    );

    // Smart Auto-Focus whenever a new turn/phase focusKey triggers
    React.useEffect(() => {
        if (!highlights.focusKey || highlights.focusKey === lastFocusKey.current) return;
        lastFocusKey.current = highlights.focusKey;
        if (highlights.focusPoint) {
            glideTo(highlights.focusPoint.x, highlights.focusPoint.y, highlights.focusPoint.zoom);
        }
    }, [highlights.focusKey, highlights.focusPoint, glideTo]);

    const screenToMap = React.useCallback(
        (clientX: number, clientY: number, cam: CameraState) => {
            const el = stageRef.current;
            if (!el) return { x: MAP_SIZE / 2, y: MAP_SIZE / 2 };
            const rect = el.getBoundingClientRect();
            const vb = computeViewBox(cam, rect.width, rect.height);
            return {
                x: vb.minX + ((clientX - rect.left) / rect.width) * vb.viewW,
                y: vb.minY + ((clientY - rect.top) / rect.height) * vb.viewH,
            };
        },
        []
    );

    // Pointer Events: 1-finger pan + 2-finger pinch
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest('button, .wh-minimap, .wh-quad-bar, .wh-map-focus-strip')) {
            return;
        }
        stopAnimation();
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.current.size === 1) {
            dragStart.current = {
                x: e.clientX,
                y: e.clientY,
                cx: cameraRef.current.cx,
                cy: cameraRef.current.cy,
                moved: false,
            };
            pinchStart.current = null;
        } else if (pointers.current.size === 2) {
            const pts = Array.from(pointers.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const mapPt = screenToMap(midX, midY, cameraRef.current);
            pinchStart.current = {
                dist: Math.max(dist, 10),
                zoom: cameraRef.current.zoom,
                mapX: mapPt.x,
                mapY: mapPt.y,
            };
            dragStart.current = null;
            setIsDragging(true);
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.current.size === 2 && pinchStart.current) {
            const pts = Array.from(pointers.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const newZoom = clamp(pinchStart.current.zoom * (dist / pinchStart.current.dist), MIN_ZOOM, MAX_ZOOM);

            const el = stageRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const baseScale = Math.min(rect.width, rect.height) / MAP_SIZE;
            const scale = baseScale * newZoom;
            const offsetX = (midX - rect.left - rect.width / 2) / scale;
            const offsetY = (midY - rect.top - rect.height / 2) / scale;
            const next = clampCamera(
                { cx: pinchStart.current.mapX - offsetX, cy: pinchStart.current.mapY - offsetY, zoom: newZoom },
                rect.width,
                rect.height
            );
            setCamera(next);
            suppressClickUntil.current = performance.now() + 260;
            return;
        }

        if (pointers.current.size === 1 && dragStart.current) {
            const dx = e.clientX - dragStart.current.x;
            const dy = e.clientY - dragStart.current.y;
            if (!dragStart.current.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
                dragStart.current.moved = true;
                setIsDragging(true);
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    // ignore capture failure on synthetic events
                }
            }
            if (dragStart.current.moved) {
                const vb = computeViewBox(cameraRef.current, stageSize.w, stageSize.h);
                const next = clampCamera(
                    {
                        cx: dragStart.current.cx - dx / vb.scale,
                        cy: dragStart.current.cy - dy / vb.scale,
                        zoom: cameraRef.current.zoom,
                    },
                    stageSize.w,
                    stageSize.h
                );
                setCamera(next);
                suppressClickUntil.current = performance.now() + 220;
            }
        }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const wasMoved = dragStart.current?.moved || false;
        pointers.current.delete(e.pointerId);
        if (pointers.current.size === 0) {
            dragStart.current = null;
            pinchStart.current = null;
            setIsDragging(false);

            // Double-tap on non-interactive map area toggles street zoom / macro overview
            if (!wasMoved && !(e.target as Element).closest('.wh-node-hit, button, .wh-minimap, .wh-quad-bar, .wh-map-focus-strip')) {
                const now = performance.now();
                const dt = now - lastTapRef.current.time;
                const d = Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y);
                if (dt < 320 && d < 36) {
                    lastTapRef.current = { time: 0, x: 0, y: 0 };
                    if (cameraRef.current.zoom < 1.8) {
                        const pt = screenToMap(e.clientX, e.clientY, cameraRef.current);
                        glideTo(pt.x, pt.y, 2.45);
                    } else {
                        glideTo(MAP_SIZE / 2, MAP_SIZE / 2, 1.0);
                    }
                } else {
                    lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
                }
            }
        } else if (pointers.current.size === 1) {
            // Transition smoothly from pinch back to 1-finger pan
            const remaining = Array.from(pointers.current.values())[0];
            dragStart.current = {
                x: remaining.x,
                y: remaining.y,
                cx: cameraRef.current.cx,
                cy: cameraRef.current.cy,
                moved: true,
            };
            pinchStart.current = null;
        }
    };

    // Desktop scroll-wheel zoom centered on cursor
    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        e.preventDefault();
        stopAnimation();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        const newZoom = clamp(cameraRef.current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        const pt = screenToMap(e.clientX, e.clientY, cameraRef.current);
        const el = stageRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const baseScale = Math.min(rect.width, rect.height) / MAP_SIZE;
        const scale = baseScale * newZoom;
        const offsetX = (e.clientX - rect.left - rect.width / 2) / scale;
        const offsetY = (e.clientY - rect.top - rect.height / 2) / scale;
        setCamera(clampCamera({ cx: pt.x - offsetX, cy: pt.y - offsetY, zoom: newZoom }, rect.width, rect.height));
    };

    const handleFitToggle = () => {
        sfx.tap();
        if (cameraRef.current.zoom > 1.25) {
            savedZoomCam.current = { ...cameraRef.current };
            glideTo(MAP_SIZE / 2, MAP_SIZE / 2, 1.0);
        } else if (savedZoomCam.current) {
            const prev = savedZoomCam.current;
            glideTo(prev.cx, prev.cy, prev.zoom);
        } else if (highlights.focusPoint) {
            glideTo(highlights.focusPoint.x, highlights.focusPoint.y, highlights.focusPoint.zoom);
        } else {
            glideTo(MAP_SIZE / 2, MAP_SIZE / 2, 2.2);
        }
    };

    const handleFocusActive = () => {
        sfx.tap();
        if (highlights.focusPoint) {
            glideTo(highlights.focusPoint.x, highlights.focusPoint.y, Math.max(highlights.focusPoint.zoom, 2.2));
        } else {
            glideTo(MAP_SIZE / 2, MAP_SIZE / 2, 1.0);
        }
    };

    const handleZoomStep = (delta: number) => {
        sfx.tap();
        const nextZoom = clamp(cameraRef.current.zoom * (delta > 0 ? 1.4 : 1 / 1.4), MIN_ZOOM, MAX_ZOOM);
        glideTo(cameraRef.current.cx, cameraRef.current.cy, nextZoom);
    };

    const minimapDrag = React.useRef<boolean>(false);

    const jumpFromMinimap = (el: HTMLDivElement, clientX: number, clientY: number, animate: boolean) => {
        const rect = el.getBoundingClientRect();
        const mx = clamp(((clientX - rect.left) / rect.width) * MAP_SIZE, 0, MAP_SIZE);
        const my = clamp(((clientY - rect.top) / rect.height) * MAP_SIZE, 0, MAP_SIZE);
        const targetZoom = Math.max(cameraRef.current.zoom, 2.1);
        if (animate) {
            glideTo(mx, my, targetZoom);
        } else {
            stopAnimation();
            setCamera(clampCamera({ cx: mx, cy: my, zoom: targetZoom }, stageSize.w, stageSize.h));
        }
    };

    const handleMinimapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        minimapDrag.current = true;
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            // ignore synthetic event capture failure
        }
        sfx.tap();
        jumpFromMinimap(e.currentTarget, e.clientX, e.clientY, true);
    };

    const handleMinimapPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!minimapDrag.current) return;
        e.stopPropagation();
        jumpFromMinimap(e.currentTarget, e.clientX, e.clientY, false);
    };

    const handleMinimapPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!minimapDrag.current) return;
        e.stopPropagation();
        minimapDrag.current = false;
    };

    const clickCircle = (id: number) => {
        if (performance.now() < suppressClickUntil.current) return;
        if (!highlights.interactiveCircles.has(id)) return;
        sfx.tap();
        onTapCircle(id);
    };

    const clickCrossing = (id: string) => {
        if (performance.now() < suppressClickUntil.current) return;
        if (!highlights.interactiveCrossings.has(id)) return;
        sfx.tap();
        onTapCrossing(id);
    };

    // Computed viewport & LOD parameters
    const vb = computeViewBox(camera, stageSize.w, stageSize.h);
    const isMacro = camera.zoom < 1.35;
    const pieceScale = clamp(1.38 / Math.sqrt(camera.zoom), 0.72, 1.48);
    const markerScale = clamp(1.28 / Math.sqrt(camera.zoom), 0.76, 1.38);

    // Sets for O(1) rendering checks
    const clueSet = React.useMemo(() => new Set(game.roundClues.map(c => c.circleId)), [game.roundClues]);
    const revealedIndex = React.useMemo(() => {
        const map: Record<number, number> = {};
        game.revealedDiscoveries.forEach((cid, i) => {
            map[cid] = i + 1;
        });
        return map;
    }, [game.revealedDiscoveries]);
    const secretSet = React.useMemo(() => new Set(game.secretDiscoveries || []), [game.secretDiscoveries]);
    const stagedCircleSet = React.useMemo(() => new Set(highlights.stagedCircles), [highlights.stagedCircles]);
    const clearedSet = React.useMemo(() => {
        const s = new Set<number>();
        INVESTIGATOR_ORDER.forEach(c => {
            (game.checkedThisTurn[c] || []).forEach(cid => {
                if (!clueSet.has(cid)) s.add(cid);
            });
        });
        return s;
    }, [game.checkedThisTurn, clueSet]);

    // Highlighted Alley house blocks & Boat water zones when those modes are active
    const highlightedAlleyBlocks = React.useMemo(() => {
        if (highlights.mode !== 'alley') return [];
        if (game.phase === Phase.JackMove && game.jackCircle !== null) {
            return ALLEY_BLOCKS_BY_CIRCLE[game.jackCircle] || [];
        }
        if (game.phase === Phase.InvestigatorMove && game.activeInvestigator === 'red') {
            const pos = game.investigatorPositions.red;
            return pos ? ALLEY_BLOCKS_BY_CROSSING[pos] || [] : [];
        }
        return [];
    }, [highlights.mode, game.phase, game.jackCircle, game.activeInvestigator, game.investigatorPositions.red]);

    const highlightedWaterBlocks = React.useMemo(() => {
        if (highlights.mode !== 'boat') return [];
        if (game.phase === Phase.JackMove && game.jackCircle !== null) {
            const wb = WATER_BLOCK_BY_CIRCLE[game.jackCircle];
            return wb ? [wb] : [];
        }
        if (game.phase === Phase.InvestigatorMove && game.activeInvestigator === 'blue') {
            const pos = game.investigatorPositions.blue;
            if (!pos) return [];
            return WATER_BLOCKS.filter(wb => (WATER_BLOCK_CROSSINGS[wb.id] || []).indexOf(pos) !== -1);
        }
        return [];
    }, [highlights.mode, game.phase, game.jackCircle, game.activeInvestigator, game.investigatorPositions.blue]);

    // Ripple coords from lastAction (clue found/miss, arrest, discovery reveal)
    const rippleCoords = React.useMemo(() => {
        if (!rippleAction) return null;
        if (rippleAction.circleId && CIRCLE_BY_ID[rippleAction.circleId]) {
            const c = CIRCLE_BY_ID[rippleAction.circleId];
            let color = WH_COLORS.house;
            if (rippleAction.kind === 'clue_found') color = WH_COLORS.clue;
            else if (rippleAction.kind === 'discovery_revealed' || rippleAction.kind === 'jack_started') color = WH_COLORS.discovery;
            else if (rippleAction.kind === 'arrest_success') color = '#2a7f55';
            else if (rippleAction.kind === 'arrest_miss') color = WH_COLORS.discovery;
            else if (rippleAction.kind === 'clue_miss') color = '#6e6573';
            return { x: c.x, y: c.y, color, key: `rip-${rippleAction.id}` };
        }
        return null;
    }, [rippleAction]);

    // Preview polyline coordinates
    const previewPoints = React.useMemo(() => {
        if (highlights.previewPath.length < 2) return '';
        return highlights.previewPath
            .map(k => {
                const p = nodeCoords(k);
                return `${p.x},${p.y}`;
            })
            .join(' ');
    }, [highlights.previewPath]);

    // Jack's private current-round trail (visible only to Jack during play)
    const jackTrailPoints = React.useMemo(() => {
        if (game.phase === Phase.GameOver || !game.currentRoundSteps || game.currentRoundSteps.length < 2) {
            return '';
        }
        return game.currentRoundSteps
            .map(cid => {
                const c = CIRCLE_BY_ID[cid];
                return c ? `${c.x},${c.y}` : '';
            })
            .filter(Boolean)
            .join(' ');
    }, [game.phase, game.currentRoundSteps]);

    const showQuadBar = game.phase === Phase.SetupDiscoveries && game.myRole === 'jack';

    return (
        <div
            ref={stageRef}
            className={cx('wh-map-stage', isDragging && 'is-dragging')}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
        >
            {/* Top-left floating phase/turn status + optional Quadrant jump chips */}
            <div className="wh-map-hud-top">
                <div className={cx('wh-status-pill', isMyTurn && 'is-mine')}>
                    <Icon
                        id={
                            game.phase === Phase.GameOver
                                ? 'trophy'
                                : game.activeInvestigator
                                ? invIconId(game.activeInvestigator)
                                : 'tophat'
                        }
                        size={14}
                        color={isMyTurn ? '#ffffff' : WH_COLORS.house}
                        bg={isMyTurn ? WH_COLORS.house : '#ffffff'}
                    />
                    <span>{statusText}</span>
                </div>

                {showQuadBar && (
                    <div className="wh-quad-bar" role="group" aria-label="Jump to quadrant">
                        {QUADRANTS.map(q => {
                            const meta = QUADRANT_META[q];
                            const picked = draftDiscoveries[q];
                            return (
                                <button
                                    key={q}
                                    type="button"
                                    className={cx('wh-quad-chip', picked !== undefined && 'is-picked')}
                                    onClick={() => {
                                        sfx.tap();
                                        glideTo(meta.cx, meta.cy, 1.95);
                                    }}
                                    title={`Zoom to ${meta.label}`}
                                >
                                    <span>{meta.short}</span>
                                    {picked !== undefined && <b className="wh-num">{picked}</b>}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Interactive Minimap PIP when zoomed in (tap or slide thumb to pan!) */}
            {camera.zoom > 1.35 && (
                <div
                    className="wh-minimap"
                    onPointerDown={handleMinimapPointerDown}
                    onPointerMove={handleMinimapPointerMove}
                    onPointerUp={handleMinimapPointerUp}
                    onPointerCancel={handleMinimapPointerUp}
                    title="Tap or drag minimap to pan"
                    role="button"
                    aria-label="Map overview"
                >
                    <svg viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}>
                        <rect x={0} y={0} width={MAP_SIZE} height={MAP_SIZE} fill="#f4eee2" />
                        <line x1={550} y1={0} x2={550} y2={MAP_SIZE} stroke="#d8ccb8" strokeWidth={12} />
                        <line x1={0} y1={550} x2={MAP_SIZE} y2={550} stroke="#d8ccb8" strokeWidth={12} />
                        {WATER_BLOCKS.map(wb => (
                            <polygon key={wb.id} points={wb.points} fill="#a9cfd8" />
                        ))}
                        {game.roundClues.map(c => {
                            const n = CIRCLE_BY_ID[c.circleId];
                            return n ? <circle key={`mc-${c.circleId}`} cx={n.x} cy={n.y} r={24} fill={WH_COLORS.clue} /> : null;
                        })}
                        {game.revealedDiscoveries.map(cid => {
                            const n = CIRCLE_BY_ID[cid];
                            return n ? <circle key={`md-${cid}`} cx={n.x} cy={n.y} r={34} fill={WH_COLORS.discovery} /> : null;
                        })}
                        {INVESTIGATOR_ORDER.map(col => {
                            const sid = game.investigatorPositions[col];
                            const s = sid ? CROSSING_BY_ID[sid] : null;
                            return s ? (
                                <circle
                                    key={`mi-${col}`}
                                    cx={s.x}
                                    cy={s.y}
                                    r={34}
                                    fill={INV_TONES[col].deep}
                                    stroke="#ffffff"
                                    strokeWidth={12}
                                />
                            ) : null;
                        })}
                        {game.jackCircle !== null && CIRCLE_BY_ID[game.jackCircle] && (
                            <circle
                                cx={CIRCLE_BY_ID[game.jackCircle].x}
                                cy={CIRCLE_BY_ID[game.jackCircle].y}
                                r={38}
                                fill={WH_COLORS.jack}
                                stroke="#ffffff"
                                strokeWidth={12}
                            />
                        )}
                        {/* Live viewport indicator rectangle */}
                        <rect
                            x={vb.minX}
                            y={vb.minY}
                            width={vb.viewW}
                            height={vb.viewH}
                            fill="rgba(47, 59, 82, 0.14)"
                            stroke={WH_COLORS.house}
                            strokeWidth={22}
                            rx={18}
                        />
                    </svg>
                </div>
            )}

            {/* Bottom-left Quick Piece Focus Chips */}
            <div className="wh-map-focus-strip">
                {game.jackCircle !== null && CIRCLE_BY_ID[game.jackCircle] && (
                    <button
                        type="button"
                        className={cx('wh-focus-chip c-jack', game.phase === Phase.JackMove && 'is-turn')}
                        onClick={() => {
                            const c = CIRCLE_BY_ID[game.jackCircle!];
                            sfx.tap();
                            glideTo(c.x, c.y, 2.5);
                        }}
                        title="Center on Jack"
                    >
                        <Icon id="tophat" size={14} color="#ffffff" bg={WH_COLORS.jack} />
                        <span className="wh-num">{game.jackCircle}</span>
                    </button>
                )}
                {INVESTIGATOR_ORDER.map(col => {
                    const sid = game.investigatorPositions[col];
                    const s = sid ? CROSSING_BY_ID[sid] : null;
                    if (!s) return null;
                    const isTurn = game.activeInvestigator === col;
                    const tone = INV_TONES[col];
                    return (
                        <button
                            key={col}
                            type="button"
                            className={cx('wh-focus-chip', `c-${col}`, isTurn && 'is-turn')}
                            onClick={() => {
                                sfx.tap();
                                glideTo(s.x, s.y, 2.5);
                            }}
                            title={`Center on ${INVESTIGATOR_META[col].name}`}
                        >
                            <Icon id={invIconId(col)} size={14} color={tone.ink} bg={tone.fill} />
                            <span>{INVESTIGATOR_META[col].priority}</span>
                        </button>
                    );
                })}
            </div>

            {/* Right-edge thumb camera controls */}
            <div className="wh-map-controls" role="group" aria-label="Map zoom controls">
                <button
                    type="button"
                    className={cx('wh-icon-btn', isMacro && 'is-on')}
                    onClick={handleFitToggle}
                    title={isMacro ? 'Return to street zoom' : 'Macro view (fit whole board)'}
                    aria-label={isMacro ? 'Return to street zoom' : 'Fit whole board'}
                >
                    <Icon
                        id="fit"
                        size={18}
                        color={isMacro ? '#ffffff' : WH_COLORS.ink}
                        bg={isMacro ? WH_COLORS.house : '#ffffff'}
                    />
                </button>
                <button
                    type="button"
                    className="wh-icon-btn"
                    onClick={handleFocusActive}
                    title="Focus active turn"
                    aria-label="Focus active turn"
                >
                    <Icon id="focus" size={18} color={WH_COLORS.ink} />
                </button>
                <button
                    type="button"
                    className="wh-icon-btn"
                    onClick={() => handleZoomStep(1)}
                    disabled={camera.zoom >= MAX_ZOOM - 0.05}
                    title="Zoom in"
                    aria-label="Zoom in"
                >
                    <Icon id="plus" size={16} color={WH_COLORS.ink} />
                </button>
                <button
                    type="button"
                    className="wh-icon-btn"
                    onClick={() => handleZoomStep(-1)}
                    disabled={camera.zoom <= MIN_ZOOM + 0.05}
                    title="Zoom out"
                    aria-label="Zoom out"
                >
                    <Icon id="minus" size={16} color={WH_COLORS.ink} />
                </button>
                <div className="wh-zoom-badge">{Math.round(camera.zoom * 100)}%</div>
            </div>

            {/* Main Vector Map SVG */}
            <svg
                className="wh-map-svg"
                viewBox={`${vb.minX} ${vb.minY} ${vb.viewW} ${vb.viewH}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Whitehall Mystery London Map"
            >
                <StaticCartography />

                {/* Quadrant corner anchors visible at Macro zoom */}
                {camera.zoom < 1.65 && (
                    <g pointerEvents="none" opacity={clamp((1.65 - camera.zoom) * 0.9, 0, 0.55)}>
                        {[
                            { q: 'bA', x: 52, y: 46, anchor: 'start' as const, label: 'NW · bA' },
                            { q: 'bB', x: 1048, y: 46, anchor: 'end' as const, label: 'NE · bB' },
                            { q: 'aA', x: 52, y: 1068, anchor: 'start' as const, label: 'SW · aA' },
                            { q: 'aB', x: 1048, y: 1068, anchor: 'end' as const, label: 'SE · aB' },
                        ].map(item => (
                            <text
                                key={`qw-${item.q}`}
                                x={item.x}
                                y={item.y}
                                textAnchor={item.anchor}
                                dominantBaseline="central"
                                fontSize={20}
                                fontWeight={800}
                                fill="#998b76"
                                letterSpacing="2"
                            >
                                {item.label}
                            </text>
                        ))}
                    </g>
                )}

                {/* Active Alley Block Highlight Overlay */}
                {highlightedAlleyBlocks.map(blk => (
                    <polygon
                        key={`hab-${blk.id}`}
                        points={blk.points}
                        fill="#f7dfad"
                        fillOpacity={0.62}
                        stroke="#a86d28"
                        strokeWidth={3}
                        strokeLinejoin="round"
                        pointerEvents="none"
                    />
                ))}

                {/* Active Boat Water Zone Highlight Overlay */}
                {highlightedWaterBlocks.map(wb => (
                    <polygon
                        key={`hwb-${wb.id}`}
                        points={wb.points}
                        fill="#7ec3d6"
                        fillOpacity={0.45}
                        stroke={WH_COLORS.waterDeep}
                        strokeWidth={3.5}
                        strokeDasharray="8 5"
                        strokeLinejoin="round"
                        pointerEvents="none"
                    />
                ))}

                {/* Jack's private current-round breadcrumb trail */}
                {jackTrailPoints && (
                    <polyline
                        points={jackTrailPoints}
                        fill="none"
                        stroke={WH_COLORS.jack}
                        strokeWidth={4}
                        strokeOpacity={0.45}
                        strokeDasharray="6 6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                    />
                )}

                {/* Game Over: Full Hunt Trail Replay for all rounds! */}
                {game.phase === Phase.GameOver && game.allRoundTrails && (
                    <g pointerEvents="none">
                        {game.allRoundTrails.map((rt, idx) => {
                            const pts = rt.steps
                                .map(cid => {
                                    const c = CIRCLE_BY_ID[cid];
                                    return c ? `${c.x},${c.y}` : '';
                                })
                                .filter(Boolean)
                                .join(' ');
                            const col = ROUND_TRAIL_COLORS[idx % ROUND_TRAIL_COLORS.length];
                            return (
                                <g key={`trail-${rt.round}`}>
                                    <polyline
                                        points={pts}
                                        fill="none"
                                        stroke="#ffffff"
                                        strokeWidth={7.5}
                                        strokeOpacity={0.8}
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                    <polyline
                                        points={pts}
                                        fill="none"
                                        stroke={col}
                                        strokeWidth={4.2}
                                        strokeOpacity={0.9}
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </g>
                            );
                        })}
                    </g>
                )}

                {/* Staged Move Animated Preview Path */}
                {previewPoints && (
                    <g pointerEvents="none">
                        <polyline
                            points={previewPoints}
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth={8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={0.85}
                        />
                        <polyline
                            points={previewPoints}
                            fill="none"
                            stroke={highlights.mode === 'arrest' ? WH_COLORS.discovery : WH_COLORS.house}
                            strokeWidth={4.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="wh-preview-path"
                        />
                    </g>
                )}

                {/* Crossings (174 intersections) */}
                <g>
                    {CROSSINGS.map(s => {
                        const interactive = highlights.interactiveCrossings.has(s.id);
                        const staged = highlights.stagedCrossing === s.id;
                        const size = s.starting ? 12 : 8.5;
                        const half = size / 2;

                        return (
                            <g key={s.id}>
                                {interactive && (
                                    <circle
                                        cx={s.x}
                                        cy={s.y}
                                        r={staged ? 19 : 15}
                                        fill={staged ? WH_COLORS.house : WH_COLORS.clue}
                                        fillOpacity={staged ? 0.25 : 0.2}
                                        stroke={staged ? WH_COLORS.house : WH_COLORS.clue}
                                        strokeWidth={staged ? 3 : 2.2}
                                        className={!staged ? 'wh-pulse-ring' : undefined}
                                        pointerEvents="none"
                                    />
                                )}
                                <rect
                                    x={s.x - half}
                                    y={s.y - half}
                                    width={size}
                                    height={size}
                                    rx={2.4}
                                    fill={staged ? WH_COLORS.house : '#3a333d'}
                                    stroke={s.starting ? '#e2a31b' : '#f6f1e7'}
                                    strokeWidth={s.starting ? 2.6 : 1.3}
                                    pointerEvents="none"
                                />
                                {interactive && (
                                    <circle
                                        cx={s.x}
                                        cy={s.y}
                                        r={22}
                                        fill="transparent"
                                        className="wh-node-hit"
                                        onClick={() => clickCrossing(s.id)}
                                    />
                                )}
                            </g>
                        );
                    })}
                </g>

                {/* Numbered Circles (189 London street nodes) */}
                <g>
                    {CIRCLES.map(c => {
                        const interactive = highlights.interactiveCircles.has(c.id);
                        const staged = stagedCircleSet.has(c.id);
                        const isCoachMid = highlights.coachMidCircle === c.id;
                        const hasClue = clueSet.has(c.id);
                        const revNum = revealedIndex[c.id];
                        const isSecretDisc = secretSet.has(c.id) && !revNum;
                        const isCleared = clearedSet.has(c.id);

                        const r = interactive || staged || isCoachMid ? 14 : 11.8;

                        let fill = '#fffdf9';
                        let stroke = '#4d434f';
                        let textFill = '#27222d';
                        if (c.color === 'black') {
                            fill = '#332d39';
                            stroke = '#1e1922';
                            textFill = '#f8f4ec';
                        } else if (c.color === 'blue') {
                            fill = '#2d7da1';
                            stroke = c.border ? '#1e1922' : '#1b536e';
                            textFill = '#ffffff';
                        }

                        const highlightStroke =
                            highlights.mode === 'arrest'
                                ? WH_COLORS.discovery
                                : highlights.mode === 'boat'
                                ? WH_COLORS.waterDeep
                                : highlights.mode === 'alley'
                                ? WH_COLORS.alley
                                : WH_COLORS.clue;

                        const showText = !isMacro || interactive || staged || isCoachMid || hasClue || Boolean(revNum) || isSecretDisc;

                        return (
                            <g key={c.id}>
                                {/* Interactive / Staged Halo */}
                                {(interactive || staged || isCoachMid) && (
                                    <circle
                                        cx={c.x}
                                        cy={c.y}
                                        r={staged || isCoachMid ? 21 : 18.5}
                                        fill={staged ? highlightStroke : highlightStroke}
                                        fillOpacity={staged ? 0.28 : 0.16}
                                        stroke={staged ? WH_COLORS.house : highlightStroke}
                                        strokeWidth={staged ? 3.2 : 2.2}
                                        className={!staged && !isCoachMid ? 'wh-pulse-ring' : undefined}
                                        pointerEvents="none"
                                    />
                                )}

                                {/* Yellow Clue Glow Ring */}
                                {hasClue && (
                                    <circle
                                        cx={c.x}
                                        cy={c.y}
                                        r={16.5 * markerScale * 0.92}
                                        fill={WH_COLORS.clueSoft}
                                        fillOpacity={0.85}
                                        stroke={WH_COLORS.clue}
                                        strokeWidth={3}
                                        className="wh-clue-drop"
                                        pointerEvents="none"
                                    />
                                )}

                                {/* Jack's Secret Unvisited Discovery Target Reticle */}
                                {isSecretDisc && (
                                    <circle
                                        cx={c.x}
                                        cy={c.y}
                                        r={18 * markerScale * 0.9}
                                        fill={WH_COLORS.discoverySoft}
                                        fillOpacity={0.55}
                                        stroke={WH_COLORS.discovery}
                                        strokeWidth={2.6}
                                        strokeDasharray="5 3"
                                        pointerEvents="none"
                                    />
                                )}

                                {/* Main Circle Body */}
                                <circle
                                    cx={c.x}
                                    cy={c.y}
                                    r={r}
                                    fill={fill}
                                    stroke={staged ? WH_COLORS.house : stroke}
                                    strokeWidth={c.border ? 2.8 : staged ? 2.6 : 1.6}
                                    pointerEvents="none"
                                />

                                {/* Secondary ring for black/blue greyscale distinction */}
                                {c.color === 'blue' && (
                                    <circle
                                        cx={c.x}
                                        cy={c.y}
                                        r={r - 2.6}
                                        fill="none"
                                        stroke="#ffffff"
                                        strokeWidth={0.9}
                                        strokeOpacity={0.55}
                                        strokeDasharray="2.5 2"
                                        pointerEvents="none"
                                    />
                                )}

                                {/* Numeral Label (LOD aware) */}
                                {showText && (
                                    <text
                                        x={c.x}
                                        y={c.y + 0.5}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                        fontSize={c.id >= 100 ? 8.8 : 9.8}
                                        fontWeight={700}
                                        fill={textFill}
                                        opacity={isMacro && !interactive && !staged && !hasClue && !revNum ? 0.55 : 1}
                                        pointerEvents="none"
                                    >
                                        {c.id}
                                    </text>
                                )}

                                {/* Cleared empty check indicator (this turn) */}
                                {isCleared && !hasClue && (
                                    <g pointerEvents="none" opacity={0.85}>
                                        <circle cx={c.x + 10} cy={c.y - 10} r={6} fill="#ffffff" stroke="#8a7f8f" strokeWidth={1.2} />
                                        <path
                                            d={`M ${c.x + 7.5} ${c.y - 12.5} L ${c.x + 12.5} ${c.y - 7.5} M ${c.x + 12.5} ${c.y - 12.5} L ${c.x + 7.5} ${c.y - 7.5}`}
                                            stroke="#6e6573"
                                            strokeWidth={1.6}
                                            strokeLinecap="round"
                                        />
                                    </g>
                                )}

                                {/* Red Discovery Marker Badge (publicly revealed 1..4) */}
                                {revNum && (
                                    <g
                                        transform={`translate(${c.x}, ${c.y}) scale(${markerScale})`}
                                        pointerEvents="none"
                                    >
                                        <circle cx={0} cy={0} r={14} fill={WH_COLORS.discovery} stroke="#ffffff" strokeWidth={2.4} />
                                        <text
                                            x={0}
                                            y={0.5}
                                            textAnchor="middle"
                                            dominantBaseline="central"
                                            fontSize={12}
                                            fontWeight={800}
                                            fill="#ffffff"
                                        >
                                            {revNum}
                                        </text>
                                    </g>
                                )}

                                {/* Generous touch hit target when interactive */}
                                {interactive && (
                                    <circle
                                        cx={c.x}
                                        cy={c.y}
                                        r={23}
                                        fill="transparent"
                                        className="wh-node-hit"
                                        onClick={() => clickCircle(c.id)}
                                    />
                                )}
                            </g>
                        );
                    })}
                </g>

                {/* Animated Event Ripple (clue found, miss, arrest, discovery reveal) */}
                {rippleCoords && (
                    <circle
                        key={rippleCoords.key}
                        cx={rippleCoords.x}
                        cy={rippleCoords.y}
                        r={12}
                        fill="none"
                        stroke={rippleCoords.color}
                        className="wh-ripple-ring"
                        pointerEvents="none"
                    />
                )}

                {/* Jack's Token (visible only to Jack, or to everyone at Game Over) */}
                {game.jackCircle !== null && CIRCLE_BY_ID[game.jackCircle] && (
                    <JackTokenSvg
                        x={CIRCLE_BY_ID[game.jackCircle].x}
                        y={CIRCLE_BY_ID[game.jackCircle].y}
                        scale={pieceScale}
                        isActive={game.phase === Phase.JackMove}
                    />
                )}

                {/* Investigator Pawns (Yellow, Blue, Red) */}
                <g>
                    {INVESTIGATOR_ORDER.map(col => {
                        const sid = game.investigatorPositions[col];
                        const s = sid ? CROSSING_BY_ID[sid] : null;
                        if (!s) return null;
                        const interactive = highlights.interactiveCrossings.has(sid!);
                        return (
                            <InvestigatorPawnSvg
                                key={col}
                                color={col}
                                x={s.x}
                                y={s.y}
                                scale={pieceScale}
                                isActive={game.activeInvestigator === col}
                                onClick={interactive ? () => clickCrossing(sid!) : undefined}
                            />
                        );
                    })}
                </g>
            </svg>
        </div>
    );
};
