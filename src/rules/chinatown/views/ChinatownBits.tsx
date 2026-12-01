/**
 * ChinatownBits.tsx — shared visual pieces: icons, player chips, shop tiles,
 * deeds, the street map, deal chips and event lines.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { People, PeopleText, PlayerAvatar, PlayerInline } from '../../lobby/players';
import { Board, DISTRICT_GRIDS, SHOPS, SHOP_TYPES, ShopType, TileCounts, businessesOf, fmtMoney } from '../ChinatownData';
import { GameEvent, PublicPlayer, Trade, TradeSide, sideIsEmpty } from '../ChinatownGameState';
import { CT_ICONS, SHOP_TONES } from '../ChinatownAssets';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

export const Icon: React.FC<{ id: string; size?: number; color?: string; bg?: string; className?: string; title?: string }> = (p) => (
    <Glyph icons={CT_ICONS} {...p} />
);

/** A shop's silhouette in its tile's ink. */
export const ShopIcon: React.FC<{ shop: ShopType; size?: number; className?: string }> = ({ shop, size, className }) => (
    <Glyph icons={CT_ICONS} id={shop} size={size} color={SHOP_TONES[shop].ink} bg={SHOP_TONES[shop].color} className={className} />
);

const tileStyle = (shop: ShopType): React.CSSProperties => ({ background: SHOP_TONES[shop].color, color: SHOP_TONES[shop].ink });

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
    const Tag: any = props.onClick ? 'button' : 'span';
    return (
        <Tag className={cx('ct-chip', props.small && 'small', props.selected && 'on', props.onClick && 'tap', props.status)}
            onClick={props.onClick} type={props.onClick ? 'button' : undefined}
            aria-pressed={props.onClick ? !!props.selected : undefined}>
            <PlayerAvatar p={p} size={props.small ? 20 : 26} />
            <span className="ct-chip-name">{props.me ? 'You' : p.name}</span>
            {props.status === 'done' && <span className="ct-chip-status" key="done"><Icon id="check" size={11} title="Done" /></span>}
            {props.status === 'waiting' && <span className="ct-chip-status wait"><Icon id="wait" size={12} bg="#fff" title="Still deciding" /></span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// Shop tile
// ---------------------------------------------------------------------------

export function ShopTile(props: {
    shop: ShopType; count?: number; size?: 'sm' | 'md'; selected?: boolean;
    onClick?: () => void; caption?: string | null; good?: boolean;
}) {
    const info = SHOPS[props.shop];
    const Tag: any = props.onClick ? 'button' : 'span';
    return (
        <Tag className={cx('ct-tile', props.size || 'md', props.selected && 'on', props.onClick && 'tap')}
            style={tileStyle(props.shop)} onClick={props.onClick} type={props.onClick ? 'button' : undefined}
            aria-pressed={props.onClick ? !!props.selected : undefined}
            title={`${info.name}: complete at ${info.max}`}>
            <ShopIcon shop={props.shop} className="ct-tile-art" />
            <span className="ct-tile-name">{info.name}</span>
            <span className="ct-tile-max">{info.max}</span>
            {props.count !== undefined && props.count > 1 && <span className="ct-tile-count" key={props.count}>{props.count}</span>}
            {props.caption && <span className={cx('ct-tile-caption', props.good && 'good')}>{props.caption}</span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// Building deed
// ---------------------------------------------------------------------------

export function BuildingCard(props: {
    id: number; selected?: boolean; onClick?: () => void; tag?: string | null; disabled?: boolean; index?: number; deal?: boolean;
}) {
    const Tag: any = props.onClick ? 'button' : 'span';
    return (
        <Tag className={cx('ct-deed', props.selected && 'on', props.disabled && 'off', props.deal && 'deal')}
            style={{ '--i': props.index || 0 } as React.CSSProperties}
            onClick={props.disabled ? undefined : props.onClick} type={props.onClick ? 'button' : undefined}
            aria-pressed={props.onClick ? !!props.selected : undefined}>
            <Icon id="building" size={30} bg="#fffdf7" className="ct-deed-art" />
            <b>{props.id}</b>
            <small>{props.tag || ' '}</small>
            {props.selected && <span className="ct-deed-check"><Icon id="check" size={12} color="#ffffff" /></span>}
        </Tag>
    );
}

// ---------------------------------------------------------------------------
// The street map
// ---------------------------------------------------------------------------

export interface CellDecoration {
    className?: string;
    badge?: React.ReactNode;
    onClick?: () => void;
}

export interface BoardViewProps {
    board: Board;
    people: People;
    complete: Set<number>;
    decorate?: (id: number) => CellDecoration | null;
}

export class BoardView extends React.Component<BoardViewProps, {}> {
    /** Same owner, same shop: drawn as one shape. */
    private joined(a: number, b: number | undefined): boolean {
        if (!a || !b) return false;
        const x = this.props.board[a], y = this.props.board[b];
        return !!x && !!y && !!x.shop && x.shop === y.shop && x.owner === y.owner;
    }

    private renderCell(grid: number[][], r: number, c: number) {
        const id = grid[r][c];
        const key = `${r}-${c}`;
        if (!id) return <span key={key} className="ct-cell void" aria-hidden="true" />;

        const { board, people, complete, decorate } = this.props;
        const cell = board[id] || { owner: null, shop: null };
        const deco = (decorate && decorate(id)) || {};
        const owner = cell.owner ? people[cell.owner] : undefined;
        const style = {
            ...(cell.shop ? tileStyle(cell.shop) : {}),
            ...(owner ? { '--acc': owner.accent } : {})
        } as React.CSSProperties;

        const right = this.joined(id, grid[r][c + 1]), left = this.joined(id, grid[r][c - 1]);
        const below = this.joined(id, (grid[r + 1] || [])[c]), above = this.joined(id, (grid[r - 1] || [])[c]);

        const Tag: any = deco.onClick ? 'button' : 'span';
        return (
            <Tag key={key} style={style} onClick={deco.onClick} type={deco.onClick ? 'button' : undefined}
                className={cx('ct-cell', cell.shop ? 'shop' : cell.owner ? 'owned' : 'free', complete.has(id) && 'complete',
                    right && 'join-r', below && 'join-b', left && 'join-l', above && 'join-t',
                    right && below && this.joined(id, (grid[r + 1] || [])[c + 1]) && 'join-br',
                    deco.onClick && 'tap', deco.className)}
                aria-label={`Building ${id}${cell.shop ? `, ${SHOPS[cell.shop].name}` : ''}${owner ? `, owned by ${owner.name}` : ''}`}>
                <span className="ct-cell-num">{id}</span>
                {cell.shop && <span className="ct-cell-art" key={cell.shop}><ShopIcon shop={cell.shop} /></span>}
                {owner && <span className="ct-cell-owner" key={owner.id}><PlayerAvatar p={owner} title="" /></span>}
                {deco.badge && <span className="ct-cell-badge">{deco.badge}</span>}
            </Tag>
        );
    }

    public render() {
        return (
            <div className="ct-board-wrap">
                <div className="ct-board">
                    {DISTRICT_GRIDS.map((grid, d) => (
                        <div key={d} className="ct-district" style={{ gridTemplateColumns: `repeat(${grid[0].length}, var(--cell))` }}>
                            {grid.map((row, r) => row.map((_id, c) => this.renderCell(grid, r, c)))}
                        </div>
                    ))}
                </div>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------

export function BuildingChip(props: { id: number; board: Board; onRemove?: () => void }) {
    const cell = props.board[props.id];
    const shop = cell ? cell.shop : null;
    return (
        <span className="ct-bchip" style={shop ? tileStyle(shop) : undefined} title={shop ? `Building ${props.id}: ${SHOPS[shop].name}` : `Building ${props.id}`}>
            {shop ? <ShopIcon shop={shop} size={17} /> : <Icon id="building" size={15} bg="#fffdf7" />}
            <b>{props.id}</b>
            {props.onRemove && (
                <button type="button" className="ct-bchip-x" aria-label={`Remove building ${props.id}`}
                    onClick={(e) => { e.stopPropagation(); props.onRemove(); }}><Icon id="cross" size={9} /></button>
            )}
        </span>
    );
}

export const TileChip: React.FC<{ shop: ShopType; n?: number }> = ({ shop, n = 1 }) => (
    <span className="ct-tchip" style={tileStyle(shop)} title={SHOPS[shop].name}>
        <ShopIcon shop={shop} size={18} />{n > 1 && <b>&times;{n}</b>}
    </span>
);

export const TileChips: React.FC<{ tiles: TileCounts }> = ({ tiles }) => (
    <>{SHOP_TYPES.filter(t => (tiles[t] || 0) > 0).map(t => <TileChip key={t} shop={t} n={tiles[t]} />)}</>
);

export const CashChip: React.FC<{ k: number }> = ({ k }) => (
    <span className="ct-mchip"><Icon id="cash" size={16} bg="#d4efcd" /><b>{fmtMoney(k)}</b></span>
);

/** Everything one side of a deal hands over. */
export function SideChips(props: { side: TradeSide; board: Board }) {
    const s = props.side;
    if (!s || sideIsEmpty(s)) return <span className="ct-muted">nothing</span>;
    return (
        <span className="ct-side-chips">
            {s.buildings.map(id => <BuildingChip key={id} id={id} board={props.board} />)}
            <TileChips tiles={s.tiles} />
            {s.money ? <CashChip k={s.money} /> : null}
        </span>
    );
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

const EVENT_ICONS: { [k: string]: string } = {
    round: 'lantern', reveal: 'deed', offer: 'swap', trade: 'swap', phase: 'build', income: 'cash', gameover: 'trophy', fail: 'cross', info: 'info'
};

const EVENT_COLORS: { [k: string]: string } = { trade: '#2f8f5b', income: '#2f8f5b', offer: '#2f72b8', info: '#776a5e', fail: '#776a5e' };

/** One event as a sentence of players and chips. A done deal shows what changed hands. */
export const EventLine: React.FC<{ e: GameEvent; people: People; me: string; trades: Trade[]; board: Board }> = ({ e, people, me, trades, board }) => {
    const t = e.kind === 'trade' && e.tradeId !== undefined ? trades.find(x => x.id === e.tradeId) : undefined;
    return (
        <>
            <span className="ct-ev" style={{ background: EVENT_COLORS[e.kind] || '#c8362b' }}>
                <Icon id={EVENT_ICONS[e.kind] || 'info'} size={16} color="#ffffff" bg={EVENT_COLORS[e.kind] || '#c8362b'} />
            </span>
            {t ? (
                <span className="ct-ev-deal">
                    {t.parties.map(pid => (
                        <span key={pid}><PlayerInline p={people[pid]} me={pid === me} size={20} /> gave <SideChips side={t.gives[pid]} board={board} /></span>
                    ))}
                </span>
            ) : <span className="ct-ev-text"><PeopleText text={e.text} people={people} me={me} size={20} /></span>}
        </>
    );
};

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
        <span className="ct-stepper">
            <button type="button" disabled={props.value - step < props.min} onClick={() => props.onChange(props.value - step)} aria-label="Less">&minus;</button>
            <span className="ct-step-val" key={String(props.value)}>{props.label !== undefined ? props.label : props.value}</span>
            <button type="button" disabled={props.value + step > props.max} onClick={() => props.onChange(props.value + step)} aria-label="More">+</button>
        </span>
    );
}

export const Dots: React.FC = () => <span className="ct-dots" aria-hidden="true"><i /><i /><i /></span>;

/** "Waiting for Ana, Ben". */
export const Waiting: React.FC<{ players: PublicPlayer[]; children?: React.ReactNode }> = ({ players, children }) => (
    <span className="ct-wait">
        {children}
        <span>Waiting for</span>
        {players.length ? players.map(p => <PlayerInline key={p.id} p={p} size={20} />) : <span>everyone</span>}
        <Dots />
    </span>
);
