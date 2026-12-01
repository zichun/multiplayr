/**
 * ChinatownBits.tsx - Shared presentational pieces: board, shop tiles,
 * building cards, player chips.
 */

import * as React from 'react';
import {
    Board, DISTRICT_GRIDS, SHOPS, ShopType, businessesOf, fmtMoney
} from '../ChinatownData';
import { PublicPlayer } from '../ChinatownGameState';

/** Pick black or white text for a background colour. */
export const inkFor = (hex: string): string => {
    const h = (hex || '#888888').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const r = parseInt(full.substr(0, 2), 16);
    const g = parseInt(full.substr(2, 2), 16);
    const b = parseInt(full.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1b1b1b' : '#ffffff';
};

export type AccentMap = { [playerId: string]: string };

export const accentMap = (players: PublicPlayer[]): AccentMap => {
    const m: AccentMap = {};
    players.forEach(p => { m[p.id] = p.accent; });
    return m;
};

/** Ids of buildings that are part of a complete business (any owner). */
export const completeBuildingIds = (board: Board, players: PublicPlayer[]): Set<number> => {
    const s = new Set<number>();
    for (const p of players) {
        for (const b of businessesOf(board, p.id)) {
            if (b.complete) b.buildings.forEach(id => s.add(id));
        }
    }
    return s;
};

// ---------------------------------------------------------------------------
// Player chip
// ---------------------------------------------------------------------------

export function PlayerChip(props: {
    player: PublicPlayer; me?: boolean; status?: 'done' | 'waiting' | null; small?: boolean;
    selected?: boolean; onClick?: () => void;
}) {
    const p = props.player;
    const cls = ['ct-chip'];
    if (props.small) cls.push('is-small');
    if (props.selected) cls.push('is-selected');
    if (props.onClick) cls.push('is-clickable');
    if (props.status === 'done') cls.push('is-done');
    if (props.status === 'waiting') cls.push('is-waiting');
    const Tag: any = props.onClick ? 'button' : 'span';
    return (
        <Tag className={cls.join(' ')} onClick={props.onClick} type={props.onClick ? 'button' : undefined}>
            <span className="ct-chip-dot" style={{ background: p.accent }} />
            <span className="ct-chip-name">{props.me ? 'You' : p.name}</span>
            {props.status === 'done' && <span className="ct-chip-status" aria-label="done">✓</span>}
            {props.status === 'waiting' && <span className="ct-chip-status" aria-label="waiting">…</span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// Shop tile
// ---------------------------------------------------------------------------

export function ShopTile(props: {
    shop: ShopType; count?: number; size?: 'sm' | 'md' | 'lg'; selected?: boolean;
    disabled?: boolean; onClick?: () => void; caption?: string | null;
}) {
    const info = SHOPS[props.shop];
    const cls = ['ct-tile', `size-${props.size || 'md'}`];
    if (props.selected) cls.push('is-selected');
    if (props.disabled) cls.push('is-disabled');
    if (props.onClick) cls.push('is-clickable');
    const Tag: any = props.onClick ? 'button' : 'div';
    return (
        <Tag
            className={cls.join(' ')}
            style={{ background: info.color, color: info.ink }}
            onClick={props.disabled ? undefined : props.onClick}
            type={props.onClick ? 'button' : undefined}
            title={`${info.name} — complete at ${info.max}`}
        >
            <span className="ct-tile-name">{info.name}</span>
            <span className="ct-tile-glyph" aria-hidden="true">{info.glyph}</span>
            <span className="ct-tile-max">{info.max}</span>
            {props.count !== undefined && props.count > 1 && <span className="ct-tile-count">×{props.count}</span>}
            {props.caption && <span className="ct-tile-caption">{props.caption}</span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// Building card (the numbered deed)
// ---------------------------------------------------------------------------

export function BuildingCard(props: {
    id: number; selected?: boolean; onClick?: () => void; tag?: string | null; disabled?: boolean;
}) {
    const cls = ['ct-deed'];
    if (props.selected) cls.push('is-selected');
    if (props.disabled) cls.push('is-disabled');
    const Tag: any = props.onClick ? 'button' : 'div';
    return (
        <Tag className={cls.join(' ')} onClick={props.disabled ? undefined : props.onClick} type={props.onClick ? 'button' : undefined}>
            <span className="ct-deed-num">{props.id}</span>
            {props.tag && <span className="ct-deed-tag">{props.tag}</span>}
            {props.selected && <span className="ct-deed-check" aria-label="kept">✓</span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

export interface CellDecoration {
    className?: string;
    badge?: string | null;
    onClick?: () => void;
}

export interface BoardViewProps {
    board: Board;
    accents: AccentMap;
    complete: Set<number>;
    decorate?: (id: number) => CellDecoration | null;
}

export class BoardView extends React.Component<BoardViewProps, {}> {
    private renderCell(id: number, key: string) {
        if (!id) {
            return <div key={key} className="ct-cell is-void" aria-hidden="true" />;
        }
        const cell = this.props.board[id] || { owner: null, shop: null };
        const deco = (this.props.decorate && this.props.decorate(id)) || {};
        const cls = ['ct-cell'];
        const style: React.CSSProperties = {};
        const accent = cell.owner ? this.props.accents[cell.owner] : null;

        if (cell.shop) {
            const info = SHOPS[cell.shop];
            cls.push('has-shop');
            style.background = info.color;
            style.color = info.ink;
        } else if (cell.owner) {
            cls.push('is-owned');
        } else {
            cls.push('is-free');
        }
        if (this.props.complete.has(id)) cls.push('is-complete');
        if (deco.className) cls.push(deco.className);
        if (deco.onClick) cls.push('is-clickable');

        const Tag: any = deco.onClick ? 'button' : 'div';
        return (
            <Tag
                key={key}
                className={cls.join(' ')}
                style={style}
                onClick={deco.onClick}
                type={deco.onClick ? 'button' : undefined}
                aria-label={`Building ${id}${cell.shop ? ', ' + SHOPS[cell.shop].name : ''}`}
            >
                {cell.shop ? (
                    <>
                        <span className="ct-cell-num">{id}</span>
                        <span className="ct-cell-glyph" aria-hidden="true">{SHOPS[cell.shop].glyph}</span>
                        {accent && <span className="ct-marker is-corner" style={{ background: accent }} />}
                    </>
                ) : cell.owner ? (
                    <span className="ct-marker is-center" style={{ background: accent || '#999', color: inkFor(accent || '#999') }}>{id}</span>
                ) : (
                    <span className="ct-cell-free-num">{id}</span>
                )}
                {deco.badge && <span className="ct-cell-badge">{deco.badge}</span>}
            </Tag>
        );
    }

    public render() {
        return (
            <div className="ct-board-wrap">
                <div className="ct-board">
                    {DISTRICT_GRIDS.map((grid, d) => (
                        <div key={d} className={`ct-district d${d + 1}`}
                            style={{ gridTemplateColumns: `repeat(${grid[0].length}, var(--cell))` }}>
                            {grid.map((row, r) => row.map((id, c) => this.renderCell(id, `${d}-${r}-${c}`)))}
                        </div>
                    ))}
                </div>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export function Money(props: { k: number; signed?: boolean }) {
    const txt = props.signed && props.k > 0 ? `+${fmtMoney(props.k)}` : fmtMoney(props.k);
    return <span className="ct-money">{txt}</span>;
}

export function Stepper(props: {
    value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label?: React.ReactNode;
}) {
    const step = props.step || 1;
    return (
        <div className="ct-stepper">
            <button type="button" className="ct-step-btn" disabled={props.value - step < props.min}
                onClick={() => props.onChange(props.value - step)} aria-label="decrease">−</button>
            <span className="ct-step-val">{props.label !== undefined ? props.label : props.value}</span>
            <button type="button" className="ct-step-btn" disabled={props.value + step > props.max}
                onClick={() => props.onChange(props.value + step)} aria-label="increase">+</button>
        </div>
    );
}
