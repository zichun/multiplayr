/**
 * CoupBits.tsx — Reusable visual components for Coup & Coup: Reformation:
 * Icon, AllegianceBadge, CharacterCard, CoinBadge, EventLine, MoveTicker,
 * PendingStage, and PostGameStatsPanel.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    CoupAction,
    CoupAllegiance,
    CoupCard,
    CoupCardSlot,
    CoupCardState,
    CoupGameState,
    CoupMoveEvent,
    CoupViewState
} from '../CoupTypes';
import {
    actionIconId,
    actionLabel,
    ALLEGIANCES,
    CP_ICONS,
    CP_PALETTE,
    roleFor
} from '../CoupAssets';

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ');

export const Icon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = (props) => <Glyph icons={CP_ICONS} {...props} />;

export function formatDuration(startedAt: number, endedAt: number | null): string {
    if (!startedAt || !endedAt || endedAt < startedAt) return '—';
    const sec = Math.max(1, Math.round((endedAt - startedAt) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export function cardLossLabel(state: CoupCardState): string {
    switch (state) {
        case CoupCardState.Challenged: return 'Challenged';
        case CoupCardState.Assassinated: return 'Assassinated';
        case CoupCardState.Couped: return 'Couped';
        default: return '';
    }
}

export function requiredRoleNames(cards: CoupCard[], isEmbezzle = false): string {
    if (isEmbezzle) return 'No Duke';
    const names = cards.map(c => roleFor(c)?.name).filter(Boolean) as string[];
    if (names.length === 0) return 'a character';
    if (names.length === 1) return names[0];
    return `${names[0]} or ${names[1]}`;
}

// ---------------------------------------------------------------------------
// AllegianceBadge (shape + colour for Reformist / Loyalist)
// ---------------------------------------------------------------------------

export const AllegianceBadge: React.FC<{ allegiance: CoupAllegiance | null; compact?: boolean }> = ({
    allegiance,
    compact
}) => {
    if (!allegiance) return null;
    const meta = ALLEGIANCES[allegiance];
    if (!meta) return null;
    return (
        <span
            className={cx('cp-allegiance', allegiance, compact && 'compact')}
            style={{ background: meta.fill, color: meta.ink, borderColor: meta.border }}
            title={`Allegiance: ${meta.name}`}
        >
            <Icon id={meta.icon} size={compact ? 12 : 14} color={meta.ink} bg={meta.fill} />
            <span>{meta.name}</span>
        </span>
    );
};

// ---------------------------------------------------------------------------
// CoinBadge
// ---------------------------------------------------------------------------

export const CoinBadge: React.FC<{ coins: number; size?: 'sm' | 'md'; warning?: boolean }> = ({
    coins,
    size = 'md',
    warning
}) => (
    <span
        className={cx('cp-coins', size, warning && 'is-warn')}
        title={`${coins} ${coins === 1 ? 'coin' : 'coins'}${warning ? ' (must Coup at 10+)' : ''}`}
    >
        <Icon
            id="coin"
            size={size === 'sm' ? 14 : 17}
            color={warning ? CP_PALETTE.dangerInk : CP_PALETTE.goldInk}
            bg={warning ? CP_PALETTE.dangerFill : CP_PALETTE.goldFill}
        />
        <b key={coins}>{coins}</b>
    </span>
);

// ---------------------------------------------------------------------------
// CharacterCard (flat minimalist pastel card powered by primitive icons)
// ---------------------------------------------------------------------------

export interface CharacterCardProps {
    slot: CoupCardSlot;
    size?: 'mini' | 'normal' | 'large';
    hidden?: boolean;
    selected?: boolean;
    selectable?: boolean;
    badge?: { text: string; tone: 'good' | 'danger' | 'neutral' } | null;
    freshKey?: boolean;
    onClick?: () => void;
}

export const CharacterCard: React.FC<CharacterCardProps> = ({
    slot,
    size = 'normal',
    hidden,
    selected,
    selectable,
    badge,
    freshKey,
    onClick
}) => {
    const isLost = slot.state !== CoupCardState.Active;
    const masked = (hidden && !isLost) || slot.card === CoupCard.Unknown;
    const role = roleFor(slot.card);

    if (masked || !role) {
        const backContent = (
            <>
                <span className="cp-card-art">
                    <Icon id="card_back" color="#64748b" bg="#e8eef8" className="cp-card-glyph" />
                </span>
                {hidden && !isLost && size === 'large' && (
                    <span className="cp-card-hidden-label">
                        <Icon id="eye_off" size={12} color="#475569" bg="#e8eef8" />
                        <span>Hidden</span>
                    </span>
                )}
            </>
        );
        if (onClick) {
            return (
                <button
                    type="button"
                    className={cx('cp-card is-back is-btn', `sz-${size}`, freshKey && 'is-fresh')}
                    aria-label="Hidden influence card — tap to show"
                    onClick={onClick}
                >
                    {backContent}
                </button>
            );
        }
        return (
            <div
                className={cx('cp-card is-back', `sz-${size}`, freshKey && 'is-fresh')}
                aria-label="Hidden influence card"
            >
                {backContent}
            </div>
        );
    }

    const style = {
        '--fill': role.fill,
        '--deep': role.deep,
        '--ink': role.ink,
        '--bdr': role.border
    } as React.CSSProperties;

    const inner = (
        <>
            {size !== 'mini' && (
                <div className="cp-card-top">
                    <span className="cp-card-name">{role.name}</span>
                </div>
            )}
            <span className="cp-card-art">
                <Icon
                    id={`char_${role.key}`}
                    color={role.ink}
                    bg={role.fill}
                    className="cp-card-glyph"
                />
            </span>
            {size === 'mini' && (
                <span className="cp-card-mini-name">{role.name}</span>
            )}
            {size !== 'mini' && (
                <div className="cp-card-foot">
                    {isLost ? (
                        <span className="cp-card-lost-tag">
                            <Icon id="skull" size={11} color="#ffffff" bg={CP_PALETTE.dangerDeep} />
                            {cardLossLabel(slot.state)}
                        </span>
                    ) : (
                        <span className="cp-card-ability">
                            {role.actionName === 'Block'
                                ? 'Blocks Assassinate'
                                : role.card === CoupCard.Inquisitor
                                    ? 'Exchange 1 · Examine'
                                    : `${role.actionName}${role.blockAbility ? ` · ${role.blockAbility}` : ''}`}
                        </span>
                    )}
                </div>
            )}
            {badge && !isLost && (
                <span className={cx('cp-card-badge', badge.tone)}>{badge.text}</span>
            )}
        </>
    );

    if (selectable && onClick) {
        return (
            <button
                type="button"
                className={cx('cp-card is-face is-btn', `sz-${size}`, selected && 'is-sel', isLost && 'is-lost', freshKey && 'is-fresh')}
                style={style}
                aria-pressed={!!selected}
                aria-label={`${role.name}${isLost ? ` (${cardLossLabel(slot.state)})` : ''}`}
                onClick={onClick}
            >
                {inner}
            </button>
        );
    }

    return (
        <div
            className={cx('cp-card is-face', `sz-${size}`, selected && 'is-sel', isLost && 'is-lost', freshKey && 'is-fresh')}
            style={style}
            aria-label={`${role.name}${isLost ? ` (${cardLossLabel(slot.state)})` : ''}`}
        >
            {inner}
        </div>
    );
};

// ---------------------------------------------------------------------------
// RoleChip
// ---------------------------------------------------------------------------

export const RoleChip: React.FC<{ card: CoupCard }> = ({ card }) => {
    const role = roleFor(card);
    if (!role) return null;
    return (
        <span className="cp-role-chip" style={{ background: role.fill, color: role.ink }}>
            <Icon id={`coin_${role.key}`} size={16} />
            <b>{role.name}</b>
        </span>
    );
};

// ---------------------------------------------------------------------------
// EventLine & MoveTicker
// ---------------------------------------------------------------------------

export const EventLine: React.FC<{
    ev: CoupMoveEvent;
    people: People;
    myId: string;
}> = ({ ev, people, myId }) => {
    const actor = <PlayerInline p={people[ev.playerId]} me={ev.playerId === myId} size={20} />;
    const target = ev.targetId ? <PlayerInline p={people[ev.targetId]} me={ev.targetId === myId} size={20} /> : null;
    const roleChip = ev.card ? <RoleChip card={ev.card} /> : null;

    switch (ev.kind) {
        case 'allegiance_chosen':
            return (
                <span className="cp-evline">
                    {actor} <span>started as</span>
                    {ev.allegiance && <AllegianceBadge allegiance={ev.allegiance} compact={true} />}
                    <span>(teams alternated clockwise)</span>
                </span>
            );
        case 'income':
            return (
                <span className="cp-evline">
                    {actor} <span>took Income</span>
                    <span className="cp-pill gold"><Icon id="coin" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />+1</span>
                </span>
            );
        case 'foreign_aid':
            return (
                <span className="cp-evline">
                    {actor} <span>{ev.coins ? 'collected Foreign Aid' : 'claimed Foreign Aid'}</span>
                    <span className="cp-pill gold"><Icon id="coins_two" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />+2</span>
                </span>
            );
        case 'tax':
            return (
                <span className="cp-evline">
                    {actor} <span>{ev.coins ? 'collected Tax as' : 'claimed'}</span> {roleChip}
                    <span className="cp-pill gold"><Icon id="coin" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />+3</span>
                </span>
            );
        case 'steal':
            return (
                <span className="cp-evline">
                    {actor} <span>{typeof ev.coins === 'number' ? `stole ${ev.coins} from` : 'tried to steal from'}</span> {target} <span>as</span> {roleChip}
                </span>
            );
        case 'assassinate':
            return (
                <span className="cp-evline">
                    {actor} <span>{ev.coins ? 'paid 3 to assassinate' : 'assassinated'}</span> {target} {roleChip}
                </span>
            );
        case 'exchange':
            return (
                <span className="cp-evline">
                    {actor} <span>claimed Exchange as</span> {roleChip}
                </span>
            );
        case 'exchange_done':
            return (
                <span className="cp-evline">
                    {actor} <span>swapped cards with the court deck</span>
                    <span className="cp-pill mint"><Icon id="exchange" size={12} color={CP_PALETTE.mintInk} />Done</span>
                </span>
            );
        case 'convert': {
            const self = !ev.targetId || ev.targetId === ev.playerId;
            return (
                <span className="cp-evline">
                    {actor} <span>converted</span> {self ? <b>themselves</b> : target} <span>to</span>
                    {ev.allegiance && <AllegianceBadge allegiance={ev.allegiance} compact={true} />}
                    <span className="cp-pill gold">
                        <Icon id="treasury" size={11} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                        +{Math.abs(ev.coins || 1)} Treasury
                    </span>
                </span>
            );
        }
        case 'embezzle':
            return (
                <span className="cp-evline">
                    {actor} <span>{typeof ev.coins === 'number' ? 'embezzled the Treasury' : 'claimed Embezzle (No Duke)'}</span>
                    {typeof ev.coins === 'number' && (
                        <span className="cp-pill gold">
                            <Icon id="embezzle" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                            +{ev.coins}
                        </span>
                    )}
                </span>
            );
        case 'examine':
            return (
                <span className="cp-evline">
                    {actor} <span>moved to examine</span> {target} <span>as</span> {roleChip}
                </span>
            );
        case 'examine_done':
            return (
                <span className="cp-evline">
                    {actor} <span>examined</span> {target}
                    <span className={cx('cp-pill', ev.forcedSwap ? 'warn' : 'mint')}>
                        {ev.forcedSwap ? 'Forced swap' : 'Card kept'}
                    </span>
                </span>
            );
        case 'coup':
            return (
                <span className="cp-evline">
                    {actor} <span>launched a</span>
                    <span className="cp-pill danger"><Icon id="coup" size={12} color={CP_PALETTE.dangerInk} />Coup</span>
                    <span>against</span> {target}
                </span>
            );
        case 'block':
            return (
                <span className="cp-evline">
                    {actor}
                    <span className="cp-pill sky"><Icon id="block" size={12} color="#075985" bg="#daf1ff" />Blocked</span>
                    {target} <span>with</span> {roleChip}
                </span>
            );
        case 'block_succeeded':
            return (
                <span className="cp-evline">
                    {actor}<span>&rsquo;s block stood against</span> {target}
                </span>
            );
        case 'challenge':
            return (
                <span className="cp-evline">
                    {actor}
                    <span className="cp-pill warn"><Icon id="challenge" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />Challenged</span>
                    {target}
                </span>
            );
        case 'challenge_win':
            return (
                <span className="cp-evline">
                    {actor} <span>caught</span> {target}<span>&rsquo;s bluff!</span> {roleChip} <span>lost.</span>
                </span>
            );
        case 'challenge_fail':
            return (
                <span className="cp-evline">
                    {target} <span>{ev.action === CoupAction.Embezzle ? 'proved No Duke!' : <>proved {roleChip}!</>}</span> {actor} <span>lost the challenge.</span>
                </span>
            );
        case 'lose_influence':
            return (
                <span className="cp-evline">
                    {actor} <span>lost</span> {roleChip}
                </span>
            );
        case 'eliminated':
            return (
                <span className="cp-evline">
                    {actor}
                    <span className="cp-pill danger"><Icon id="skull" size={12} color={CP_PALETTE.dangerInk} bg={CP_PALETTE.dangerFill} />Eliminated</span>
                </span>
            );
        case 'gameover':
            return (
                <span className="cp-evline">
                    {actor}
                    <span className="cp-pill gold"><Icon id="trophy" size={12} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />Last standing</span>
                </span>
            );
        default:
            return <span className="cp-evline">{actor}</span>;
    }
};

export const MoveTicker: React.FC<{ game: CoupViewState; people: People; myId: string }> = ({ game, people, myId }) => {
    const ev = game.lastEvent;
    const isFresh = !!ev && fresh(myId, `${game.gameId}-ev-${ev.id}`, 900);
    return (
        <div className="cp-ticker" aria-live="polite">
            {ev ? (
                <div key={ev.id} className={cx('cp-ticker-inner', isFresh && 'is-fresh')}>
                    <EventLine ev={ev} people={people} myId={myId} />
                </div>
            ) : (
                <div className="cp-ticker-inner muted">
                    <Icon id="coup" size={15} color={CP_PALETTE.muted} />
                    <span>Match started. Bluff, deduce, and be the last influence standing.</span>
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------
// PendingStage (live status card during reactions, challenges, exchanges, examines)
// ---------------------------------------------------------------------------

export const PendingStage: React.FC<{ game: CoupViewState; people: People; myId: string }> = ({ game, people, myId }) => {
    const p = game.pending;
    if (!p || game.phase === CoupGameState.PlayAction || game.phase === CoupGameState.GameOver || game.phase === CoupGameState.ChooseAllegiance) {
        return null;
    }

    const useInq = !!game.config.useInquisitor;
    const iconId = p.blockerId
        ? 'block'
        : p.challengerId
            ? 'challenge'
            : actionIconId(p.action, useInq);
    const isReaction = game.phase === CoupGameState.PlayReaction;
    const isChallenge = game.phase === CoupGameState.ChallengeReaction;
    const isLose = game.phase === CoupGameState.ChallengeResult;
    const isExchange = game.phase === CoupGameState.AmbassadorCardChange;
    const isExamineChoose = game.phase === CoupGameState.InquisitorChooseCard;
    const isExamineDecide = game.phase === CoupGameState.InquisitorDecide;
    const isEmbezzleClaim = p.action === CoupAction.Embezzle && !p.blockerId;

    return (
        <div className={cx('cp-panel cp-stage', isChallenge && 'is-challenge', isLose && 'is-danger', !!p.blockerId && isReaction && 'is-block')}>
            <div className="cp-stage-head">
                <span className="cp-stage-icon">
                    <Icon
                        id={iconId}
                        size={26}
                        color={isChallenge ? CP_PALETTE.goldInk : isLose ? CP_PALETTE.dangerInk : CP_PALETTE.house}
                        bg="#ffffff"
                    />
                </span>
                <div className="cp-stage-copy">
                    <div className="cp-stage-line">
                        <PlayerInline p={people[p.actorId]} me={p.actorId === myId} size={20} />
                        <span>
                            {p.action === CoupAction.Coup
                                ? 'launched Coup on'
                                : p.action === CoupAction.Embezzle
                                    ? `claimed Embezzle (No Duke) for ${game.treasury} Treasury`
                                    : `declared ${actionLabel(p.action, useInq)}`}
                        </span>
                        {p.targetId && (
                            <>
                                {p.action !== CoupAction.Coup && <span>on</span>}
                                <PlayerInline p={people[p.targetId]} me={p.targetId === myId} size={20} />
                            </>
                        )}
                    </div>

                    {p.blockerId && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.blockerId]} me={p.blockerId === myId} size={18} />
                            <span>blocked with</span>
                            {p.requiredCards.map(c => <RoleChip key={c} card={c} />)}
                        </div>
                    )}

                    {isChallenge && p.challengerId && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.challengerId]} me={p.challengerId === myId} size={18} />
                            <span>challenged! Waiting for</span>
                            <PlayerInline p={people[p.blockerId || p.actorId]} me={(p.blockerId || p.actorId) === myId} size={18} />
                            <span>
                                {isEmbezzleClaim
                                    ? 'to prove they do NOT hold the Duke.'
                                    : `to reveal ${requiredRoleNames(p.requiredCards)}.`}
                            </span>
                        </div>
                    )}

                    {isLose && p.loserId && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.loserId]} me={p.loserId === myId} size={18} />
                            <span>
                                {p.loseReason === 'coup'
                                    ? 'must choose an influence card to lose to the Coup.'
                                    : p.loseReason === 'assassin'
                                        ? 'must choose an influence card to lose to the Assassination.'
                                        : 'lost the challenge and must reveal an influence card.'}
                            </span>
                        </div>
                    )}

                    {isExchange && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.actorId]} me={p.actorId === myId} size={18} />
                            <span>is exchanging cards with the court deck.</span>
                        </div>
                    )}

                    {isExamineChoose && p.targetId && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.targetId]} me={p.targetId === myId} size={18} />
                            <span>is choosing a card to show secretly to</span>
                            <PlayerInline p={people[p.actorId]} me={p.actorId === myId} size={18} /><span>.</span>
                        </div>
                    )}

                    {isExamineDecide && p.targetId && (
                        <div className="cp-stage-sub">
                            <PlayerInline p={people[p.actorId]} me={p.actorId === myId} size={18} />
                            <span>is inspecting</span>
                            <PlayerInline p={people[p.targetId]} me={p.targetId === myId} size={18} /><span>&rsquo;s card.</span>
                        </div>
                    )}
                </div>
            </div>

            {isReaction && p.eligibleReactors.length > 0 && (
                <div className="cp-reactors">
                    <span className="cp-reactors-label">
                        Allowed {p.passedIds.length}/{p.eligibleReactors.length}
                    </span>
                    <div className="cp-reactors-list">
                        {p.eligibleReactors.map((rid) => {
                            const passed = p.passedIds.indexOf(rid) !== -1;
                            return (
                                <span key={rid} className={cx('cp-reactor-chip', passed && 'is-ok')}>
                                    <PlayerAvatar p={people[rid]} size={18} />
                                    <span>{rid === myId ? 'You' : (people[rid] ? people[rid].name : 'Player')}</span>
                                    {passed && <Icon id="check" size={11} color={CP_PALETTE.mintInk} />}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------
// PostGameStatsPanel
// ---------------------------------------------------------------------------

export const PostGameStatsPanel: React.FC<{ game: CoupViewState; people: People; myId: string }> = ({ game, people, myId }) => {
    const stats = game.stats || {};
    const orderedIds: string[] = [];
    if (game.winnerId) orderedIds.push(game.winnerId);
    for (let i = game.eliminationOrder.length - 1; i >= 0; i -= 1) {
        const id = game.eliminationOrder[i];
        if (orderedIds.indexOf(id) === -1) orderedIds.push(id);
    }
    game.playerIds.forEach((id) => {
        if (orderedIds.indexOf(id) === -1) orderedIds.push(id);
    });

    let topBluffer: string | null = null;
    let topBluffs = 0;
    let topChallenger: string | null = null;
    let topChallenges = 0;

    orderedIds.forEach((id) => {
        const s = stats[id];
        if (!s) return;
        if (s.bluffsPulled > topBluffs) {
            topBluffs = s.bluffsPulled;
            topBluffer = id;
        }
        if (s.challengesWon > topChallenges) {
            topChallenges = s.challengesWon;
            topChallenger = id;
        }
    });

    return (
        <div className="cp-over-stats">
            <div className="cp-panel cp-awards">
                <h3>Court summary</h3>
                <div className="cp-summary-chips">
                    <span className="cp-chip">{formatDuration(game.startedAt, game.endedAt)}</span>
                    <span className="cp-chip">{game.turnNumber} turns</span>
                    {game.config.reformation && <span className="cp-chip">Reformation</span>}
                    {game.config.useInquisitor && <span className="cp-chip">Inquisitor</span>}
                    {topBluffer && (
                        <span className="cp-chip purple">
                            <Icon id="bluff" size={14} color="#4c1d95" bg="#efe5ff" />
                            Top bluffer: <PlayerInline p={people[topBluffer]} me={topBluffer === myId} size={16} /> ({topBluffs})
                        </span>
                    )}
                    {topChallenger && (
                        <span className="cp-chip gold">
                            <Icon id="challenge" size={13} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                            Sharpest eye: <PlayerInline p={people[topChallenger]} me={topChallenger === myId} size={16} /> ({topChallenges} caught)
                        </span>
                    )}
                </div>
            </div>

            <div className="cp-panel cp-rankings">
                <h3>Final standings &amp; revealed court</h3>
                <div className="cp-rank-list">
                    {orderedIds.map((pid, idx) => {
                        const vp = game.players.find(pl => pl.id === pid);
                        const st = stats[pid];
                        const won = pid === game.winnerId;
                        return (
                            <div key={pid} className={cx('cp-rank-row', won && 'is-winner')}>
                                <div className="cp-rank-top">
                                    <span className={cx('cp-rank-num', won && 'first')}>#{idx + 1}</span>
                                    <PlayerInline p={people[pid]} me={pid === myId} size={26} />
                                    {vp && vp.allegiance && <AllegianceBadge allegiance={vp.allegiance} compact={true} />}
                                    {vp && <CoinBadge coins={vp.coins} size="sm" />}
                                </div>
                                {vp && (
                                    <div className="cp-rank-cards">
                                        {vp.cards.map((slot, cIdx) => (
                                            <CharacterCard key={cIdx} slot={slot} size="mini" />
                                        ))}
                                    </div>
                                )}
                                {st && (
                                    <div className="cp-rank-metrics">
                                        <span>Bluffs pulled: <b>{st.bluffsPulled}</b></span>
                                        <span>Bluffs caught: <b>{st.challengesWon}</b></span>
                                        <span>Blocks: <b>{st.blocksSucceeded}</b></span>
                                        <span>Coups: <b>{st.coupsLaunched}</b></span>
                                        {game.config.reformation && (
                                            <>
                                                <span>Converts: <b>{st.conversionsMade}</b></span>
                                                <span>Embezzles: <b>{st.embezzlesTaken}</b></span>
                                            </>
                                        )}
                                        {game.config.useInquisitor && (
                                            <span>Examines: <b>{st.examinationsMade}</b></span>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
