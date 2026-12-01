/**
 * HanabiBits.tsx — small visual pieces: icons, suit chips, cards and the notes
 * under them, tokens, the firework lanes, the move line and the discard grid.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { People, PlayerInline, PeopleText } from '../../lobby/players';
import {
    Color, Knowledge, Card, LastAction, LogEntry, VALUES, Variant, copiesOf, colorName, handSizeFor, MAX_CLUES, MAX_FUSES
} from '../HanabiGameState';
import { HB_ICONS, SUITS } from '../HanabiAssets';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** CSS variables for a suit: --fill, --deep and --ink. */
export const tone = (c: Color | null): React.CSSProperties =>
    (c ? { '--fill': SUITS[c].fill, '--deep': SUITS[c].deep, '--ink': SUITS[c].ink } : {}) as React.CSSProperties;

export const Icon: React.FC<{ id: string; size?: number; color?: string; bg?: string; className?: string; title?: string }> = (p) => (
    <Glyph icons={HB_ICONS} {...p} />
);

export const Suit: React.FC<{ color: Color; size?: number; className?: string }> = ({ color, size, className }) => (
    <Glyph icons={HB_ICONS} id={`suit_${color}`} size={size} className={cx('hb-suit', className)} title={colorName(color)} />
);

/** A suit and/or a number, for sentences. */
export const Chip: React.FC<{ color?: Color | null; value?: number | null; size?: number }> = ({ color = null, value = null, size = 16 }) => (
    <span className={cx('hb-chip', !color && 'plain')} style={tone(color)}>
        {color && <Suit color={color} size={size} />}
        {value !== null && <b>{value}</b>}
    </span>
);

export const Dots: React.FC = () => <span className="hb-dots" aria-hidden="true"><i /><i /><i /></span>;

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export interface HCardProps {
    /** Null colour/value = the holder's own hidden card. */
    color: Color | null;
    value: number | null;
    know?: Knowledge;
    /** All suits in play; shows what the holder knows under the card. */
    colors?: Color[];
    selected?: boolean;
    /** Pointed at by the latest clue; the ring takes this colour. */
    ring?: string | null;
    preview?: boolean;
    dim?: boolean;
    deal?: boolean;
    index?: number;
    className?: string;
    label?: string;
    onClick?: () => void;
}

export const HCard: React.FC<HCardProps> = (p) => {
    const hidden = p.color === null;
    const know = p.know;
    const color = p.color || (know && know.colors.length === 1 ? know.colors[0] : null);
    const value = p.value !== null ? p.value : (know && know.values.length === 1 ? know.values[0] : null);
    const Tag: any = p.onClick ? 'button' : 'span';
    return (
        <span className={cx('hb-cardwrap', p.deal && 'is-dealt', p.className)} style={{ '--i': p.index || 0 } as React.CSSProperties}>
            <Tag type={p.onClick ? 'button' : undefined} onClick={p.onClick} aria-label={p.label}
                aria-pressed={p.onClick ? !!p.selected : undefined}
                className={cx('hb-card', hidden && 'is-hidden', color && 'has-suit', p.selected && 'is-selected',
                    p.ring && 'is-ringed', p.preview && 'is-preview', p.dim && 'is-dim', p.onClick && 'is-tap')}
                style={{ ...tone(color), ...(p.ring ? { '--ring': p.ring } : {}) } as React.CSSProperties}>
                {value !== null ? <span className="hb-num" key={`v${value}`}>{value}</span> : null}
                {color ? <span className="hb-face" key={color}><Suit color={color} /></span>
                    : <span className="hb-face is-unknown"><Icon id="spark" color="#b9b2d6" /></span>}
                {know && know.clued && <span className="hb-pin" title="Has been clued" />}
            </Tag>
            {know && p.colors && <Notes know={know} colors={p.colors} own={hidden} />}
        </span>
    );
};

/**
 * What a card's holder can still conclude. Ruled-out options fade in place, so
 * each suit and number keeps its position. Nothing is drawn until a clue has
 * ruled something out.
 */
export const Notes: React.FC<{ know: Knowledge; colors: Color[]; own?: boolean }> = ({ know, colors, own }) => {
    const c = know.colors.length, v = know.values.length;
    const showC = c < colors.length && !(own && c === 1);
    const showV = v < VALUES.length && !(own && v === 1);
    return (
        <span className={cx('hb-notes', own && 'own')}>
            {showC && (c === 1
                ? <span className="hb-note-known"><Suit color={know.colors[0]} size={13} /></span>
                : (
                    <span className="hb-note-suits">
                        {colors.map(k => (
                            <span key={k} className={know.colors.indexOf(k) === -1 ? 'out' : ''}><Suit color={k} /></span>
                        ))}
                    </span>
                ))}
            {showV && (v === 1
                ? <span className="hb-note-known"><b>{know.values[0]}</b></span>
                : (
                    <span className="hb-note-vals">
                        {VALUES.map(k => <span key={k} className={know.values.indexOf(k) === -1 ? 'out' : ''}>{k}</span>)}
                    </span>
                ))}
        </span>
    );
};

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export const Tokens: React.FC<{ kind: 'clue' | 'fuse'; n: number }> = ({ kind, n }) => {
    const max = kind === 'clue' ? MAX_CLUES : MAX_FUSES;
    const label = kind === 'clue' ? `${n} of ${max} clue tokens` : `${n} of ${max} fuses left`;
    return (
        <span className={cx('hb-tokens', kind, n === 0 && 'none')} title={label} role="img" aria-label={label}>
            {Array.from({ length: max }, (_, i) => (
                <span key={`${i}-${i < n}`} className={cx('hb-token', i >= n && 'spent')}><Icon id={kind} size={13} color="#ffffff" bg="var(--tok)" /></span>
            ))}
        </span>
    );
};

// ---------------------------------------------------------------------------
// Fireworks
// ---------------------------------------------------------------------------

/** Petals flying out from the middle of whatever it's placed in. */
export const Burst: React.FC<{ color: Color; big?: boolean; delay?: number }> = ({ color, big, delay = 0 }) => {
    const n = big ? 16 : 10;
    const tones = color === 'rainbow' ? ['red', 'yellow', 'green', 'blue'].map(k => SUITS[k as Color].deep) : [SUITS[color].deep, SUITS[color].fill];
    return (
        <span className={cx('hb-burst', big && 'big')} aria-hidden="true">
            {Array.from({ length: n }, (_, i) => (
                <i key={i} style={{ '--a': `${(360 / n) * i}deg`, '--c': tones[i % tones.length], '--d': `${delay + (i % 3) * 30}ms` } as React.CSSProperties} />
            ))}
        </span>
    );
};

export const Fireworks: React.FC<{
    colors: Color[];
    fireworks: { [c: string]: number };
    /** The latest move, while it is still fresh on this screen. */
    live?: LastAction | null;
    finale?: boolean;
}> = ({ colors, fireworks, live, finale }) => {
    const played = live && live.type === 'play' && live.success && live.card ? live.card : null;
    const dud = live && live.type === 'play' && !live.success && live.card ? live.card : null;
    return (
        <div className={cx('hb-stage', dud && 'shake')}>
            {colors.map((c, i) => {
                const top = fireworks[c] || 0;
                const now = !!played && played.color === c && played.value === top;
                return (
                    <div key={c} className={cx('hb-lane', top === 5 && 'done', now && 'launch')} style={tone(c)}
                        title={top ? `${colorName(c)}: ${top} of 5` : `${colorName(c)}: not started`}>
                        <div className="hb-lane-card">
                            {top > 1 && <span className="hb-under" />}
                            {top > 0
                                ? <HCard key={top} color={c} value={top} />
                                : <span className="hb-slot"><Suit color={c} /></span>}
                            {now && <Burst color={c} big={top === 5} delay={320} />}
                            {finale && top > 0 && <Burst color={c} big={top === 5} delay={500 + i * 350} />}
                        </div>
                        <span className="hb-steps">{VALUES.map(v => <i key={v} className={v <= top ? 'on' : ''} />)}</span>
                    </div>
                );
            })}
            {dud && <span className="hb-dud" aria-hidden="true"><HCard color={dud.color} value={dud.value} /></span>}
        </div>
    );
};

// ---------------------------------------------------------------------------
// Moves in words
// ---------------------------------------------------------------------------

/** One move as a sentence of players, chips and icons. */
export const ActionLine: React.FC<{ a: LastAction; people: People; me: string; players: number }> = ({ a, people, me, players }) => {
    const who = <PlayerInline p={people[a.playerId]} me={a.playerId === me} size={22} />;
    if (a.type === 'clue' && a.clue && a.targetId) {
        const slots = a.slots || [];
        const n = a.touched ? a.touched.length : slots.length;
        return (
            <>
                {who} <span>told</span>
                <PlayerInline p={people[a.targetId]} size={22}>{a.targetId === me ? 'you' : undefined}</PlayerInline>
                <Chip color={a.clue.kind === 'color' ? a.clue.color : null} value={a.clue.kind === 'value' ? a.clue.value : null} />
                {slots.length > 0 && (
                    <span className="hb-slots" title={`Slot ${slots.join(', ')}`} role="img" aria-label={`${n} cards, slot ${slots.join(', ')}`}>
                        {Array.from({ length: handSizeFor(players) }, (_, i) => <i key={i} className={slots.indexOf(i + 1) !== -1 ? 'on' : ''} />)}
                    </span>
                )}
            </>
        );
    }
    if (!a.card) return who;
    const chip = <Chip color={a.card.color} value={a.card.value} />;
    if (a.type === 'play' && a.success) {
        return (
            <>
                {who} <span>played</span> {chip}
                {a.complete && <span className="hb-good">Firework complete</span>}
                {a.bonus && <span className="hb-gain clue">+1<Icon id="clue" size={14} /></span>}
            </>
        );
    }
    if (a.type === 'play') {
        return (
            <>
                {who} <span>misfired</span> {chip}
                <span className="hb-gain fuse">&minus;1<Icon id="fuse" size={14} /></span>
            </>
        );
    }
    return <>{who} <span>discarded</span> {chip} <span className="hb-gain clue">+1<Icon id="clue" size={14} /></span></>;
};

export const EntryLine: React.FC<{ e: LogEntry; people: People; me: string; players: number }> = ({ e, people, me, players }) =>
    e.action
        ? <ActionLine a={e.action} people={people} me={me} players={players} />
        : <span><PeopleText text={e.text} people={people} /></span>;

/** The latest move, on the table. */
export const Ticker: React.FC<{ a: LastAction | null; first: string; people: People; me: string; players: number }> =
    ({ a, first, people, me, players }) => {
        const bad = !!a && a.type === 'play' && !a.success;
        return (
            <div className={cx('hb-ticker', bad && 'bad')} key={a ? a.id : 'start'} aria-live="polite">
                {a ? <ActionLine a={a} people={people} me={me} players={players} />
                    : <><PlayerInline p={people[first]} me={first === me} size={22} /> <span>{first === me ? 'go first' : 'goes first'}</span></>}
            </div>
        );
    };

// ---------------------------------------------------------------------------
// Discards
// ---------------------------------------------------------------------------

export type CellState = 'played' | 'lost' | 'critical' | '';

/** colour x value grid: copies left, flagging last copies and dead cards. */
export const DiscardGrid: React.FC<{
    variant: Variant;
    colors: Color[];
    discard: Card[];
    fireworks: { [c: string]: number };
}> = ({ variant, colors, discard, fireworks }) => (
    <div className="hb-grid">
        {colors.map(c => {
            const gone = (v: number) => discard.filter(d => d.color === c && d.value === v).length;
            // Once every copy of a needed value is gone, nothing above it can be played.
            const lostFrom = VALUES.find(v => v > fireworks[c] && gone(v) >= copiesOf(variant, c, v)) || 6;
            return (
                <div key={c} className="hb-grid-row" style={tone(c)}>
                    <span className="hb-grid-suit"><Suit color={c} size={22} /></span>
                    {VALUES.map(v => {
                        const total = copiesOf(variant, c, v);
                        const left = total - gone(v);
                        const state: CellState = fireworks[c] >= v ? 'played' : v >= lostFrom ? 'lost' : left === 1 ? 'critical' : '';
                        const title = state === 'played' ? 'On the firework' : state === 'lost' ? 'Can no longer be played' : `${left} of ${total} left`;
                        return (
                            <span key={v} className={cx('hb-grid-cell', state)} title={title} aria-label={`${colorName(c)} ${v}: ${title}`}>
                                <b>{v}</b>
                                {state === 'played'
                                    ? <Icon id="check" size={12} color={SUITS[c].ink} />
                                    : state === 'lost'
                                        ? <Icon id="cross" size={10} color="#a79fb8" />
                                        : <span className="hb-pips">{Array.from({ length: total }, (_, i) => <i key={i} className={i < left ? 'on' : ''} />)}</span>}
                            </span>
                        );
                    })}
                </div>
            );
        })}
    </div>
);
