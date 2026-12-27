/**
 * SplendorDuelBits.tsx — shared visual primitives for Splendor Duel:
 * vector icons, gem coins, animated board cells, animated pyramid slots,
 * structured move lines, the on-table ticker, portals and victory confetti.
 */

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { People, PlayerInline } from '../../lobby/players';
import {
    Card,
    MoveRecord,
    SPIRAL_COORDINATES,
    TokenColor,
    WinInfo,
    gemName
} from '../SplendorDuelGameState';
import {
    SPLENDOR_DUEL_ICONS,
    getSplendorDuelCardDefinition
} from '../SplendorDuelAssets';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

// Precompute spiral fill order so board replenishes ripple outward from center.
const SPIRAL_INDEX: Record<string, number> = {};
SPIRAL_COORDINATES.forEach(([r, c], idx) => {
    SPIRAL_INDEX[`${r}-${c}`] = idx;
});

// ---------------------------------------------------------------------------
// Icons & Coins
// ---------------------------------------------------------------------------

export const SDIcon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = (p) => <Glyph icons={SPLENDOR_DUEL_ICONS} {...p} />;

export const GemCoin: React.FC<{
    color: TokenColor;
    size?: number;
    className?: string;
    title?: string;
}> = ({ color, size = 20, className, title }) => (
    <SDIcon
        id={`gem_${color}_coin`}
        size={size}
        className={cx('sd-coin', className)}
        title={title || gemName(color)}
    />
);

export const GemCoins: React.FC<{ colors: TokenColor[]; size?: number }> = ({ colors, size = 20 }) => (
    <span className="sd-coins">
        {colors.map((c, i) => <GemCoin key={`${c}-${i}`} color={c} size={size} />)}
    </span>
);

export const Dots: React.FC = () => (
    <span className="sd-dots" aria-hidden="true"><i /><i /><i /></span>
);

/** Stat pill whose number subtly bumps whenever its value changes. */
export const StatBadge: React.FC<{
    iconId: string;
    value: number | string;
    kind: 'prestige' | 'crown' | 'privilege' | 'reserved' | 'cards';
    iconColor?: string;
    title?: string;
}> = ({ iconId, value, kind, iconColor, title }) => (
    <span className={cx('sd-badge', `sd-badge-${kind}`)} title={title}>
        <SDIcon id={iconId} size={16} color={iconColor} />
        <b key={String(value)} className="sd-bump">{value}</b>
    </span>
);

// ---------------------------------------------------------------------------
// Portal & Confetti (DESIGN_GUIDE §6.1: portal overlays to document.body > 9999)
// ---------------------------------------------------------------------------

export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    if (typeof document === 'undefined') return <>{children}</>;
    return ReactDOM.createPortal(children, document.body);
};

const CONFETTI_COLORS = ['#3d9dc4', '#ef6a6a', '#34c491', '#9d7bd4', '#e3b52e', '#ffab6e'];

export const Confetti: React.FC = () => (
    <Portal>
        <div className="sd-confetti" aria-hidden="true">
            {Array.from({ length: 30 }, (_, i) => (
                <i
                    key={i}
                    style={{
                        left: `${(i * 37) % 98 + 1}%`,
                        background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                        animationDelay: `${(i % 7) * 90}ms`,
                        animationDuration: `${1400 + (i % 5) * 240}ms`,
                        ['--dx' as any]: `${((i % 2 === 0 ? 1 : -1) * (18 + (i * 11) % 44))}px`
                    }}
                />
            ))}
        </div>
    </Portal>
);

// ---------------------------------------------------------------------------
// Animated 5x5 Board Cell
// ---------------------------------------------------------------------------

const LEAVE_MS = 380;

export const BoardCell: React.FC<{
    row: number;
    col: number;
    token: TokenColor | null;
    selected: boolean;
    goldSelected: boolean;
    matchingHighlight: boolean;
    dimmed: boolean;
    interactive: boolean;
    towards: 'up' | 'down';
    onClick: () => void;
}> = ({
    row, col, token, selected, goldSelected, matchingHighlight, dimmed, interactive, towards, onClick
}) => {
    const prev = React.useRef<TokenColor | null>(token);
    const [ghost, setGhost] = React.useState<{ color: TokenColor; towards: 'up' | 'down' } | null>(null);
    const [dropped, setDropped] = React.useState(false);

    React.useLayoutEffect(() => {
        const old = prev.current;
        if (old === token) return undefined;
        prev.current = token;
        if (old && !token) {
            setGhost({ color: old, towards });
            const t = setTimeout(() => setGhost(null), LEAVE_MS);
            return () => clearTimeout(t);
        }
        if (!old && token) {
            setDropped(true);
            const t = setTimeout(() => setDropped(false), 650);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [token]);

    const spiralDelay = `${(SPIRAL_INDEX[`${row}-${col}`] || 0) * 24}ms`;
    const disabled = !interactive || dimmed || (!token && !selected && !goldSelected);

    return (
        <button
            type="button"
            className={cx(
                'sd-board-cell',
                selected && 'is-selected',
                goldSelected && 'is-gold-selected',
                matchingHighlight && 'is-matching',
                dimmed && 'is-dimmed',
                !token && 'is-empty'
            )}
            disabled={disabled}
            aria-label={token ? `${gemName(token)} token at row ${row + 1}, column ${col + 1}` : `Empty space at row ${row + 1}, column ${col + 1}`}
            aria-pressed={selected || goldSelected}
            onClick={onClick}
        >
            {token && (
                <span
                    key={`${token}-${dropped ? 'd' : 's'}`}
                    className={cx('sd-board-token', dropped && 'is-dropped')}
                    style={dropped ? { animationDelay: spiralDelay } : undefined}
                >
                    <SDIcon id={`gem_${token}_coin`} className="sd-board-token-svg" />
                </span>
            )}
            {ghost && (
                <span
                    className={cx('sd-token-ghost', ghost.towards)}
                    aria-hidden="true"
                >
                    <SDIcon id={`gem_${ghost.color}_coin`} className="sd-board-token-svg" />
                </span>
            )}
        </button>
    );
};

// ---------------------------------------------------------------------------
// Animated Pyramid Card Slot (flies old card toward buyer, flips new card in)
// ---------------------------------------------------------------------------

const CARD_LEAVE_MS = 420;

export const PyramidSlot: React.FC<{
    card: Card | null;
    towards: 'up' | 'down';
    renderCard: (card: Card) => React.ReactNode;
}> = ({ card, towards, renderCard }) => {
    const prev = React.useRef<Card | null>(card);
    const [ghost, setGhost] = React.useState<{ card: Card; towards: 'up' | 'down' } | null>(null);
    const [flipped, setFlipped] = React.useState(false);

    React.useLayoutEffect(() => {
        const old = prev.current;
        const oldId = old ? old.id : null;
        const newId = card ? card.id : null;
        if (oldId === newId) return undefined;
        prev.current = card;
        const timers: any[] = [];
        if (old) {
            setGhost({ card: old, towards });
            timers.push(setTimeout(() => setGhost(null), CARD_LEAVE_MS));
        }
        if (card) {
            setFlipped(true);
            timers.push(setTimeout(() => setFlipped(false), 520));
        }
        return () => timers.forEach(clearTimeout);
    }, [card ? card.id : null]);

    return (
        <div className="sd-pyramid-slot">
            {card ? (
                <div key={card.id} className={cx('sd-slot-live', flipped && 'is-flip-in')}>
                    {renderCard(card)}
                </div>
            ) : (
                <div className="sd-card-empty-slot" />
            )}
            {ghost && (
                <div
                    key={`g-${ghost.card.id}`}
                    className={cx('sd-slot-ghost', ghost.towards)}
                    aria-hidden="true"
                >
                    <div className={`sd-jewel-card level-${ghost.card.level} color-${ghost.card.color || 'gray'}`}>
                        <PlayingCard
                            card={getSplendorDuelCardDefinition(ghost.card, {})}
                            width="115px"
                            height="155px"
                            customIcons={SPLENDOR_DUEL_ICONS}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------
// Mini Card Pill & Structured Move Line / Ticker (DESIGN_GUIDE §6.3)
// ---------------------------------------------------------------------------

const CardSummaryChip: React.FC<{ card: Card; assignedColor?: TokenColor }> = ({ card, assignedColor }) => {
    const gemColor = assignedColor || (card.bonus_color && card.bonus_color !== 'wild' ? card.bonus_color : null);
    return (
        <span className={cx('sd-move-chip', gemColor ? `c-${gemColor}` : 'c-neutral')}>
            {gemColor ? (
                <GemCoin color={gemColor} size={16} />
            ) : card.color === 'wild' ? (
                <SDIcon id="gem_wild_bonus" size={16} />
            ) : (
                <SDIcon id="star" size={15} />
            )}
            <span>L{card.level}</span>
            {card.points > 0 && (
                <span className="sd-move-chip-stat">
                    <SDIcon id="star" size={13} />{card.points}
                </span>
            )}
            {card.crowns > 0 && (
                <span className="sd-move-chip-stat">
                    <SDIcon id="crown" size={13} />{card.crowns}
                </span>
            )}
        </span>
    );
};

export const WinReasonLine: React.FC<{ info: WinInfo }> = ({ info }) => {
    if (info.condition === 'prestige') {
        return (
            <span className="sd-win-reason">
                <SDIcon id="star" size={16} />
                <span>{info.value} Prestige points</span>
            </span>
        );
    }
    if (info.condition === 'crowns') {
        return (
            <span className="sd-win-reason">
                <SDIcon id="crown" size={16} />
                <span>{info.value} Crowns</span>
            </span>
        );
    }
    return (
        <span className="sd-win-reason">
            {info.color && <GemCoin color={info.color} size={16} />}
            <span>{info.value} Prestige in {info.color ? gemName(info.color) : 'one colour'}</span>
        </span>
    );
};

/** One structured move rendered with player avatar/name and vector icons. */
export const MoveLine: React.FC<{
    move: MoveRecord;
    people: People;
    myId: string;
    showFullCard?: boolean;
}> = ({ move, people, myId, showFullCard }) => {
    const isMe = move.playerId === myId;
    const who = <PlayerInline p={people[move.playerId]} me={isMe} size={22} />;
    const extras: React.ReactNode[] = [];

    if (move.opponentPrivilege) {
        extras.push(
            <span key="opp-priv" className="sd-move-tag warn">
                <SDIcon id="scroll" size={14} />
                <span>+1 to {isMe ? 'opponent' : 'you'}</span>
            </span>
        );
    }
    if (move.gainedPrivilege) {
        extras.push(
            <span key="gain-priv" className="sd-move-tag info">
                <SDIcon id="scroll" size={14} />
                <span>+1 scroll</span>
            </span>
        );
    }
    if (move.extraTurn) {
        extras.push(
            <span key="extra" className="sd-move-tag good">
                <SDIcon id="bolt" size={13} color="#176944" />
                <span>Extra turn</span>
            </span>
        );
    }
    if (move.triggeredRoyalCount && move.triggeredRoyalCount > 0) {
        extras.push(
            <span key="royal-trig" className="sd-move-tag gold">
                <SDIcon id="crown" size={14} />
                <span>Royal milestone</span>
            </span>
        );
    }
    if (move.won) {
        extras.push(
            <span key="won" className="sd-move-tag good">
                <SDIcon id="star" size={14} />
                <span>Victory</span>
            </span>
        );
    }

    let body: React.ReactNode;
    switch (move.type) {
        case 'start':
            body = <>{who} <span>{isMe ? 'go first' : 'goes first'}</span></>;
            break;
        case 'take_tokens':
            body = (
                <>
                    {who} <span>took</span>
                    <GemCoins colors={move.tokens || []} size={19} />
                </>
            );
            break;
        case 'privilege':
            body = (
                <>
                    {who} <span>spent</span>
                    <SDIcon id="scroll" size={17} title="Privilege scroll" />
                    <span>for</span>
                    <GemCoins colors={move.tokens || []} size={19} />
                </>
            );
            break;
        case 'replenish':
            body = (
                <>
                    {who} <span>replenished {move.filledCount || 0} token{move.filledCount === 1 ? '' : 's'}</span>
                </>
            );
            break;
        case 'reserve':
            body = (
                <>
                    {who} <span>took</span> <GemCoin color="gold" size={19} />
                    <span>and reserved</span>
                    {move.reservedCard ? (
                        showFullCard ? (
                            <div className={`sd-jewel-card level-${move.reservedCard.level} color-${move.reservedCard.color || 'gray'} sd-log-card`}>
                                <PlayingCard
                                    card={getSplendorDuelCardDefinition(move.reservedCard, {})}
                                    width="80px"
                                    customIcons={SPLENDOR_DUEL_ICONS}
                                />
                            </div>
                        ) : (
                            <CardSummaryChip card={move.reservedCard} />
                        )
                    ) : (
                        <span className="sd-move-chip c-neutral">
                            <SDIcon id="lock" size={14} />
                            <span>Level {move.reservedLevel || 1} blind</span>
                        </span>
                    )}
                </>
            );
            break;
        case 'purchase':
            body = (
                <>
                    {who} <span>bought</span>
                    {move.card && (
                        showFullCard ? (
                            <div className={`sd-jewel-card level-${move.card.level} color-${move.card.color || 'gray'} sd-log-card`}>
                                <PlayingCard
                                    card={getSplendorDuelCardDefinition(move.card, {})}
                                    width="80px"
                                    customIcons={SPLENDOR_DUEL_ICONS}
                                />
                            </div>
                        ) : (
                            <CardSummaryChip card={move.card} assignedColor={move.assignedColor} />
                        )
                    )}
                    {move.assignedColor && (
                        <span className="sd-move-inline">
                            <span>as</span>
                            <GemCoin color={move.assignedColor} size={17} />
                        </span>
                    )}
                </>
            );
            break;
        case 'take_matching':
            body = (
                <>
                    {who} <span>took matching</span>
                    <GemCoins colors={move.tokens || []} size={19} />
                </>
            );
            break;
        case 'steal':
            body = (
                <>
                    {who} <span>stole</span>
                    {move.stealColor && <GemCoin color={move.stealColor} size={19} />}
                </>
            );
            break;
        case 'royal':
            body = (
                <>
                    {who} <span>claimed a Royal</span>
                    {move.royal && (
                        <span className="sd-move-chip c-gold">
                            <SDIcon id="crown" size={14} />
                            <span>+{move.royal.points}</span>
                        </span>
                    )}
                </>
            );
            break;
        case 'discard':
            body = (
                <>
                    {who} <span>discarded</span>
                    <GemCoins colors={move.discarded || []} size={19} />
                </>
            );
            break;
        default:
            body = <>{who} <span>{move.desc}</span></>;
            break;
    }

    return (
        <span className="sd-move-line">
            {body}
            {extras}
        </span>
    );
};

export const Ticker: React.FC<{
    lastMove: MoveRecord | null;
    currentPlayerId: string;
    people: People;
    myId: string;
}> = ({ lastMove, currentPlayerId, people, myId }) => {
    const actor = lastMove ? people[lastMove.playerId] : people[currentPlayerId];
    return (
        <div
            className="sd-ticker"
            key={lastMove ? lastMove.moveId : 'start'}
            aria-live="polite"
            style={{ ['--acc' as any]: actor ? actor.accent : '#6c5ce7' }}
        >
            {lastMove ? (
                <MoveLine move={lastMove} people={people} myId={myId} />
            ) : (
                <span className="sd-move-line">
                    <PlayerInline p={people[currentPlayerId]} me={currentPlayerId === myId} size={22} />
                    <span>{currentPlayerId === myId ? 'go first' : 'goes first'}</span>
                </span>
            )}
        </div>
    );
};
