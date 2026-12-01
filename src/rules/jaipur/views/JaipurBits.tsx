/**
 * JaipurBits.tsx — small shared visual primitives for Jaipur: icons, ware
 * coins, rupees, cards, seals, avatars, the token ladder and the hand fan.
 */

import * as React from 'react';
import { ExpressiveIcon } from '../../../client/lib/card-renderer/IconEngine';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { Palette } from '../../../client/lib/card-renderer/types';
import { Card, CardType, GOODS, Good, GOODS_TOKENS_VALUES, SEALS_TO_WIN } from '../JaipurGameState';
import { INK, JP_ICONS, TYPE_COLORS, TYPE_INK, TYPE_LABELS, backDef, cardDef } from '../JaipurAssets';

export interface JPPlayer {
    name: string;
    accent: string;
}

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** Width of an element, tracked live; `fallback` until it is first measured. */
export function useWidth<T extends HTMLElement>(fallback: number): [React.RefObject<T | null>, number] {
    const ref = React.useRef<T>(null);
    const [w, setW] = React.useState(fallback);
    React.useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const read = () => { if (el.clientWidth) setW(el.clientWidth); };
        read();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(read);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, w];
}

// ---------------------------------------------------------------------------
// icons
// ---------------------------------------------------------------------------

function tintPalette(color: string, bg: string): Palette {
    return {
        id: 'jp_tint', name: 'tint', background: bg, border: color, primary: color, secondary: color,
        accent: color, charcoal: INK, text: color, panelBg: bg, tertiary: color, success: color, danger: color
    };
}

/** Any icon from JP_ICONS. UI glyphs (check, swap, …) take `color`; coins and art carry their own colours. */
export const Icon: React.FC<{ id: string; size?: number; color?: string; bg?: string; className?: string; title?: string }> =
    ({ id, size = 20, color = INK, bg = '#ffffff', className, title }) => (
        <span className={cx('jp-icon', className)} style={{ width: size, height: size }} title={title}>
            {JP_ICONS[id] && <ExpressiveIcon icon={JP_ICONS[id]} palette={tintPalette(color, bg)} savedIcons={JP_ICONS} />}
        </span>
    );

/** The ware's coin. */
export const Coin: React.FC<{ type: CardType; size?: number; className?: string; title?: string }> =
    ({ type, size = 24, className, title }) => (
        <Icon id={`coin_${type}`} size={size} className={cx('jp-coin', className)} title={title || TYPE_LABELS[type]} />
    );

/** A row of ware coins, e.g. what was traded. */
export const Coins: React.FC<{ types: CardType[]; size?: number }> = ({ types, size = 20 }) => (
    <span className="jp-coins">
        {types.map((t, i) => <Coin key={i} type={t} size={size} />)}
    </span>
);

export const Rupees: React.FC<{ n: React.ReactNode; size?: number; className?: string }> = ({ n, size = 18, className }) => (
    <span className={cx('jp-rupees', className)}><Icon id="rupee" size={size} /><b key={String(n)}>{n}</b></span>
);

export const Seals: React.FC<{ n: number; size?: number; fresh?: boolean }> = ({ n, size = 24, fresh }) => (
    <span className="jp-seals" title={`${n} of ${SEALS_TO_WIN} Seals of Excellence`}>
        {Array.from({ length: Math.max(SEALS_TO_WIN, n) }).map((_, i) => (
            <Icon key={`${i}-${i < n}`} id={i < n ? 'seal' : 'seal_empty'} size={size} className={fresh && i === n - 1 ? 'jp-stamp' : ''} />
        ))}
    </span>
);

/** A token disc worth `value`, in its ware's colour (bonus tokens are plum, the camel token teal). */
export const TokenDisc: React.FC<{ type: string; value: React.ReactNode; size?: number; className?: string; style?: React.CSSProperties; title?: string }> =
    ({ type, value, size = 26, className, style, title }) => {
        const ware = (type === 'camel' ? 'camels' : type) as CardType;
        const bonus = type.startsWith('bonus');
        return (
            <span className={cx('jp-disc', bonus && 'bonus', className)} title={title}
                style={{
                    width: size, height: size, fontSize: Math.round(size * 0.5),
                    ...(bonus ? {} : { background: TYPE_COLORS[ware], color: TYPE_INK[ware] }), ...style
                }}>
                {value}
            </span>
        );
    };

// ---------------------------------------------------------------------------
// cards
// ---------------------------------------------------------------------------

export const JPCard: React.FC<{
    type: CardType | null;
    width?: number;
    onClick?: () => void;
    selected?: boolean;
    className?: string;
}> = ({ type, width = 64, onClick, selected, className }) => (
    <div className={cx('jp-card', type ? `t-${type}` : 't-back', selected && 'is-sel', onClick && 'is-tap', className)} style={{ width }}>
        <PlayingCard card={type ? cardDef(type) : backDef()} width={`${width}px`} customIcons={JP_ICONS}
            hoverable={false} selectable={!!onClick} selected={false} onClick={onClick} />
        {selected && <span className="jp-card-tick"><Icon id="check" size={12} color="#ffffff" /></span>}
    </div>
);

/** Hand cards collapse into one fan per ware, in value order. */
export function groupHand(hand: Card[]): Array<{ type: Good; cards: Card[] }> {
    return GOODS.map(type => ({ type, cards: hand.filter(c => c.type === type) })).filter(g => g.cards.length > 0);
}

const OVERLAP = 0.5;

/** The card width that lets `groups` fans of `n` cards in total fit in `avail` px on one line. */
export function fanCardWidth(avail: number, groups: number, n: number, gap: number, min = 52, max = 78): number {
    if (groups === 0) return max;
    const units = groups + (n - groups) * OVERLAP;
    return Math.max(min, Math.min(max, Math.floor((avail - (groups - 1) * gap) / units)));
}

export const HandFan: React.FC<{
    type: Good;
    cards: Card[];
    width: number;
    selected: number[];
    onToggle?: (id: number) => void;
    onAll?: () => void;
    dim?: boolean;
    children?: React.ReactNode;
}> = ({ type, cards, width, selected, onToggle, onAll, dim, children }) => {
    const picked = cards.filter(c => selected.includes(c.id)).length;
    return (
        <div className={cx('jp-fan', dim && 'is-dim', picked > 0 && 'is-picked')} style={{ ['--kind' as any]: TYPE_COLORS[type] }}>
            <div className="jp-fan-cards">
                {cards.map((c, i) => (
                    <div key={c.id} className={cx('jp-fan-slot', selected.includes(c.id) && 'up')}
                        style={{ marginLeft: i ? -Math.round(width * OVERLAP) : 0, zIndex: i }}>
                        <JPCard type={type} width={width} selected={selected.includes(c.id)} className="jp-deal"
                            onClick={onToggle && !dim ? () => onToggle(c.id) : undefined} />
                    </div>
                ))}
            </div>
            <div className="jp-fan-foot">
                {children}
                {onAll && !dim && cards.length > 1 && (
                    <button type="button" className={cx('jp-all', picked === cards.length && 'on')} onClick={onAll}
                        title={picked === cards.length ? 'Put these back' : `Pick all ${cards.length}`}>
                        {picked === cards.length ? 'none' : `all ${cards.length}`}
                    </button>
                )}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// token ladder
// ---------------------------------------------------------------------------

/** One ware's remaining tokens, best first; spent ones leave a faint socket. */
export const TokenLadder: React.FC<{ type: Good; left: number[]; highlight?: number; min?: boolean }> = ({ type, left, highlight = 0, min }) => {
    // A game saved under the old counts can hold more tokens than a full stack does now
    const gone = Math.max(0, GOODS_TOKENS_VALUES[type].length - left.length);
    const empty = left.length === 0;
    return (
        <div className={cx('jp-ladder', empty && 'empty', highlight > 0 && 'hl')} style={{ ['--kind' as any]: TYPE_COLORS[type] }}>
            <Coin type={type} size={30} />
            <span className="jp-ladder-name">{TYPE_LABELS[type]}{min && <small>sell 2+</small>}</span>
            <span className="jp-ladder-tokens">
                {Array.from({ length: gone }).map((_, i) => <i key={`s${i}`} className="jp-socket" />)}
                {left.map((v, i) => (
                    <TokenDisc key={gone + i} type={type} value={v} size={i === 0 ? 28 : 22}
                        className={cx(i === 0 && 'top', i < highlight && 'hl')} />
                ))}
            </span>
            {empty && <span className="jp-ladder-empty">sold out</span>}
        </div>
    );
};

// ---------------------------------------------------------------------------
// players
// ---------------------------------------------------------------------------

export const Avatar: React.FC<{ player?: JPPlayer; size?: number; className?: string }> = ({ player, size = 28, className }) => {
    const name = player ? player.name : '?';
    return (
        <span className={cx('jp-avatar', className)}
            style={{ width: size, height: size, fontSize: Math.round(size * 0.46), ['--acc' as any]: player ? player.accent : '#999' }}
            title={name}>
            {name.trim().charAt(0).toUpperCase() || '?'}
        </span>
    );
};

export const Dots: React.FC = () => <span className="jp-dots"><i /><i /><i /></span>;
