/**
 * WhitehallBits.tsx - Small reusable UI components for Whitehall Mystery:
 * Icon (over card-renderer Glyph), Move Track strip, Event Ticker, and badges.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { People, PlayerInline } from '../../lobby/players';
import { INV_TONES, SPECIAL_TONES, WH_COLORS, WH_ICONS } from '../WhitehallAssets';
import { INVESTIGATOR_META, InvestigatorColor, MAX_MOVES, SpecialMoveType } from '../WhitehallData';
import { ActionRecord, PublicTrackTile } from '../WhitehallGameState';

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export const Icon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = ({ id, size = 18, color = 'currentColor', bg = '#ffffff', className, title }) => (
    <Glyph icons={WH_ICONS} id={id} size={size} color={color} bg={bg} className={className} title={title} />
);

export const invIconId = (col: InvestigatorColor): string => `inv_${col}`;

export const InvChip: React.FC<{
    color: InvestigatorColor;
    compact?: boolean;
}> = ({ color, compact }) => {
    const meta = INVESTIGATOR_META[color];
    const tone = INV_TONES[color];
    return (
        <span className={cx('wh-role-badge', `c-${color}`)}>
            <Icon id={invIconId(color)} size={13} color={tone.ink} bg={tone.fill} />
            {compact ? `${meta.priority}` : `${meta.priority} · ${tone.label}`}
        </span>
    );
};

export const SpecialTilePill: React.FC<{
    type: SpecialMoveType | 'hidden';
    compact?: boolean;
}> = ({ type, compact }) => {
    if (type === 'hidden') {
        return (
            <span className="wh-role-badge c-jack">
                <Icon id="mystery_tile" size={13} color="#ffffff" bg={WH_COLORS.jack} />
                {!compact && 'Hidden tile'}
            </span>
        );
    }
    const tone = SPECIAL_TONES[type];
    return (
        <span
            className="wh-role-badge"
            style={{ background: tone.fill, color: tone.ink }}
        >
            <Icon id={type} size={13} color={tone.ink} bg={tone.fill} />
            {!compact && tone.label}
        </span>
    );
};

// ---------------------------------------------------------------------------
// Move Track Bar (0..15 + Discovery progress dots + Special Movement pips)
// ---------------------------------------------------------------------------

export const MoveTrackBar: React.FC<{
    round: number;
    moveTrack: number;
    revealedCount: number;
    trackTiles: PublicTrackTile[];
    tilesRemaining: Record<SpecialMoveType, number>;
}> = ({ round, moveTrack, revealedCount, trackTiles, tilesRemaining }) => {
    const tileAtTurn: Record<number, SpecialMoveType | 'hidden'> = {};
    trackTiles.forEach(t => {
        t.turns.forEach(turn => {
            tileAtTurn[turn] = t.type;
        });
    });

    const slots = Array.from({ length: MAX_MOVES + 1 }, (_, i) => i);

    return (
        <div className="wh-track-bar" aria-label={`Round ${round} of 3, move ${moveTrack} of ${MAX_MOVES}`}>
            <div className="wh-track-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Icon id="clock" size={14} color={WH_COLORS.house} bg="#ffffff" />
                    <span>Round {round} of 3</span>
                    <span className="wh-num" style={{ color: WH_COLORS.ink }}>
                        · Move {moveTrack}/{MAX_MOVES}
                    </span>
                </span>
                <span className="wh-track-round-pills" title="Discovery Locations revealed">
                    {[1, 2, 3, 4].map(n => (
                        <span
                            key={n}
                            className={cx('wh-disc-dot', n <= revealedCount && 'is-found')}
                            aria-label={`Discovery ${n}${n <= revealedCount ? ' revealed' : ' hidden'}`}
                        >
                            {n}
                        </span>
                    ))}
                </span>
                <span
                    className="wh-desktop-only"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}
                    title="Jack's remaining Special Movement tiles"
                >
                    {(['coach', 'alley', 'boat'] as SpecialMoveType[]).map(t => (
                        <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                            <Icon id={t} size={13} color={SPECIAL_TONES[t].deep} bg="#ffffff" />
                            <span className="wh-num">{tilesRemaining[t]}</span>
                        </span>
                    ))}
                </span>
            </div>
            <div className="wh-track-cells">
                {slots.map(n => {
                    const tile = tileAtTurn[n];
                    const isCur = n === moveTrack;
                    const isPast = n > 0 && n < moveTrack;
                    return (
                        <div
                            key={n}
                            className={cx(
                                'wh-track-cell',
                                n === 0 && 'is-start',
                                isPast && 'is-past',
                                n >= 13 && !isCur && 'is-danger',
                                tile && 'has-tile',
                                isCur && 'is-current'
                            )}
                            title={tile ? `Move ${n} (${tile === 'hidden' ? 'hidden special move' : tile})` : `Move ${n}`}
                        >
                            {isCur ? (
                                <Icon id="tophat" size={14} color="#ffffff" bg={WH_COLORS.jack} />
                            ) : (
                                n
                            )}
                            {tile && <span className={cx('wh-track-tile-pip', `t-${tile}`)} />}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// Structured Event Description (for Ticker & Case File Log)
// ---------------------------------------------------------------------------

export const ActionSentence: React.FC<{
    action: ActionRecord;
    people: People;
    myId: string;
}> = ({ action, people, myId }) => {
    const actor = <PlayerInline p={people[action.playerId]} me={action.playerId === myId} size={18} />;

    switch (action.kind) {
        case 'game_start':
            return (
                <span className="wh-ticker-text">
                    <Icon id="tophat" size={16} color={WH_COLORS.jack} />
                    <span>The hunt begins.</span>
                    {actor}
                    <span>slips into Whitehall as Jack.</span>
                </span>
            );
        case 'discoveries_chosen':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    <span>marked 4 secret Discovery Locations.</span>
                </span>
            );
        case 'investigator_placed':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    <span>deployed</span>
                    {action.investigator && <InvChip color={action.investigator} />}
                    <span>to a starting crossing.</span>
                </span>
            );
        case 'jack_started':
            return (
                <span className="wh-ticker-text">
                    <Icon id="discovery" size={16} color={WH_COLORS.discovery} />
                    {actor}
                    <span>struck first at circle</span>
                    <b className="wh-num">{action.circleId}</b>.
                </span>
            );
        case 'tile_reclaimed':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    {action.reclaimedTile === 'none' ? (
                        <span>skipped reclaiming a tile.</span>
                    ) : (
                        <>
                            <span>reclaimed a spent</span>
                            {action.reclaimedTile && <SpecialTilePill type={action.reclaimedTile} />}
                            <span>tile.</span>
                        </>
                    )}
                </span>
            );
        case 'jack_move':
            return (
                <span className="wh-ticker-text">
                    <Icon id="tophat" size={16} color={WH_COLORS.jack} />
                    {actor}
                    {action.moveType === 'normal' ? (
                        <span>moved into the night</span>
                    ) : (
                        <>
                            <span>used</span>
                            {action.moveType && <SpecialTilePill type={action.moveType} />}
                        </>
                    )}
                    <span className="wh-num">(move {action.turn})</span>.
                </span>
            );
        case 'investigator_move':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} />}
                    <span>
                        {action.stepsMoved === 0
                            ? 'held position.'
                            : `patrolled ${action.stepsMoved} crossing${action.stepsMoved === 1 ? '' : 's'}.`}
                    </span>
                </span>
            );
        case 'investigator_ability':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} />}
                    {action.ability === 'summon' && (
                        <>
                            <Icon id="whistle" size={15} color={INV_TONES.yellow.deep} />
                            <span>summoned</span>
                            {action.pulledInvestigator && <InvChip color={action.pulledInvestigator} />}
                            <span>to an adjacent crossing.</span>
                        </>
                    )}
                    {action.ability === 'boat' && (
                        <>
                            <Icon id="boat" size={15} color={WH_COLORS.waterDeep} />
                            <span>crossed the water via Thames Patrol.</span>
                        </>
                    )}
                    {action.ability === 'alley' && (
                        <>
                            <Icon id="alley" size={15} color={WH_COLORS.alley} />
                            <span>cut through a city block via Back-Alley Shortcut.</span>
                        </>
                    )}
                    {action.ability === 'smoker_move' && (
                        <>
                            <Icon id="smoker" size={15} color={INV_TONES.yellow.deep} />
                            <span>tracked {action.stepsMoved} crossings with Smoker.</span>
                        </>
                    )}
                    {action.ability === 'smoker_clues' && (
                        <>
                            <Icon id="smoker" size={15} color={INV_TONES.yellow.deep} />
                            <span>unleashed Smoker to search every adjacent circle.</span>
                        </>
                    )}
                </span>
            );
        case 'clue_found':
            return (
                <span className="wh-ticker-text">
                    <Icon id="clue" size={16} color={WH_COLORS.clue} bg={WH_COLORS.clueSoft} />
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} compact />}
                    <span>found a clue at circle</span>
                    <b className="wh-num">{action.circleId}</b>!
                </span>
            );
        case 'clue_miss':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} compact />}
                    <span>found no trace at circle</span>
                    <b className="wh-num">{action.circleId}</b>.
                </span>
            );
        case 'arrest_miss':
            return (
                <span className="wh-ticker-text">
                    <Icon id="arrest" size={16} color={WH_COLORS.discovery} />
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} compact />}
                    <span>attempted an arrest at</span>
                    <b className="wh-num">{action.circleId}</b>
                    <span>&mdash; empty!</span>
                </span>
            );
        case 'arrest_success':
            return (
                <span className="wh-ticker-text">
                    <Icon id="arrest" size={16} color="#2a7f55" />
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} compact />}
                    <span>arrested Jack at circle</span>
                    <b className="wh-num">{action.circleId}</b>!
                </span>
            );
        case 'investigator_pass':
            return (
                <span className="wh-ticker-text">
                    {actor}
                    {action.investigator && <InvChip color={action.investigator} compact />}
                    <span>ended investigation.</span>
                </span>
            );
        case 'discovery_revealed':
            return (
                <span className="wh-ticker-text">
                    <Icon id="discovery" size={16} color={WH_COLORS.discovery} />
                    <span>Discovery #{action.discoveryIndex} revealed at circle</span>
                    <b className="wh-num">{action.circleId}</b>!
                </span>
            );
        case 'jack_trapped':
            return (
                <span className="wh-ticker-text">
                    <Icon id="arrest" size={16} color="#2a7f55" />
                    <span>Jack has no legal moves left and is cornered!</span>
                </span>
            );
        case 'jack_out_of_moves':
            return (
                <span className="wh-ticker-text">
                    <Icon id="clock" size={16} color="#2a7f55" />
                    <span>Jack ran out of time after 15 moves!</span>
                </span>
            );
        default:
            return <span className="wh-ticker-text">Update received.</span>;
    }
};

export const Ticker: React.FC<{
    action: ActionRecord | null;
    people: People;
    myId: string;
    isFresh: boolean;
}> = ({ action, people, myId, isFresh }) => {
    if (!action) return null;
    const isClue = action.kind === 'clue_found';
    const isDisc = action.kind === 'discovery_revealed' || action.kind === 'jack_started';
    return (
        <div
            className={cx('wh-ticker', isFresh && 'is-fresh', isClue && 'is-clue', isDisc && 'is-discovery')}
            aria-live="polite"
        >
            <ActionSentence action={action} people={people} myId={myId} />
        </div>
    );
};
