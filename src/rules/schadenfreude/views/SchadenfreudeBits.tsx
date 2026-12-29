/**
 * SchadenfreudeBits.tsx — shared visual primitives for "Seconds, Please!":
 * vector icons, treat chips, treat cards, plate tiles, lead tags, tummy meter,
 * structured move ticker, waiting dots, portal and victory confetti.
 */

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { ExpressiveIcon } from '../../../client/lib/card-renderer/IconEngine';
import { People, PlayerInline } from '../../lobby/players';
import {
    BUST_LIMIT,
    Card,
    CardSuit,
    LastMove,
    Suit,
    formatValue,
    suitName
} from '../SchadenfreudeGameState';
import {
    SUIT_ICON_ID,
    SUIT_TREAT_NAME,
    TREAT_ICONS,
    chipPalette,
    getTreatCardDefinition,
    treatStyle
} from '../SchadenfreudeAssets';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

export interface PublicPlayer {
    plate: Card[];
    plateTotal: number;
    handCount: number;
    tricksWon: number;
    score: number;
    scoreBefore: number;
    roundPoints: number;
    history: number[];
}

// ---------------------------------------------------------------------------
// Icons & Treat Chips
// ---------------------------------------------------------------------------

export const SFIcon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = (p) => <Glyph icons={TREAT_ICONS} {...p} />;

export const TreatChip: React.FC<{
    suit: CardSuit;
    size?: number;
    className?: string;
    title?: string;
}> = ({ suit, size = 18, className, title }) => (
    <span
        className={cx('sf-chip', className)}
        style={{ width: size, height: size }}
        title={title || SUIT_TREAT_NAME[suit]}
        aria-hidden={title ? undefined : true}
    >
        <ExpressiveIcon icon={TREAT_ICONS[SUIT_ICON_ID[suit]]} palette={chipPalette(suit)} />
    </span>
);

export const Dots: React.FC = () => (
    <span className="sf-dots" aria-hidden="true"><i /><i /><i /></span>
);

// ---------------------------------------------------------------------------
// Portal & Confetti (DESIGN_GUIDE §6.1)
// ---------------------------------------------------------------------------

export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    if (typeof document === 'undefined') return <>{children}</>;
    return ReactDOM.createPortal(children, document.body);
};

const CONFETTI_COLORS = ['#f2a0b6', '#86d2b3', '#9ab3e8', '#f0d26a', '#b0527a', '#b58ad8'];

export const Confetti: React.FC = () => (
    <Portal>
        <div className="sf-confetti" aria-hidden="true">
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
// Cards, Plate Tiles & Lead Tag
// ---------------------------------------------------------------------------

export const TreatCard: React.FC<{
    card: Card;
    width?: number;
    selected?: boolean;
    selectable?: boolean;
    flipped?: boolean;
    back?: boolean;
    className?: string;
    onClick?: () => void;
}> = ({ card, width = 58, selected, selectable, flipped, back, className, onClick }) => (
    <div className={cx('sf-card', `sf-suit-${card.suit}`, selected && 'is-selected', className)}>
        <PlayingCard
            card={getTreatCardDefinition(card, back)}
            customIcons={TREAT_ICONS}
            width={width}
            selectable={selectable}
            selected={selected}
            selectedStyle="outline"
            isFlipped={flipped}
            onClick={onClick}
        />
    </div>
);

/** Compact plate tile: suit pastel + glyph + value. */
export const PlateTile: React.FC<{
    card: Card;
    pop?: boolean;
    isNew?: boolean;
    className?: string;
}> = ({ card, pop, isNew, className }) => {
    const s = treatStyle(card.suit);
    return (
        <span
            className={cx('sf-plate-tile', `sf-suit-${card.suit}`, pop && 'is-pop', isNew && 'is-new', className)}
            style={{ background: s.fill, color: s.ink }}
            title={`${suitName(card.suit)} ${formatValue(card.value)}`}
        >
            <TreatChip suit={card.suit} size={14} />
            <span className="sf-pt-num">{formatValue(card.value)}</span>
        </span>
    );
};

export const LeadTag: React.FC<{ suit: Suit | null }> = ({ suit }) => {
    if (!suit) return <span className="sf-lead-tag is-open">Lead: open</span>;
    const s = treatStyle(suit);
    return (
        <span className="sf-lead-tag" style={{ background: s.fill, color: s.ink }}>
            <TreatChip suit={suit} size={16} />
            <span>Lead: {SUIT_TREAT_NAME[suit]}</span>
        </span>
    );
};

// ---------------------------------------------------------------------------
// Tummy Meter (0..48 track with danger zone past 40)
// ---------------------------------------------------------------------------

export const TummyMeter: React.FC<{ p: PublicPlayer; showProjected: boolean }> = ({ p, showProjected }) => {
    const max = BUST_LIMIT + 8;
    const pct = (v: number) => `${Math.max(0, Math.min(v, max)) / max * 100}%`;
    const projected = Math.max(0, p.score + p.plateTotal);
    const over = projected > BUST_LIMIT;
    return (
        <div className="sf-meter" title={`Tummy ${p.score}${showProjected ? ` → ${projected}` : ''} / ${BUST_LIMIT}`}>
            <div className="sf-m-track">
                <div className="sf-m-danger" style={{ left: pct(BUST_LIMIT) }} />
                {showProjected && projected !== p.score && (
                    <div
                        className={cx('sf-m-proj', projected < p.score && 'is-down', over && 'is-over')}
                        style={{
                            left: pct(Math.min(projected, p.score)),
                            width: `calc(${pct(Math.max(projected, p.score))} - ${pct(Math.min(projected, p.score))})`
                        }}
                    />
                )}
                <div className={cx('sf-m-fill', p.score > BUST_LIMIT && 'is-over')} style={{ width: pct(p.score) }} />
                <div className="sf-m-limit" style={{ left: pct(BUST_LIMIT) }} />
            </div>
            <div className="sf-m-label">
                <strong key={p.score} className="sf-bump">{p.score}</strong>
                {showProjected && projected !== p.score && (
                    <span className={cx('sf-m-proj-num', over && 'is-over')}> &rarr; {projected}</span>
                )}
                <span className="sf-m-max">/{BUST_LIMIT}</span>
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// Structured On-Table Move Ticker (replaces gameshell toasts — DESIGN_GUIDE §6.3-6.4)
// ---------------------------------------------------------------------------

export const Ticker: React.FC<{
    lastMove: LastMove | null;
    currentPlayerId: string;
    people: People;
    myId: string;
}> = ({ lastMove, currentPlayerId, people, myId }) => {
    const actorId = lastMove && lastMove.playerId ? lastMove.playerId : currentPlayerId;
    const actor = people[actorId];

    let body: React.ReactNode;
    if (!lastMove) {
        body = (
            <span className="sf-move-line">
                <PlayerInline p={people[currentPlayerId]} me={currentPlayerId === myId} size={22} />
                <span>{currentPlayerId === myId ? 'lead the first trick' : 'leads the first trick'}</span>
            </span>
        );
    } else if (lastMove.kind === 'start') {
        const isMe = lastMove.playerId === myId;
        body = (
            <span className="sf-move-line">
                <span className="sf-move-pill">{lastMove.round ? `Round ${lastMove.round}` : 'New round'}</span>
                {lastMove.playerId && (
                    <>
                        <PlayerInline p={people[lastMove.playerId]} me={isMe} size={22} />
                        <span>{isMe ? 'lead' : 'leads'}</span>
                    </>
                )}
            </span>
        );
    } else if (lastMove.kind === 'play' && lastMove.card && lastMove.playerId) {
        const isMe = lastMove.playerId === myId;
        body = (
            <span className="sf-move-line">
                <PlayerInline p={people[lastMove.playerId]} me={isMe} size={22} />
                <span>served</span>
                <PlateTile card={lastMove.card} />
            </span>
        );
    } else if (lastMove.kind === 'trick' && lastMove.playerId) {
        const isMe = lastMove.playerId === myId;
        const pairs = lastMove.cancelled ? Math.floor(lastMove.cancelled / 2) : 0;
        body = (
            <span className="sf-move-line">
                <PlayerInline p={people[lastMove.playerId]} me={isMe} size={22} />
                <span>took the trick</span>
                {lastMove.takenCards && lastMove.takenCards.length > 0 && (
                    <span className="sf-move-tiles">
                        {lastMove.takenCards.map(c => <PlateTile key={c.id} card={c} />)}
                    </span>
                )}
                {pairs > 0 && (
                    <span className="sf-move-tag is-pop">
                        <SFIcon id="twins" size={14} color="#b4232c" bg="#fde6e6" />
                        <span>{pairs} twin pair{pairs === 1 ? '' : 's'} cancelled</span>
                    </span>
                )}
            </span>
        );
    } else if (lastMove.kind === 'round') {
        body = (
            <span className="sf-move-line">
                <span className="sf-move-pill">Round {lastMove.round || ''} scored</span>
                <span>Everyone stayed at or under {BUST_LIMIT}.</span>
            </span>
        );
    } else if (lastMove.kind === 'gameover') {
        const winner = lastMove.winnerId !== undefined ? lastMove.winnerId : lastMove.playerId;
        body = (
            <span className="sf-move-line">
                <SFIcon id="trophy" size={18} bg="#ffffff" />
                {winner ? (
                    <>
                        <PlayerInline p={people[winner]} me={winner === myId} size={22} />
                        <span>{winner === myId ? 'win the picnic!' : 'wins the picnic!'}</span>
                    </>
                ) : (
                    <span>Picnic over &mdash; nobody wins this time.</span>
                )}
            </span>
        );
    } else {
        body = (
            <span className="sf-move-line">
                {lastMove.playerId && <PlayerInline p={people[lastMove.playerId]} me={lastMove.playerId === myId} size={22} />}
                <span>{lastMove.desc}</span>
            </span>
        );
    }

    return (
        <div
            className="sf-ticker"
            key={lastMove ? lastMove.moveId : 'start'}
            aria-live="polite"
            style={{ ['--acc' as any]: actor ? actor.accent : '#b0527a' }}
        >
            {body}
        </div>
    );
};
