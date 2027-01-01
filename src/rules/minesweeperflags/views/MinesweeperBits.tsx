/**
 * MinesweeperBits.tsx — reusable visual pieces for Minesweeper Flags:
 * Icon, ScoreHeader, MoveLine, MoveTicker, ScoreSparkline, PostGameStatsCard,
 * and the mobile-ergonomic MinefieldBoard.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { People, Person, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    BoardEl,
    cellCoord,
    computeSafeAssist,
    MinesweeperFlagsGameStatus,
    MinesweeperViewState,
    MoveRecord,
    PlayerMatchStats,
    ScorePoint
} from '../minesweeper';
import { MF_ICONS, MF_PALETTE, pastelTone, seatFlagIcon } from '../MinesweeperAssets';
import sfx from '../MinesweeperSound';

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ');

export const Icon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = (props) => <Glyph icons={MF_ICONS} {...props} />;

export function formatMatchDuration(startedAt: number, endedAt: number | null): string {
    if (!startedAt || !endedAt || endedAt < startedAt) return '—';
    const totalSec = Math.max(1, Math.round((endedAt - startedAt) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins > 0 ? `${mins}m ${secs.toString().padStart(2, '0')}s` : `${secs}s`;
}

export function accuracyPct(stats: PlayerMatchStats): number {
    if (!stats || stats.movesMade <= 0) return 0;
    const hits = stats.movesMade - stats.safeTaps;
    return Math.round((hits / stats.movesMade) * 100);
}

// ---------------------------------------------------------------------------
// ScoreHeader
// ---------------------------------------------------------------------------

interface ScoreHeaderProps {
    game: MinesweeperViewState;
    people: People;
    myId: string;
}

export const ScoreHeader: React.FC<ScoreHeaderProps> = ({ game, people, myId }) => {
    const minesLeft = Math.max(0, game.mines - game.scores[0] - game.scores[1]);
    const isOver = game.status === MinesweeperFlagsGameStatus.Gameover;

    const renderSeat = (seat: 0 | 1) => {
        const pid = game.playerIds[seat];
        const person: Person | undefined = people[pid];
        const tone = pastelTone(person ? person.accent : (seat === 0 ? '#3b82f6' : '#e11d48'));
        const score = game.scores[seat];
        const pct = Math.min(100, Math.round((score / Math.max(1, game.targetScore)) * 100));
        const active = !isOver && game.turn === seat;
        const winner = isOver && game.winner === seat;
        const streak = game.stats[seat] ? game.stats[seat].currentStreak : 0;
        const isMe = pid === myId;
        const flagIcon = seatFlagIcon(seat);

        return (
            <div
                className={cx('mf-seat', seat === 1 && 'right', active && 'is-turn', winner && 'is-winner')}
                style={{
                    '--acc': tone.accent,
                    '--fill': tone.fill,
                    '--subtle': tone.subtle,
                    '--bdr': tone.border,
                    '--ink': tone.ink
                } as React.CSSProperties}
            >
                <div className="mf-seat-top">
                    <PlayerAvatar p={person} size={28} />
                    <div className="mf-seat-meta">
                        <span className="mf-seat-name">
                            {isMe ? 'You' : (person ? person.name : `Player ${seat + 1}`)}
                        </span>
                        <span className="mf-seat-sub">
                            {winner ? 'Winner' : active ? (isMe ? 'Your turn' : 'Acting') : (streak >= 2 ? `${streak} streak` : `Need ${Math.max(0, game.targetScore - score)}`)}
                        </span>
                    </div>
                    <div className="mf-seat-score" key={`${seat}-${score}`}>
                        <Icon id={flagIcon} size={18} color={tone.ink} bg={tone.subtle} />
                        <b>{score}</b>
                    </div>
                </div>
                <div className="mf-seat-bar" aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                </div>
                {!isOver && streak >= 2 && (
                    <span className="mf-streak-pill" title={`${streak} mines in a row`}>
                        <Icon id="streak" size={11} color="#ffffff" />
                        <span>{streak}×</span>
                    </span>
                )}
            </div>
        );
    };

    return (
        <div className="mf-scoreboard">
            {renderSeat(0)}
            <div className="mf-mines-center" title={`${minesLeft} unfound mines remaining out of ${game.mines}`}>
                <div className="mf-mines-badge">
                    <Icon id="mine" size={20} color={MF_PALETTE.mineInk} bg={MF_PALETTE.mineFill} />
                    <b key={minesLeft}>{minesLeft}</b>
                </div>
                <span className="mf-mines-goal">First to {game.targetScore}</span>
            </div>
            {renderSeat(1)}
        </div>
    );
};

// ---------------------------------------------------------------------------
// MoveLine & MoveTicker
// ---------------------------------------------------------------------------

export const MoveLine: React.FC<{
    move: MoveRecord;
    people: People;
    myId: string;
}> = ({ move, people, myId }) => {
    const person = people[move.playerId];
    const tone = pastelTone(person ? person.accent : '#4b6b8a');
    const coord = cellCoord(move.row, move.col);
    const flagId = seatFlagIcon(move.playerIndex);

    if (move.type === 'bomb') {
        return (
            <span className="mf-moveline">
                <PlayerInline p={person} me={move.playerId === myId} size={20} />
                <span className="mf-move-text">
                    dropped a 5×5 bomb at <b>{coord}</b>
                </span>
                <span className="mf-move-pill" style={{ background: tone.fill, color: tone.ink }}>
                    <Icon id="bomb" size={13} color={tone.ink} bg={tone.fill} />
                    +{move.minesFound} {move.minesFound === 1 ? 'flag' : 'flags'}
                </span>
            </span>
        );
    }

    if (move.hitMine) {
        return (
            <span className="mf-moveline">
                <PlayerInline p={person} me={move.playerId === myId} size={20} />
                <span className="mf-move-text">
                    flagged <b>{coord}</b>
                </span>
                <span className="mf-move-pill" style={{ background: tone.fill, color: tone.ink }}>
                    <Icon id={flagId} size={13} color={tone.ink} bg={tone.fill} />
                    +1
                </span>
                {move.streak >= 2 && (
                    <span className="mf-move-pill streak">
                        <Icon id="streak" size={11} color="#7c4700" />
                        {move.streak}× streak
                    </span>
                )}
                {move.blindHit && (
                    <span className="mf-move-pill blind">blind hit</span>
                )}
            </span>
        );
    }

    return (
        <span className="mf-moveline">
            <PlayerInline p={person} me={move.playerId === myId} size={20} />
            <span className="mf-move-text">
                opened <b>{coord}</b>
                {move.cellsOpened > 1 ? ` (+${move.cellsOpened} safe tiles)` : ' (safe)'}
            </span>
            <span className="mf-move-pill safe">
                <Icon id="safe" size={12} color="#475569" bg="#eaf0fb" />
                {move.cascade ? 'cascade' : 'pass'}
            </span>
        </span>
    );
};

export const MoveTicker: React.FC<{
    game: MinesweeperViewState;
    people: People;
    myId: string;
}> = ({ game, people, myId }) => {
    const move = game.lastMove;
    const isFresh = !!move && fresh(myId, `${game.gameId}-tick-${move.id}`, 900);
    return (
        <div className="mf-ticker" aria-live="polite">
            {move ? (
                <div key={move.id} className={cx('mf-ticker-inner', isFresh && 'is-fresh')}>
                    <MoveLine move={move} people={people} myId={myId} />
                </div>
            ) : (
                <div className="mf-ticker-inner muted">
                    <Icon id="flag" size={15} color={MF_PALETTE.muted} />
                    <span>Tap a tile on the field to hunt for mines.</span>
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------
// MinefieldBoard (Mobile-ergonomic, flat pastel, strong icons)
// ---------------------------------------------------------------------------

export interface MinefieldBoardProps {
    game: MinesweeperViewState;
    people: People;
    myId: string;
    interactive: boolean;
    safeTapMode: boolean;
    bombArmed: boolean;
    assistEnabled: boolean;
    showUnfoundMines: boolean;
    zoom: number;
    onZoomChange: (nextZoom: number) => void;
    aimed: [number, number] | null;
    clueFocus: [number, number] | null;
    onAim: (cell: [number, number] | null) => void;
    onClueFocus: (cell: [number, number] | null) => void;
    onCommitMove: (row: number, col: number) => void;
}

export const MinefieldBoard: React.FC<MinefieldBoardProps> = ({
    game,
    people,
    myId,
    interactive,
    safeTapMode,
    bombArmed,
    assistEnabled,
    showUnfoundMines,
    zoom,
    onZoomChange,
    aimed,
    clueFocus,
    onAim,
    onClueFocus,
    onCommitMove
}) => {
    const viewportRef = React.useRef<HTMLDivElement | null>(null);
    const pinchRef = React.useRef<{ dist: number; startZoom: number } | null>(null);

    const tone0 = React.useMemo(
        () => pastelTone(people[game.playerIds[0]] ? people[game.playerIds[0]].accent : '#3b82f6'),
        [people, game.playerIds]
    );
    const tone1 = React.useMemo(
        () => pastelTone(people[game.playerIds[1]] ? people[game.playerIds[1]].accent : '#e11d48'),
        [people, game.playerIds]
    );

    const safeMap = React.useMemo(
        () => (assistEnabled ? computeSafeAssist(game.board) : null),
        [assistEnabled, game.board]
    );

    const unfoundSet = React.useMemo(() => {
        const set = new Set<string>();
        if (showUnfoundMines && game.unfoundMines) {
            game.unfoundMines.forEach(([r, c]) => set.add(`${r},${c}`));
        }
        return set;
    }, [showUnfoundMines, game.unfoundMines]);

    const freshCells = React.useMemo(() => {
        const set = new Set<string>();
        const lm = game.lastMove;
        if (lm && fresh(myId, `${game.gameId}-cells-${lm.id}`, 900)) {
            (lm.affectedCells || []).forEach(([r, c]) => set.add(`${r},${c}`));
        }
        return set;
    }, [game.lastMove, game.gameId, myId]);

    const last0 = game.lastMoves && game.lastMoves[0];
    const last1 = game.lastMoves && game.lastMoves[1];
    const newestMove = game.lastMove;

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchRef.current = { dist: Math.hypot(dx, dy), startZoom: zoom };
        }
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (e.touches.length === 2 && pinchRef.current) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (pinchRef.current.dist > 10) {
                const ratio = dist / pinchRef.current.dist;
                const next = Math.max(1, Math.min(2.2, Math.round(pinchRef.current.startZoom * ratio * 10) / 10));
                if (Math.abs(next - zoom) >= 0.15) {
                    onZoomChange(next);
                }
            }
        }
    };

    const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
        if (e.touches.length < 2) {
            pinchRef.current = null;
        }
    };

    const handleCellClick = (r: number, c: number, el: BoardEl) => {
        if (el >= BoardEl.Empty_1 && el <= BoardEl.Empty_8) {
            sfx.tap();
            if (clueFocus && clueFocus[0] === r && clueFocus[1] === c) {
                onClueFocus(null);
            } else {
                onClueFocus([r, c]);
            }
            return;
        }

        if (el !== BoardEl.Unknown) {
            if (clueFocus) onClueFocus(null);
            return;
        }

        if (!interactive) return;

        if (clueFocus) onClueFocus(null);

        // Bomb mode always requires confirm; Safe Tap mode uses 2-tap aim & confirm.
        if (safeTapMode || bombArmed) {
            if (aimed && aimed[0] === r && aimed[1] === c) {
                onCommitMove(r, c);
            } else {
                sfx.tap();
                onAim([r, c]);
            }
        } else {
            onCommitMove(r, c);
        }
    };

    const isZoomed = zoom > 1.02;
    const gridStyle: React.CSSProperties = {
        gridTemplateColumns: `repeat(${game.width}, minmax(0, 1fr))`,
        width: isZoomed ? `${Math.round(zoom * 100)}%` : '100%',
        '--cols': game.width,
        '--p0-acc': tone0.accent,
        '--p0-fill': tone0.fill,
        '--p0-bdr': tone0.border,
        '--p0-ink': tone0.ink,
        '--p1-acc': tone1.accent,
        '--p1-fill': tone1.fill,
        '--p1-bdr': tone1.border,
        '--p1-ink': tone1.ink
    } as React.CSSProperties;

    return (
        <div
            ref={viewportRef}
            className={cx('mf-board-viewport', isZoomed && 'is-zoomed', interactive && 'is-active', bombArmed && 'is-bomb')}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        >
            <div className={cx('mf-grid', game.width <= 10 && 'is-compact')} style={gridStyle} role="grid" aria-label="Minefield">
                {game.board.map((rowArr, r) =>
                    rowArr.map((cell, c) => {
                        const key = `${r},${c}`;
                        const el = cell.el;
                        const isUnfoundMine = el === BoardEl.Unknown && unfoundSet.has(key);
                        const isAimed = !!aimed && aimed[0] === r && aimed[1] === c;
                        const inBombZone = bombArmed && !!aimed && Math.abs(aimed[0] - r) <= 2 && Math.abs(aimed[1] - c) <= 2;
                        const isClueOrigin = !!clueFocus && clueFocus[0] === r && clueFocus[1] === c;
                        const inClueHalo = !!clueFocus && !isClueOrigin && Math.abs(clueFocus[0] - r) <= 1 && Math.abs(clueFocus[1] - c) <= 1;
                        const isAssistSafe = el === BoardEl.Unknown && !isUnfoundMine && !!safeMap && safeMap[r][c];
                        const isLast0 = !!last0 && last0[0] === r && last0[1] === c;
                        const isLast1 = !!last1 && last1[0] === r && last1[1] === c;
                        const isNewest = !!newestMove && newestMove.row === r && newestMove.col === c;
                        const isFreshCell = freshCells.has(key);

                        let stateClass = 'is-unknown';
                        let content: React.ReactNode = null;
                        let cellLabel = `${cellCoord(r, c)}, hidden`;

                        if (el === BoardEl.Mine) {
                            const owner = cell.r === 1 ? 1 : 0;
                            const ownerTone = owner === 1 ? tone1 : tone0;
                            const ownerName = people[game.playerIds[owner]] ? people[game.playerIds[owner]].name : `Player ${owner + 1}`;
                            stateClass = `is-flag owner-${owner}`;
                            cellLabel = `${cellCoord(r, c)}, flagged by ${ownerName}`;
                            content = (
                                <Icon
                                    id={seatFlagIcon(owner)}
                                    color={ownerTone.ink}
                                    bg={ownerTone.fill}
                                    className="mf-cell-icon"
                                />
                            );
                        } else if (isUnfoundMine) {
                            stateClass = 'is-mine';
                            cellLabel = `${cellCoord(r, c)}, unfound mine`;
                            content = (
                                <Icon
                                    id="mine"
                                    color={MF_PALETTE.mineInk}
                                    bg={MF_PALETTE.mineFill}
                                    className="mf-cell-icon"
                                />
                            );
                        } else if (el === BoardEl.Empty) {
                            stateClass = 'is-empty';
                            cellLabel = `${cellCoord(r, c)}, empty`;
                        } else if (el >= BoardEl.Empty_1 && el <= BoardEl.Empty_8) {
                            stateClass = `is-num num-${el}`;
                            cellLabel = `${cellCoord(r, c)}, ${el} adjacent mines`;
                            content = <span className="mf-cell-num">{el}</span>;
                        } else if (isAimed) {
                            content = (
                                <Icon
                                    id={bombArmed ? 'bomb' : 'target'}
                                    color={bombArmed ? '#8f4700' : MF_PALETTE.house}
                                    bg="#ffffff"
                                    className="mf-cell-icon aim-icon"
                                />
                            );
                        } else if (isAssistSafe) {
                            content = <span className="mf-assist-dot" aria-hidden="true" />;
                            cellLabel = `${cellCoord(r, c)}, safe (no mine)`;
                        }

                        const clickable = (el === BoardEl.Unknown && interactive) || (el >= BoardEl.Empty_1 && el <= BoardEl.Empty_8);

                        return (
                            <button
                                key={key}
                                type="button"
                                role="gridcell"
                                aria-label={cellLabel}
                                aria-pressed={isAimed || isClueOrigin || undefined}
                                disabled={!clickable && el === BoardEl.Unknown}
                                onClick={() => handleCellClick(r, c, el)}
                                className={cx(
                                    'mf-cell',
                                    stateClass,
                                    isAssistSafe && 'is-assist-safe',
                                    isAimed && 'is-aimed',
                                    inBombZone && 'in-bomb-zone',
                                    isClueOrigin && 'is-clue-origin',
                                    inClueHalo && 'in-clue-halo',
                                    isLast0 && 'is-last-0',
                                    isLast1 && 'is-last-1',
                                    isNewest && 'is-newest',
                                    isFreshCell && 'is-fresh'
                                )}
                            >
                                {content}
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// ScoreSparkline (Post-game race progression chart)
// ---------------------------------------------------------------------------

export const ScoreSparkline: React.FC<{
    history: ScorePoint[];
    target: number;
    accent0: string;
    accent1: string;
    name0: string;
    name1: string;
}> = ({ history, target, accent0, accent1, name0, name1 }) => {
    const pts = history && history.length > 0 ? history : [{ seq: 0, s0: 0, s1: 0, playerIndex: -1 }];
    const W = 320;
    const H = 128;
    const padL = 28;
    const padR = 14;
    const padT = 14;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxStep = Math.max(1, pts.length - 1);
    const maxY = Math.max(target, 1);

    const xOf = (i: number) => padL + (i / maxStep) * plotW;
    const yOf = (v: number) => padT + plotH - (Math.min(v, maxY) / maxY) * plotH;

    const poly0 = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.s0).toFixed(1)}`).join(' ');
    const poly1 = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.s1).toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const targetY = yOf(target);

    return (
        <div className="mf-sparkline-wrap">
            <svg viewBox={`0 0 ${W} ${H}`} className="mf-sparkline" role="img" aria-label={`Score progression chart: ${name0} vs ${name1}`}>
                <line x1={padL} y1={targetY} x2={W - padR} y2={targetY} stroke="#cbd5e1" strokeDasharray="4 4" strokeWidth="1.2" />
                <text x={padL - 5} y={targetY + 3.5} textAnchor="end" fontSize="9.5" fill="#64748b" fontWeight="700">{target}</text>

                <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#dce4f2" strokeWidth="1.2" />
                <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9.5" fill="#94a3b8">0</text>
                <text x={padL} y={H - 5} textAnchor="start" fontSize="9.5" fill="#94a3b8">Start</text>
                <text x={W - padR} y={H - 5} textAnchor="end" fontSize="9.5" fill="#94a3b8">Move {pts.length - 1}</text>

                <polyline fill="none" stroke={accent0} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" points={poly0} />
                <polyline fill="none" stroke={accent1} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" points={poly1} />

                <circle cx={xOf(pts.length - 1)} cy={yOf(last.s0)} r="4.5" fill={accent0} stroke="#ffffff" strokeWidth="1.5" />
                <circle cx={xOf(pts.length - 1)} cy={yOf(last.s1)} r="4.5" fill={accent1} stroke="#ffffff" strokeWidth="1.5" />
            </svg>
        </div>
    );
};

// ---------------------------------------------------------------------------
// PostGameStatsCard
// ---------------------------------------------------------------------------

export const PostGameStatsCard: React.FC<{
    game: MinesweeperViewState;
    people: People;
    myId: string;
}> = ({ game, people, myId }) => {
    const p0 = people[game.playerIds[0]];
    const p1 = people[game.playerIds[1]];
    const t0 = pastelTone(p0 ? p0.accent : '#3b82f6');
    const t1 = pastelTone(p1 ? p1.accent : '#e11d48');
    const s0 = game.stats[0];
    const s1 = game.stats[1];

    const avgFlags0 = s0.turnsTaken > 0 ? (s0.flagsFound / s0.turnsTaken).toFixed(2) : '0.00';
    const avgFlags1 = s1.turnsTaken > 0 ? (s1.flagsFound / s1.turnsTaken).toFixed(2) : '0.00';
    const acc0 = accuracyPct(s0);
    const acc1 = accuracyPct(s1);
    const totalTurns = s0.turnsTaken + s1.turnsTaken;
    const duration = formatMatchDuration(game.startedAt, game.endedAt);
    const unfoundCount = game.unfoundMines ? game.unfoundMines.length : Math.max(0, game.mines - game.scores[0] - game.scores[1]);

    const rows: Array<{ label: string; v0: string | number; v1: string | number; n0: number; n1: number; highlightHigher?: boolean }> = [
        { label: 'Flags found', v0: `${s0.flagsFound}`, v1: `${s1.flagsFound}`, n0: s0.flagsFound, n1: s1.flagsFound, highlightHigher: true },
        { label: 'Hit accuracy', v0: `${acc0}%`, v1: `${acc1}%`, n0: acc0, n1: acc1, highlightHigher: true },
        { label: 'Best streak', v0: `${s0.bestStreak}×`, v1: `${s1.bestStreak}×`, n0: s0.bestStreak, n1: s1.bestStreak, highlightHigher: true },
        { label: 'Flags / turn', v0: avgFlags0, v1: avgFlags1, n0: parseFloat(avgFlags0), n1: parseFloat(avgFlags1), highlightHigher: true },
        { label: 'Blind mine hits', v0: `${s0.blindHits}`, v1: `${s1.blindHits}`, n0: s0.blindHits, n1: s1.blindHits, highlightHigher: true },
        { label: 'Safe tiles opened', v0: `${s0.cellsOpened}`, v1: `${s1.cellsOpened}`, n0: s0.cellsOpened, n1: s1.cellsOpened },
        { label: 'Zero cascades', v0: `${s0.cascades}`, v1: `${s1.cascades}`, n0: s0.cascades, n1: s1.cascades }
    ];

    if (game.bombEnabled) {
        rows.push({
            label: '5×5 bomb yield',
            v0: s0.bombUsed ? `+${s0.bombMinesFound}` : 'Unused',
            v1: s1.bombUsed ? `+${s1.bombMinesFound}` : 'Unused',
            n0: s0.bombMinesFound,
            n1: s1.bombMinesFound,
            highlightHigher: true
        });
    }

    return (
        <div className="mf-panel mf-stats-panel">
            <div className="mf-stats-head">
                <h3><Icon id="chart" size={18} color={MF_PALETTE.house} />Match statistics</h3>
                <div className="mf-summary-chips">
                    <span className="mf-chip">{duration}</span>
                    <span className="mf-chip">{totalTurns} turns</span>
                    <span className="mf-chip">{game.leadChanges} lead {game.leadChanges === 1 ? 'change' : 'changes'}</span>
                    <span className="mf-chip mine">
                        <Icon id="mine" size={12} color={MF_PALETTE.mineInk} bg={MF_PALETTE.mineFill} />
                        {unfoundCount} unfound
                    </span>
                </div>
            </div>

            <ScoreSparkline
                history={game.scoreHistory}
                target={game.targetScore}
                accent0={t0.ink}
                accent1={t1.ink}
                name0={p0 ? p0.name : 'Player 1'}
                name1={p1 ? p1.name : 'Player 2'}
            />

            <div className="mf-stats-table" role="table" aria-label="Head to head match statistics">
                <div className="mf-stats-row header" role="row">
                    <div className="mf-stats-p left" role="columnheader">
                        <PlayerInline p={p0} me={game.playerIds[0] === myId} size={22} />
                    </div>
                    <div className="mf-stats-metric" role="columnheader">Metric</div>
                    <div className="mf-stats-p right" role="columnheader">
                        <PlayerInline p={p1} me={game.playerIds[1] === myId} size={22} />
                    </div>
                </div>
                {rows.map(row => {
                    const win0 = !!row.highlightHigher && row.n0 > row.n1;
                    const win1 = !!row.highlightHigher && row.n1 > row.n0;
                    return (
                        <div key={row.label} className="mf-stats-row" role="row">
                            <div
                                className={cx('mf-stats-val left', win0 && 'is-lead')}
                                style={win0 ? { background: t0.fill, color: t0.ink } : undefined}
                                role="cell"
                            >
                                {row.v0}
                            </div>
                            <div className="mf-stats-metric" role="cell">{row.label}</div>
                            <div
                                className={cx('mf-stats-val right', win1 && 'is-lead')}
                                style={win1 ? { background: t1.fill, color: t1.ink } : undefined}
                                role="cell"
                            >
                                {row.v1}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
