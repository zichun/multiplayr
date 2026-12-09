/**
 * WhitehallViews.tsx - Lobby, Arena, Case File, Settings, and Main Page for Whitehall Mystery.
 *
 * All authoritative game state lives on the Host. Component state holds only UI
 * staging (drafted move, selected special tile, selected circle/crossing) and is
 * reset automatically whenever `game.seq` advances.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    ADJACENT_CIRCLES_OF_CROSSING,
    CIRCLE_BY_ID,
    CROSSING_BY_ID,
    CROSSING_NEIGHBORS,
    INVESTIGATOR_META,
    INVESTIGATOR_ORDER,
    InvestigatorColor,
    MAP_SIZE,
    MAX_MOVES,
    QUADRANT_META,
    QUADRANTS,
    Quadrant,
    STARTING_CROSSINGS,
    SpecialMoveType,
    WHITE_CIRCLES_BY_QUADRANT,
    investigatorAlleyTargets,
    investigatorBoatTargets,
    investigatorReachableCrossings,
    jackStepPolyline,
} from '../WhitehallData';
import { INV_TONES, SPECIAL_TONES, WH_COLORS } from '../WhitehallAssets';
import {
    ActionRecord,
    DEFAULT_OPTIONS,
    Phase,
    ViewState,
    WhitehallOptions,
    computeLegalJackMoves,
    inspectableCirclesFor,
    pickBalancedDiscoveries,
} from '../WhitehallGameState';
import sfx, { synth } from '../WhitehallSound';
import { ActionSentence, Icon, InvChip, MoveTrackBar, SpecialTilePill, Ticker, cx, invIconId } from './WhitehallBits';
import { MapHighlightState, WhitehallMap } from './WhitehallMap';
import { WhitehallRulesView } from './WhitehallRules';

const GAME_NAME = 'Whitehall Mystery';

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    options: WhitehallOptions;
    preferredJack: string | null;
    people: People;
    lobbyIds: string[];
    myId: string;
}

const OPTION_ROWS: { key: keyof WhitehallOptions; title: string; tag: string; desc: string }[] = [
    {
        key: 'murdererAtLarge',
        title: 'Murderer at Large',
        tag: 'Easier for Jack',
        desc: 'Special Movement tiles are placed face-down on the move track and revealed at round end.',
    },
    {
        key: 'newspaperFabrication',
        title: 'Newspaper Fabrication',
        tag: 'Easier for Jack',
        desc: 'At the start of Round 2 and Round 3, Jack may reclaim 1 spent Alley or Boat tile.',
    },
    {
        key: 'rollUpSleeves',
        title: 'Roll Up Your Sleeves',
        tag: 'Easier for Investigators',
        desc: 'Each Investigator gains their once-per-game character ability (Summon, Thames Patrol, Back-Alley).',
    },
    {
        key: 'smokersNose',
        title: "Smoker's Nose",
        tag: 'Easier for Investigators',
        desc: 'Yellow receives Smoker once per game: move 1 extra crossing or keep searching after a clue.',
    },
];

const LobbyHero: React.FC = () => (
    <div className="wh-hero" aria-hidden="true">
        <span className="wh-hero-badge c-yellow">
            <Icon id="inv_yellow" size={26} color={INV_TONES.yellow.ink} bg={INV_TONES.yellow.fill} />
        </span>
        <span className="wh-hero-badge is-jack">
            <Icon id="tophat" size={36} color="#ffffff" bg={WH_COLORS.jack} />
        </span>
        <span className="wh-hero-badge c-blue">
            <Icon id="inv_blue" size={26} color={INV_TONES.blue.ink} bg={INV_TONES.blue.fill} />
        </span>
        <span className="wh-hero-badge c-red">
            <Icon id="inv_red" size={26} color={INV_TONES.red.ink} bg={INV_TONES.red.fill} />
        </span>
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({
    MP: mp,
    options,
    preferredJack,
    people,
    lobbyIds,
    myId,
    host,
}) => {
    const ids = lobbyIds || [];
    const n = ids.length || 1;
    const ok = n >= 2 && n <= 4;
    const opts: WhitehallOptions = { ...DEFAULT_OPTIONS, ...(options || {}) };

    return (
        <div className="wh-page">
            <LobbyHero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className="wh-lobby-note">
                {!ok
                    ? n < 2
                        ? 'Whitehall Mystery needs 2 to 4 players. Waiting for someone to join.'
                        : `Whitehall Mystery is for 2 to 4 players (${n} currently in room).`
                    : host
                    ? `${n} players ready. Choose Jack or leave random, then start.`
                    : `${n} players ready. Waiting for the host to start.`}
            </p>

            {/* Jack Assignment */}
            <div className="wh-panel">
                <h3 style={{ marginBottom: 8 }}>Who plays Jack?</h3>
                <div className="wh-role-grid" role="radiogroup" aria-label="Jack player">
                    <button
                        type="button"
                        role="radio"
                        aria-checked={!preferredJack}
                        className={cx('wh-role-pick', !preferredJack && 'is-selected')}
                        disabled={!host}
                        onClick={
                            host
                                ? () => {
                                      sfx.tap();
                                      mp.setJack(null);
                                  }
                                : undefined
                        }
                    >
                        <Icon id="dice" size={18} color={WH_COLORS.house} />
                        <span>Random</span>
                    </button>
                    {ids.map(id => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={preferredJack === id}
                            className={cx('wh-role-pick', preferredJack === id && 'is-selected')}
                            disabled={!host}
                            onClick={
                                host
                                    ? () => {
                                          sfx.tap();
                                          mp.setJack(id);
                                      }
                                    : undefined
                            }
                        >
                            <PlayerAvatar p={people?.[id]} size={24} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {id === myId ? 'You' : people?.[id]?.name || 'Player'}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Optional Rules */}
            <div className="wh-panel">
                <h3 style={{ marginBottom: 8 }}>Optional rules</h3>
                <div className="wh-options-grid">
                    {OPTION_ROWS.map(row => {
                        const on = Boolean(opts[row.key]);
                        return (
                            <button
                                key={row.key}
                                type="button"
                                role="switch"
                                aria-checked={on}
                                className={cx('wh-option-card', on && 'is-on')}
                                disabled={!host}
                                onClick={
                                    host
                                        ? () => {
                                              sfx.tap();
                                              mp.setOption(row.key, !on);
                                          }
                                        : undefined
                                }
                            >
                                <span className="wh-option-meta">
                                    <span>
                                        <b>{row.title}</b>{' '}
                                        <span className="wh-option-tag">&middot; {row.tag}</span>
                                    </span>
                                    <span className="wh-muted">{row.desc}</span>
                                </span>
                                <span className="wh-toggle-pill" aria-hidden="true" />
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export class WhitehallHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            home: { icon: 'home', label: 'Lobby', view: <LobbyBody {...this.props} host={true} /> },
            clients: { icon: 'users', label: 'Players', view: mp.getPluginView('lobby', 'host-roommanagement') },
            rules: { icon: 'book', label: 'Rules', view: <WhitehallRulesView /> },
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { gameName: GAME_NAME, links });
    }
}

export class WhitehallClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            home: { icon: 'id-card', label: 'Lobby', view: <LobbyBody {...this.props} host={false} /> },
            rules: { icon: 'book', label: 'Rules', view: <WhitehallRulesView /> },
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { gameName: GAME_NAME, links });
    }
}

// ===========================================================================
// Arena (Interactive Map + Move Track + Action Dock + Roster)
// ===========================================================================

export interface WhitehallProps extends ViewPropsInterface {
    game: ViewState;
    people: People;
    myId: string;
    isHost: boolean;
}

type JackMoveMode = 'normal' | SpecialMoveType;
type InvMoveMode = 'normal' | 'smoker_move' | 'summon' | 'boat' | 'alley';

const ArenaView: React.FC<WhitehallProps> = ({ MP: mp, game, people, myId, isHost }) => {
    const isMyTurn = game.activePlayerId === myId;

    // UI-only staging state (reset automatically when game.seq changes)
    const [draftDiscoveries, setDraftDiscoveries] = React.useState<Partial<Record<Quadrant, number>>>({});
    const [stagedCircle, setStagedCircle] = React.useState<number | null>(null);
    const [stagedCrossing, setStagedCrossing] = React.useState<string | null>(null);
    const [jackMode, setJackMode] = React.useState<JackMoveMode>('normal');
    const [coachMid, setCoachMid] = React.useState<number | null>(null);
    const [invMode, setInvMode] = React.useState<InvMoveMode>('normal');
    const [summonTarget, setSummonTarget] = React.useState<InvestigatorColor | null>(null);

    React.useEffect(() => {
        setStagedCircle(null);
        setStagedCrossing(null);
        setJackMode('normal');
        setCoachMid(null);
        setInvMode('normal');
        setSummonTarget(null);
        if (game.phase !== Phase.SetupDiscoveries) {
            setDraftDiscoveries({});
        }
    }, [game.seq, game.gameId, game.phase]);

    // Compute legal Jack moves if Jack's turn
    const legalJack = React.useMemo(() => {
        if (game.phase !== Phase.JackMove || game.myRole !== 'jack' || game.jackCircle === null) {
            return null;
        }
        const revealed = new Set(game.revealedDiscoveries);
        const unvisited = new Set((game.secretDiscoveries || []).filter(c => !revealed.has(c)));
        return computeLegalJackMoves(
            game.jackCircle,
            game.moveTrack,
            game.investigatorPositions,
            game.tilesRemaining,
            unvisited
        );
    }, [game]);

    // Compute Investigator reachable crossings if InvestigatorMove
    const invReach = React.useMemo(() => {
        if (game.phase !== Phase.InvestigatorMove || !isMyTurn || !game.activeInvestigator) {
            return null;
        }
        const col = game.activeInvestigator;
        const from = game.investigatorPositions[col];
        if (!from) return null;
        const occ = new Set<string>();
        INVESTIGATOR_ORDER.forEach(c => {
            if (c !== col && game.investigatorPositions[c]) occ.add(game.investigatorPositions[c]!);
        });
        const maxSteps = invMode === 'smoker_move' ? 3 : 2;
        return {
            normal: investigatorReachableCrossings(from, occ, maxSteps),
            boat: col === 'blue' ? investigatorBoatTargets(from, occ) : [],
            alley: col === 'red' ? investigatorAlleyTargets(from, occ) : [],
            summonCrossings:
                col === 'yellow'
                    ? (CROSSING_NEIGHBORS[from] || []).filter(sid => {
                          const allOcc = new Set<string>();
                          INVESTIGATOR_ORDER.forEach(c => {
                              if (game.investigatorPositions[c]) allOcc.add(game.investigatorPositions[c]!);
                          });
                          return !allOcc.has(sid);
                      })
                    : [],
        };
    }, [game, isMyTurn, invMode]);

    // Compute Map Highlights & Smart Auto-Focus Target
    const highlights = React.useMemo<MapHighlightState>(() => {
        const interactiveCircles = new Set<number>();
        const interactiveCrossings = new Set<string>();
        let stagedCircles: number[] = [];
        let mode: MapHighlightState['mode'] = 'normal';
        let previewPath: string[] = [];
        let focusPoint: { x: number; y: number; zoom: number } | null = null;
        let focusKey = `${game.gameId}-${game.phase}-${game.round}-${game.moveTrack}-${game.activeInvestigator || ''}`;

        if (game.phase === Phase.GameOver) {
            focusPoint = { x: MAP_SIZE / 2, y: MAP_SIZE / 2, zoom: 1.0 };
        } else if (game.phase === Phase.SetupDiscoveries) {
            mode = 'setup';
            focusPoint = { x: MAP_SIZE / 2, y: MAP_SIZE / 2, zoom: 1.0 };
            if (isMyTurn) {
                QUADRANTS.forEach(q => {
                    WHITE_CIRCLES_BY_QUADRANT[q].forEach(cid => interactiveCircles.add(cid));
                });
                stagedCircles = Object.values(draftDiscoveries).filter((v): v is number => v !== undefined);
            }
        } else if (game.phase === Phase.SetupInvestigators) {
            mode = 'setup';
            focusPoint = { x: 520, y: 555, zoom: 2.0 };
            focusKey = `${game.gameId}-setup-inv`;
            if (isMyTurn) {
                const taken = new Set(
                    INVESTIGATOR_ORDER.map(c => game.investigatorPositions[c]).filter((x): x is string => Boolean(x))
                );
                STARTING_CROSSINGS.forEach(sid => {
                    if (!taken.has(sid)) interactiveCrossings.add(sid);
                });
            }
        } else if (game.phase === Phase.SetupJackStart) {
            mode = 'setup';
            focusPoint = { x: MAP_SIZE / 2, y: MAP_SIZE / 2, zoom: 1.0 };
            if (isMyTurn && game.secretDiscoveries) {
                game.secretDiscoveries.forEach(cid => interactiveCircles.add(cid));
                if (stagedCircle !== null) stagedCircles = [stagedCircle];
            }
        } else if (game.phase === Phase.ReclaimTile) {
            if (game.jackCircle !== null && CIRCLE_BY_ID[game.jackCircle]) {
                const c = CIRCLE_BY_ID[game.jackCircle];
                focusPoint = { x: c.x, y: c.y, zoom: 2.2 };
            }
        } else if (game.phase === Phase.JackMove) {
            if (game.jackCircle !== null && CIRCLE_BY_ID[game.jackCircle]) {
                const c = CIRCLE_BY_ID[game.jackCircle];
                focusPoint = { x: c.x, y: c.y, zoom: 2.35 };
            }
            if (isMyTurn && legalJack && game.jackCircle !== null) {
                mode = jackMode;
                if (jackMode === 'normal') {
                    legalJack.normal.forEach(cid => interactiveCircles.add(cid));
                    if (stagedCircle !== null) {
                        stagedCircles = [stagedCircle];
                        const blocked = new Set<string>();
                        INVESTIGATOR_ORDER.forEach(c => {
                            if (game.investigatorPositions[c]) blocked.add(game.investigatorPositions[c]!);
                        });
                        previewPath = jackStepPolyline(game.jackCircle, stagedCircle, blocked);
                    }
                } else if (jackMode === 'coach') {
                    if (coachMid === null) {
                        legalJack.coachMid.forEach(cid => interactiveCircles.add(cid));
                    } else {
                        (legalJack.coachEndByMid[coachMid] || []).forEach(cid => interactiveCircles.add(cid));
                        const p1 = jackStepPolyline(game.jackCircle, coachMid, new Set());
                        if (stagedCircle !== null) {
                            stagedCircles = [stagedCircle];
                            const p2 = jackStepPolyline(coachMid, stagedCircle, new Set());
                            previewPath = [...p1, ...p2.slice(1)];
                        } else {
                            previewPath = p1;
                        }
                    }
                } else if (jackMode === 'alley') {
                    legalJack.alley.forEach(cid => interactiveCircles.add(cid));
                    if (stagedCircle !== null) {
                        stagedCircles = [stagedCircle];
                        previewPath = [String(game.jackCircle), String(stagedCircle)];
                    }
                } else if (jackMode === 'boat') {
                    legalJack.boat.forEach(cid => interactiveCircles.add(cid));
                    if (stagedCircle !== null) {
                        stagedCircles = [stagedCircle];
                        previewPath = [String(game.jackCircle), String(stagedCircle)];
                    }
                }
            }
        } else if (game.phase === Phase.InvestigatorMove && game.activeInvestigator) {
            const pos = game.investigatorPositions[game.activeInvestigator];
            if (pos && CROSSING_BY_ID[pos]) {
                const s = CROSSING_BY_ID[pos];
                focusPoint = { x: s.x, y: s.y, zoom: 2.4 };
            }
            if (isMyTurn && invReach && pos) {
                if (invMode === 'boat') {
                    mode = 'boat';
                    invReach.boat.forEach(sid => interactiveCrossings.add(sid));
                    if (stagedCrossing) previewPath = [pos, stagedCrossing];
                } else if (invMode === 'alley') {
                    mode = 'alley';
                    invReach.alley.forEach(sid => interactiveCrossings.add(sid));
                    if (stagedCrossing) previewPath = [pos, stagedCrossing];
                } else if (invMode === 'summon') {
                    mode = 'summon';
                    if (summonTarget) {
                        invReach.summonCrossings.forEach(sid => interactiveCrossings.add(sid));
                        const fromTarget = game.investigatorPositions[summonTarget];
                        if (fromTarget && stagedCrossing) previewPath = [fromTarget, stagedCrossing];
                    }
                } else {
                    mode = 'normal';
                    invReach.normal.targets.forEach(sid => interactiveCrossings.add(sid));
                    if (stagedCrossing && invReach.normal.paths[stagedCrossing]) {
                        previewPath = invReach.normal.paths[stagedCrossing];
                    }
                }
            }
        } else if (game.phase === Phase.InvestigatorInvestigate && game.activeInvestigator) {
            const col = game.activeInvestigator;
            const pos = game.investigatorPositions[col];
            if (pos && CROSSING_BY_ID[pos]) {
                const s = CROSSING_BY_ID[pos];
                focusPoint = { x: s.x, y: s.y, zoom: 2.85 };
            }
            if (isMyTurn && pos) {
                mode = game.investigatingMode === 'clues' ? 'clues' : 'normal';
                const adj = ADJACENT_CIRCLES_OF_CROSSING[pos] || [];
                const inspectable = inspectableCirclesFor(pos, game.roundClues, game.checkedThisTurn[col]);
                // If already mid-clue-search, only remaining inspectable circles are tappable;
                // otherwise any adjacent circle is tappable (can search or arrest).
                const pool = game.investigatingMode === 'clues' ? inspectable : adj;
                pool.forEach(cid => interactiveCircles.add(cid));
                if (stagedCircle !== null) {
                    stagedCircles = [stagedCircle];
                    previewPath = [pos, String(stagedCircle)];
                }
            }
        }

        // Only auto-focus when it's your turn (or on GameOver / SetupInvestigators)
        const shouldFocus = isMyTurn || game.phase === Phase.GameOver || game.phase === Phase.SetupInvestigators;

        return {
            interactiveCircles,
            interactiveCrossings,
            stagedCircles,
            stagedCrossing,
            coachMidCircle: coachMid,
            mode,
            previewPath,
            focusPoint: shouldFocus ? focusPoint : null,
            focusKey: shouldFocus ? focusKey : '',
        };
    }, [game, isMyTurn, draftDiscoveries, stagedCircle, stagedCrossing, jackMode, coachMid, invMode, summonTarget, legalJack, invReach]);

    // Handle tapping a circle on the map (two-step safe stage & confirm)
    const handleTapCircle = (circleId: number) => {
        if (!isMyTurn) return;

        if (game.phase === Phase.SetupDiscoveries) {
            const node = CIRCLE_BY_ID[circleId];
            if (node && node.color === 'white' && node.quadrant) {
                setDraftDiscoveries(prev => ({ ...prev, [node.quadrant!]: circleId }));
            }
            return;
        }

        if (game.phase === Phase.SetupJackStart) {
            if (stagedCircle === circleId) {
                mp.chooseJackStart(circleId);
            } else {
                setStagedCircle(circleId);
            }
            return;
        }

        if (game.phase === Phase.JackMove) {
            if (jackMode === 'coach') {
                if (coachMid === null) {
                    setCoachMid(circleId);
                    setStagedCircle(null);
                } else if (stagedCircle === circleId) {
                    mp.jackMove('coach', circleId, coachMid);
                } else {
                    setStagedCircle(circleId);
                }
                return;
            }
            if (stagedCircle === circleId) {
                mp.jackMove(jackMode, circleId);
            } else {
                setStagedCircle(circleId);
            }
            return;
        }

        if (game.phase === Phase.InvestigatorInvestigate) {
            // If already mid-clue-search, tapping the staged circle a second time searches immediately
            if (game.investigatingMode === 'clues' && stagedCircle === circleId) {
                mp.lookForClues(circleId);
            } else {
                setStagedCircle(circleId);
            }
        }
    };

    // Handle tapping a crossing on the map
    const handleTapCrossing = (crossingId: string) => {
        if (!isMyTurn) return;

        if (game.phase === Phase.SetupInvestigators) {
            if (stagedCrossing === crossingId) {
                mp.placeInvestigator(crossingId);
            } else {
                setStagedCrossing(crossingId);
            }
            return;
        }

        if (game.phase === Phase.InvestigatorMove) {
            if (stagedCrossing === crossingId) {
                commitInvestigatorMove(crossingId);
            } else {
                setStagedCrossing(crossingId);
            }
        }
    };

    const commitInvestigatorMove = (crossingId: string) => {
        if (invMode === 'boat') {
            mp.useBlueBoat(crossingId);
        } else if (invMode === 'alley') {
            mp.useRedAlley(crossingId);
        } else if (invMode === 'summon' && summonTarget) {
            mp.useYellowSummon(summonTarget, crossingId);
        } else {
            mp.moveInvestigator(crossingId, invMode === 'smoker_move');
        }
    };

    // Status pill text
    const statusText = React.useMemo(() => {
        if (game.phase === Phase.GameOver) {
            return game.winner === 'jack' ? 'Jack escaped Whitehall' : 'Investigators win';
        }
        if (game.phase === Phase.SetupDiscoveries) {
            return isMyTurn ? 'Pick 4 Discovery Locations' : 'Jack is plotting locations';
        }
        if (game.phase === Phase.SetupInvestigators && game.activeInvestigator) {
            return isMyTurn
                ? `Deploy ${INV_TONES[game.activeInvestigator].label}`
                : `Deploying ${INV_TONES[game.activeInvestigator].label}`;
        }
        if (game.phase === Phase.SetupJackStart) {
            return isMyTurn ? 'Pick your starting location' : 'Jack is choosing a starting point';
        }
        if (game.phase === Phase.ReclaimTile) {
            return isMyTurn ? 'Reclaim an Alley or Boat tile' : 'Jack is reviewing tiles';
        }
        if (game.phase === Phase.JackMove) {
            return isMyTurn ? `Your move as Jack (${game.moveTrack + 1}/${MAX_MOVES})` : `Jack is moving (${game.moveTrack + 1}/${MAX_MOVES})`;
        }
        if (game.phase === Phase.InvestigatorMove && game.activeInvestigator) {
            const lbl = INV_TONES[game.activeInvestigator].label;
            return isMyTurn ? `Move ${lbl} (0-2 crossings)` : `${lbl} is patrolling`;
        }
        if (game.phase === Phase.InvestigatorInvestigate && game.activeInvestigator) {
            const lbl = INV_TONES[game.activeInvestigator].label;
            return isMyTurn ? `${lbl}: Clues or Arrest` : `${lbl} is investigating`;
        }
        return 'Whitehall Mystery';
    }, [game, isMyTurn]);

    const lastFresh = Boolean(
        game.lastAction && fresh(myId, `wh-act-${game.gameId}-${game.lastAction.id}`, 1200)
    );
    const rippleAction: ActionRecord | null = lastFresh ? game.lastAction : null;

    // -----------------------------------------------------------------------
    // Render Action Dock (Single Stable Control Bar)
    // -----------------------------------------------------------------------

    const renderDock = () => {
        if (game.phase === Phase.GameOver) {
            const jackWon = game.winner === 'jack';
            const reasonCopy =
                game.winReason === 'all_discoveries'
                    ? 'Jack reached all 4 Discovery Locations without being caught.'
                    : game.winReason === 'arrested'
                    ? `Jack was arrested at circle ${game.jackCircle}.`
                    : game.winReason === 'trapped'
                    ? 'Jack was cornered with no legal moves remaining.'
                    : 'Jack ran out of moves on turn 15 before reaching a Discovery Location.';

            return (
                <div className={cx('wh-gameover-card', jackWon ? 'is-jack-win' : 'is-inv-win')}>
                    <div className="wh-gameover-head">
                        <Icon
                            id={jackWon ? 'tophat' : 'trophy'}
                            size={28}
                            color={jackWon ? WH_COLORS.discovery : '#2a7f55'}
                        />
                        <div>
                            <h3>{jackWon ? 'Jack escapes into the fog!' : 'Investigators solve the mystery!'}</h3>
                            <p className="wh-muted">{reasonCopy}</p>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12 }}>
                        <span>
                            Jack: <PlayerInline p={people[game.jackId]} me={game.jackId === myId} size={18} />
                        </span>
                        <span className="wh-muted">|</span>
                        {(['Round 1', 'Round 2', 'Round 3'] as const).map((lbl, i) => (
                            <span
                                key={lbl}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}
                            >
                                <span
                                    style={{
                                        width: 12,
                                        height: 4,
                                        borderRadius: 2,
                                        background: ['#b92b3a', '#2a6dad', '#2a7f55'][i],
                                        display: 'inline-block',
                                    }}
                                />
                                {lbl}
                            </span>
                        ))}
                    </div>

                    {isHost && (
                        <div className="wh-dock-actions">
                            <button
                                type="button"
                                className="wh-btn primary"
                                onClick={() => {
                                    sfx.tap();
                                    mp.restartGame();
                                }}
                            >
                                Play again
                            </button>
                            <button
                                type="button"
                                className="wh-btn ghost"
                                onClick={() => {
                                    sfx.tap();
                                    mp.backToLobby();
                                }}
                            >
                                Back to lobby
                            </button>
                        </div>
                    )}
                </div>
            );
        }

        if (!isMyTurn) {
            const waiter = game.activePlayerId ? people[game.activePlayerId] : undefined;
            return (
                <div className="wh-dock">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <span>Waiting for</span>
                            <PlayerInline p={waiter} size={20} />
                            {game.activeInvestigator && <InvChip color={game.activeInvestigator} compact />}
                            <span className="wh-muted">&mdash; {statusText}</span>
                        </span>
                    </div>
                </div>
            );
        }

        // --- Jack: Setup 4 Discovery Locations ---
        if (game.phase === Phase.SetupDiscoveries) {
            const pickedList = QUADRANTS.map(q => draftDiscoveries[q]).filter((x): x is number => x !== undefined);
            const missing = 4 - pickedList.length;
            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <Icon id="discovery" size={18} color={WH_COLORS.discovery} />
                            <span>Tap 1 white circle in each quadrant (NW, NE, SW, SE).</span>
                        </span>
                    </div>
                    <div className="wh-dock-actions">
                        <button
                            type="button"
                            className="wh-btn"
                            onClick={() => {
                                sfx.tap();
                                const picks = pickBalancedDiscoveries(Date.now() ^ Math.floor(Math.random() * 99999));
                                const next: Partial<Record<Quadrant, number>> = {};
                                picks.forEach(cid => {
                                    const q = CIRCLE_BY_ID[cid]?.quadrant;
                                    if (q) next[q] = cid;
                                });
                                setDraftDiscoveries(next);
                            }}
                        >
                            <Icon id="dice" size={16} color={WH_COLORS.house} />
                            <span>Random pick</span>
                        </button>
                        <button
                            type="button"
                            className="wh-btn primary"
                            disabled={missing > 0}
                            onClick={() => {
                                sfx.tap();
                                mp.chooseDiscoveries(pickedList);
                            }}
                        >
                            {missing === 0
                                ? `Lock 4 locations (${pickedList.join(', ')})`
                                : `Pick ${missing} more quadrant${missing === 1 ? '' : 's'}`}
                        </button>
                    </div>
                </div>
            );
        }

        // --- Investigators: Deploy on yellow-bordered crossings ---
        if (game.phase === Phase.SetupInvestigators && game.activeInvestigator) {
            const col = game.activeInvestigator;
            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <InvChip color={col} />
                            <span>Tap a gold-rimmed starting crossing on the map.</span>
                        </span>
                    </div>
                    <div className="wh-dock-actions">
                        <button
                            type="button"
                            className="wh-btn primary"
                            disabled={!stagedCrossing}
                            onClick={() => {
                                if (stagedCrossing) {
                                    sfx.tap();
                                    mp.placeInvestigator(stagedCrossing);
                                }
                            }}
                        >
                            {stagedCrossing
                                ? `Deploy ${INV_TONES[col].label} here`
                                : 'Tap a starting crossing'}
                        </button>
                    </div>
                </div>
            );
        }

        // --- Jack: Choose starting Discovery Location ---
        if (game.phase === Phase.SetupJackStart && game.secretDiscoveries) {
            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <Icon id="tophat" size={18} color={WH_COLORS.jack} />
                            <span>Choose which of your 4 locations to start from (revealed publicly).</span>
                        </span>
                    </div>
                    <div className="wh-dock-actions">
                        {game.secretDiscoveries.map(cid => (
                            <button
                                key={cid}
                                type="button"
                                className={cx('wh-btn compact', stagedCircle === cid && 'is-active')}
                                onClick={() => {
                                    sfx.tap();
                                    setStagedCircle(cid);
                                }}
                            >
                                <span className="wh-num">{cid}</span>
                                <span className="wh-muted" style={{ color: stagedCircle === cid ? '#eee' : undefined }}>
                                    {QUADRANT_META[CIRCLE_BY_ID[cid].quadrant!].short}
                                </span>
                            </button>
                        ))}
                        <button
                            type="button"
                            className="wh-btn danger"
                            disabled={stagedCircle === null}
                            onClick={() => {
                                if (stagedCircle !== null) {
                                    sfx.tap();
                                    mp.chooseJackStart(stagedCircle);
                                }
                            }}
                        >
                            {stagedCircle !== null ? `Start at circle ${stagedCircle}` : 'Select a circle'}
                        </button>
                    </div>
                </div>
            );
        }

        // --- Jack: Optional Newspaper Fabrication Reclaim ---
        if (game.phase === Phase.ReclaimTile) {
            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <Icon id="tophat" size={18} color={WH_COLORS.jack} />
                            <span>Newspaper Fabrication: reclaim 1 spent Alley or Boat tile.</span>
                        </span>
                    </div>
                    <div className="wh-dock-actions">
                        {game.canReclaimTypes.map(t => (
                            <button
                                key={t}
                                type="button"
                                className="wh-btn primary"
                                onClick={() => {
                                    sfx.tap();
                                    mp.reclaimTile(t);
                                }}
                            >
                                <Icon id={t} size={16} color="#ffffff" bg={WH_COLORS.house} />
                                <span>Reclaim {SPECIAL_TONES[t].label}</span>
                            </button>
                        ))}
                        <button
                            type="button"
                            className="wh-btn ghost"
                            onClick={() => {
                                sfx.tap();
                                mp.reclaimTile('none');
                            }}
                        >
                            Skip
                        </button>
                    </div>
                </div>
            );
        }

        // --- Phase 1: Jack Moves ---
        if (game.phase === Phase.JackMove && legalJack && game.jackCircle !== null) {
            const revealed = new Set(game.revealedDiscoveries);
            const unvisited = new Set((game.secretDiscoveries || []).filter(c => !revealed.has(c)));
            const hitsDiscovery = jackMode === 'normal' && stagedCircle !== null && unvisited.has(stagedCircle);

            const switchMode = (m: JackMoveMode) => {
                sfx.tap();
                setJackMode(m);
                setCoachMid(null);
                setStagedCircle(null);
            };

            const confirmLabel =
                jackMode === 'coach'
                    ? coachMid === null
                        ? 'Tap 1st Coach circle'
                        : stagedCircle === null
                        ? `Via ${coachMid} — tap 2nd circle`
                        : `Coach ${game.jackCircle} → ${coachMid} → ${stagedCircle}`
                    : stagedCircle !== null
                    ? jackMode === 'normal'
                        ? hitsDiscovery
                            ? `Move to ${stagedCircle} (Discovery!)`
                            : `Move to circle ${stagedCircle}`
                        : `${SPECIAL_TONES[jackMode].label} to circle ${stagedCircle}`
                    : `Tap a highlighted circle`;

            const canConfirm =
                jackMode === 'coach' ? coachMid !== null && stagedCircle !== null : stagedCircle !== null;

            return (
                <div className="wh-dock is-mine">
                    <div className="wh-tile-row" role="group" aria-label="Jack movement type">
                        <button
                            type="button"
                            className={cx('wh-tile-btn', jackMode === 'normal' && 'is-selected')}
                            disabled={legalJack.normal.length === 0}
                            onClick={() => switchMode('normal')}
                        >
                            <Icon
                                id="step"
                                size={15}
                                color={jackMode === 'normal' ? '#ffffff' : WH_COLORS.ink}
                                bg={jackMode === 'normal' ? WH_COLORS.house : WH_COLORS.paper}
                            />
                            <span>Walk</span>
                        </button>
                        <button
                            type="button"
                            className={cx('wh-tile-btn', jackMode === 'coach' && 'is-selected')}
                            disabled={legalJack.coachMid.length === 0}
                            onClick={() => switchMode('coach')}
                            title={
                                game.tilesRemaining.coach === 0
                                    ? 'No Coach tiles left'
                                    : game.moveTrack + 2 > MAX_MOVES
                                    ? 'Needs 2 moves left on the track'
                                    : 'Move 2 consecutive circles (passes through Investigators)'
                            }
                        >
                            <Icon
                                id="coach"
                                size={15}
                                color={jackMode === 'coach' ? '#ffffff' : SPECIAL_TONES.coach.deep}
                                bg={jackMode === 'coach' ? WH_COLORS.house : WH_COLORS.paper}
                            />
                            <span>Coach</span>
                            <span className="wh-tile-count">{game.tilesRemaining.coach}</span>
                        </button>
                        <button
                            type="button"
                            className={cx('wh-tile-btn', jackMode === 'alley' && 'is-selected')}
                            disabled={legalJack.alley.length === 0}
                            onClick={() => switchMode('alley')}
                            title={
                                game.tilesRemaining.alley === 0
                                    ? 'No Alley tiles left'
                                    : 'Cross a bordering block of houses'
                            }
                        >
                            <Icon
                                id="alley"
                                size={15}
                                color={jackMode === 'alley' ? '#ffffff' : SPECIAL_TONES.alley.deep}
                                bg={jackMode === 'alley' ? WH_COLORS.house : WH_COLORS.paper}
                            />
                            <span>Alley</span>
                            <span className="wh-tile-count">{game.tilesRemaining.alley}</span>
                        </button>
                        <button
                            type="button"
                            className={cx('wh-tile-btn', jackMode === 'boat' && 'is-selected')}
                            disabled={legalJack.boat.length === 0}
                            onClick={() => switchMode('boat')}
                            title={
                                game.tilesRemaining.boat === 0
                                    ? 'No Boat tiles left'
                                    : CIRCLE_BY_ID[game.jackCircle]?.color !== 'blue'
                                    ? 'Only usable from a blue water circle'
                                    : 'Travel to another blue circle in this water zone'
                            }
                        >
                            <Icon
                                id="boat"
                                size={15}
                                color={jackMode === 'boat' ? '#ffffff' : SPECIAL_TONES.boat.deep}
                                bg={jackMode === 'boat' ? WH_COLORS.house : WH_COLORS.paper}
                            />
                            <span>Boat</span>
                            <span className="wh-tile-count">{game.tilesRemaining.boat}</span>
                        </button>
                    </div>

                    <div className="wh-dock-actions">
                        {jackMode === 'coach' && coachMid !== null && (
                            <button
                                type="button"
                                className="wh-btn ghost compact"
                                onClick={() => {
                                    sfx.tap();
                                    setCoachMid(null);
                                    setStagedCircle(null);
                                }}
                            >
                                Undo step 1
                            </button>
                        )}
                        <button
                            type="button"
                            className={cx('wh-btn', hitsDiscovery ? 'danger' : 'primary')}
                            disabled={!canConfirm}
                            onClick={() => {
                                if (!canConfirm || stagedCircle === null) return;
                                sfx.tap();
                                if (jackMode === 'coach' && coachMid !== null) {
                                    mp.jackMove('coach', stagedCircle, coachMid);
                                } else {
                                    mp.jackMove(jackMode, stagedCircle);
                                }
                            }}
                        >
                            {confirmLabel}
                        </button>
                    </div>
                </div>
            );
        }

        // --- Phase 2: Investigator Move ---
        if (game.phase === Phase.InvestigatorMove && game.activeInvestigator && invReach) {
            const col = game.activeInvestigator;
            const pos = game.investigatorPositions[col]!;
            const canRoll = game.options.rollUpSleeves && !game.abilityUsed[col];
            const canSmoker = game.options.smokersNose && col === 'yellow' && !game.smokerUsed;

            const steps =
                stagedCrossing && invReach.normal.paths[stagedCrossing]
                    ? invReach.normal.paths[stagedCrossing].length - 1
                    : 0;

            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <InvChip color={col} />
                            <span>
                                {invMode === 'summon'
                                    ? summonTarget
                                        ? `Tap an empty crossing next to Yellow to pull ${INV_TONES[summonTarget].label}.`
                                        : 'Choose which Investigator to summon.'
                                    : invMode === 'boat'
                                    ? 'Tap a crossing across the water (skips investigation).'
                                    : invMode === 'alley'
                                    ? 'Tap a crossing across a bordering block (skips investigation).'
                                    : invMode === 'smoker_move'
                                    ? 'Smoker active: move up to 3 crossings (skips investigation).'
                                    : 'Tap a highlighted crossing (0-2 steps) or hold position.'}
                            </span>
                        </span>
                    </div>

                    {/* Optional Abilities Row */}
                    {(canRoll || canSmoker) && (
                        <div className="wh-tile-row">
                            {canRoll && col === 'yellow' && (
                                <button
                                    type="button"
                                    className={cx('wh-tile-btn', invMode === 'summon' && 'is-selected')}
                                    disabled={invReach.summonCrossings.length === 0}
                                    onClick={() => {
                                        sfx.tap();
                                        setInvMode(invMode === 'summon' ? 'normal' : 'summon');
                                        setSummonTarget(null);
                                        setStagedCrossing(null);
                                    }}
                                >
                                    <Icon
                                        id="whistle"
                                        size={14}
                                        color={invMode === 'summon' ? '#ffffff' : INV_TONES.yellow.deep}
                                        bg={invMode === 'summon' ? WH_COLORS.house : WH_COLORS.paper}
                                    />
                                    <span>Summon Colleague</span>
                                </button>
                            )}
                            {canRoll && col === 'blue' && (
                                <button
                                    type="button"
                                    className={cx('wh-tile-btn', invMode === 'boat' && 'is-selected')}
                                    disabled={invReach.boat.length === 0}
                                    onClick={() => {
                                        sfx.tap();
                                        setInvMode(invMode === 'boat' ? 'normal' : 'boat');
                                        setStagedCrossing(null);
                                    }}
                                >
                                    <Icon
                                        id="boat"
                                        size={14}
                                        color={invMode === 'boat' ? '#ffffff' : WH_COLORS.waterDeep}
                                        bg={invMode === 'boat' ? WH_COLORS.house : WH_COLORS.paper}
                                    />
                                    <span>Thames Patrol</span>
                                </button>
                            )}
                            {canRoll && col === 'red' && (
                                <button
                                    type="button"
                                    className={cx('wh-tile-btn', invMode === 'alley' && 'is-selected')}
                                    disabled={invReach.alley.length === 0}
                                    onClick={() => {
                                        sfx.tap();
                                        setInvMode(invMode === 'alley' ? 'normal' : 'alley');
                                        setStagedCrossing(null);
                                    }}
                                >
                                    <Icon
                                        id="alley"
                                        size={14}
                                        color={invMode === 'alley' ? '#ffffff' : WH_COLORS.alley}
                                        bg={invMode === 'alley' ? WH_COLORS.house : WH_COLORS.paper}
                                    />
                                    <span>Back-Alley</span>
                                </button>
                            )}
                            {canSmoker && (
                                <button
                                    type="button"
                                    className={cx('wh-tile-btn', invMode === 'smoker_move' && 'is-selected')}
                                    onClick={() => {
                                        sfx.tap();
                                        setInvMode(invMode === 'smoker_move' ? 'normal' : 'smoker_move');
                                        setStagedCrossing(null);
                                    }}
                                >
                                    <Icon
                                        id="smoker"
                                        size={14}
                                        color={invMode === 'smoker_move' ? '#ffffff' : INV_TONES.yellow.deep}
                                        bg={invMode === 'smoker_move' ? WH_COLORS.house : WH_COLORS.paper}
                                    />
                                    <span>Smoker (+1 step)</span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* Target selector when Yellow activates Summon */}
                    {invMode === 'summon' && (
                        <div className="wh-dock-actions">
                            {(['blue', 'red'] as InvestigatorColor[]).map(tc => (
                                <button
                                    key={tc}
                                    type="button"
                                    className={cx('wh-btn compact', summonTarget === tc && 'is-active')}
                                    onClick={() => {
                                        sfx.tap();
                                        setSummonTarget(tc);
                                        setStagedCrossing(null);
                                    }}
                                >
                                    <Icon
                                        id={invIconId(tc)}
                                        size={14}
                                        color={summonTarget === tc ? '#ffffff' : INV_TONES[tc].ink}
                                        bg={summonTarget === tc ? WH_COLORS.house : INV_TONES[tc].fill}
                                    />
                                    <span>Pull {INV_TONES[tc].label}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="wh-dock-actions">
                        {(invMode === 'normal' || invMode === 'smoker_move') && (
                            <button
                                type="button"
                                className="wh-btn ghost"
                                onClick={() => {
                                    sfx.tap();
                                    mp.moveInvestigator(pos, false);
                                }}
                            >
                                Hold position
                            </button>
                        )}
                        <button
                            type="button"
                            className="wh-btn primary"
                            disabled={!stagedCrossing || (invMode === 'summon' && !summonTarget)}
                            onClick={() => {
                                if (!stagedCrossing) return;
                                sfx.tap();
                                commitInvestigatorMove(stagedCrossing);
                            }}
                        >
                            {!stagedCrossing
                                ? 'Tap a crossing'
                                : invMode === 'summon' && summonTarget
                                ? `Pull ${INV_TONES[summonTarget].label} here`
                                : invMode === 'boat'
                                ? 'Cross water here'
                                : invMode === 'alley'
                                ? 'Cut across block'
                                : steps === 0
                                ? 'Hold position'
                                : `Move ${INV_TONES[col].label} (${steps} step${steps === 1 ? '' : 's'})`}
                        </button>
                    </div>
                </div>
            );
        }

        // --- Phase 3: Investigator Investigate (Look for Clues or Execute Arrest) ---
        if (game.phase === Phase.InvestigatorInvestigate && game.activeInvestigator) {
            const col = game.activeInvestigator;
            const pos = game.investigatorPositions[col]!;
            const adj = ADJACENT_CIRCLES_OF_CROSSING[pos] || [];
            const inspectable = inspectableCirclesFor(pos, game.roundClues, game.checkedThisTurn[col]);
            const canSearchStaged = stagedCircle !== null && inspectable.indexOf(stagedCircle) !== -1;
            const canArrest = game.investigatingMode === 'none' && stagedCircle !== null;
            const canSmokerClues = game.options.smokersNose && col === 'yellow' && !game.smokerUsed;

            return (
                <div className="wh-dock is-mine">
                    <div className="wh-dock-head">
                        <span className="wh-dock-prompt">
                            <InvChip color={col} />
                            <span>
                                {game.investigatingMode === 'clues'
                                    ? 'Keep searching remaining adjacent circles, or finish.'
                                    : 'Tap an adjacent circle to search for clues or attempt an arrest.'}
                            </span>
                        </span>
                    </div>

                    {/* Quick circle pills so mobile users can also tap numbers directly in thumb reach! */}
                    <div className="wh-tile-row">
                        {adj.map(cid => {
                            const isInspectable = inspectable.indexOf(cid) !== -1;
                            const isDisabled = game.investigatingMode === 'clues' && !isInspectable;
                            const isSel = stagedCircle === cid;
                            const alreadyClued = game.roundClues.some(c => c.circleId === cid);
                            return (
                                <button
                                    key={cid}
                                    type="button"
                                    className={cx('wh-tile-btn', isSel && 'is-selected')}
                                    disabled={isDisabled}
                                    onClick={() => {
                                        sfx.tap();
                                        setStagedCircle(cid);
                                    }}
                                >
                                    <b className="wh-num">{cid}</b>
                                    {alreadyClued && (
                                        <Icon
                                            id="clue"
                                            size={13}
                                            color={isSel ? '#ffffff' : WH_COLORS.clue}
                                            bg={isSel ? WH_COLORS.house : WH_COLORS.paper}
                                        />
                                    )}
                                </button>
                            );
                        })}

                        {canSmokerClues && (
                            <button
                                type="button"
                                className="wh-tile-btn"
                                onClick={() => {
                                    sfx.tap();
                                    mp.activateSmokerClues();
                                }}
                                title="Smoker lets Yellow inspect every adjacent circle even after finding a clue"
                            >
                                <Icon id="smoker" size={14} color={INV_TONES.yellow.deep} bg={WH_COLORS.paper} />
                                <span>Unleash Smoker</span>
                            </button>
                        )}
                    </div>

                    <div className="wh-dock-actions">
                        <button
                            type="button"
                            className="wh-btn primary"
                            disabled={!canSearchStaged}
                            onClick={() => {
                                if (stagedCircle !== null) {
                                    sfx.tap();
                                    mp.lookForClues(stagedCircle);
                                }
                            }}
                        >
                            <Icon id="clue" size={15} color="#ffffff" bg={WH_COLORS.house} />
                            <span>
                                {stagedCircle !== null
                                    ? canSearchStaged
                                        ? `Search ${stagedCircle} for clues`
                                        : `${stagedCircle} already checked`
                                    : 'Search for clues'}
                            </span>
                        </button>

                        {game.investigatingMode === 'none' && (
                            <button
                                type="button"
                                className="wh-btn danger"
                                disabled={!canArrest}
                                onClick={() => {
                                    if (stagedCircle !== null) {
                                        sfx.tap();
                                        mp.executeArrest(stagedCircle);
                                    }
                                }}
                            >
                                <Icon id="arrest" size={15} color="#ffffff" bg={WH_COLORS.discovery} />
                                <span>{stagedCircle !== null ? `Arrest at ${stagedCircle}` : 'Execute arrest'}</span>
                            </button>
                        )}

                        <button
                            type="button"
                            className="wh-btn ghost compact"
                            onClick={() => {
                                sfx.tap();
                                mp.passInvestigate();
                            }}
                        >
                            {game.investigatingMode === 'clues' ? 'Done' : 'Skip'}
                        </button>
                    </div>
                </div>
            );
        }

        return null;
    };

    // Desktop Sidebar Roster
    const renderRoster = () => (
        <div className="wh-panel wh-desktop-only">
            <h3 style={{ marginBottom: 8 }}>Case roster</h3>
            <div className="wh-roster">
                <div className={cx('wh-seat', game.phase === Phase.JackMove && 'is-active')}>
                    <span className="wh-seat-left">
                        <PlayerAvatar p={people[game.jackId]} size={24} />
                        <span style={{ fontWeight: 700 }}>
                            {game.jackId === myId ? 'You' : people[game.jackId]?.name || 'Jack'}
                        </span>
                    </span>
                    <span className="wh-role-badge c-jack">
                        <Icon id="tophat" size={13} color="#ffffff" bg={WH_COLORS.jack} />
                        Jack
                    </span>
                </div>
                {INVESTIGATOR_ORDER.map(col => {
                    const owner = game.investigatorOwners[col];
                    const active = game.activeInvestigator === col;
                    return (
                        <div key={col} className={cx('wh-seat', active && 'is-active')}>
                            <span className="wh-seat-left">
                                <PlayerAvatar p={people[owner]} size={24} />
                                <span style={{ fontWeight: 600 }}>
                                    {owner === myId ? 'You' : people[owner]?.name || 'Investigator'}
                                </span>
                            </span>
                            <InvChip color={col} />
                        </div>
                    );
                })}
            </div>
        </div>
    );

    return (
        <div className="wh-root wh-arena-wrap">
            <div className="wh-arena">
                {/* Main Map Column */}
                <div className="wh-map-col">
                    <MoveTrackBar
                        round={game.round}
                        moveTrack={game.moveTrack}
                        revealedCount={game.revealedDiscoveries.length}
                        trackTiles={game.trackTiles}
                        tilesRemaining={game.tilesRemaining}
                    />
                    <WhitehallMap
                        game={game}
                        highlights={highlights}
                        isMyTurn={isMyTurn}
                        statusText={statusText}
                        rippleAction={rippleAction}
                        draftDiscoveries={draftDiscoveries}
                        onTapCircle={handleTapCircle}
                        onTapCrossing={handleTapCrossing}
                    />
                </div>

                {/* Right Sidebar on Desktop / Compact Bottom Dock on Mobile */}
                <div className="wh-side-col">
                    <Ticker
                        key={game.lastAction ? `${game.gameId}-${game.lastAction.id}` : 'empty'}
                        action={game.lastAction}
                        people={people}
                        myId={myId}
                        isFresh={lastFresh}
                    />
                    {renderDock()}
                    {renderRoster()}
                </div>
            </div>
        </div>
    );
};

// ===========================================================================
// Case File Tab (Move Sheet, Special Tiles, Clues, Full Log)
// ===========================================================================

const CaseFileView: React.FC<WhitehallProps> = ({ game, people, myId }) => (
    <div className="wh-page">
        <div className="wh-panel">
            <h3>Players &amp; roles</h3>
            <div className="wh-roster" style={{ marginTop: 8 }}>
                <div className="wh-seat">
                    <span className="wh-seat-left">
                        <PlayerAvatar p={people[game.jackId]} size={26} />
                        <b>{game.jackId === myId ? 'You' : people[game.jackId]?.name || 'Jack'}</b>
                    </span>
                    <span className="wh-role-badge c-jack">
                        <Icon id="tophat" size={13} color="#ffffff" bg={WH_COLORS.jack} />
                        Jack
                    </span>
                </div>
                {INVESTIGATOR_ORDER.map(col => {
                    const owner = game.investigatorOwners[col];
                    const meta = INVESTIGATOR_META[col];
                    return (
                        <div key={col} className="wh-seat">
                            <span className="wh-seat-left">
                                <PlayerAvatar p={people[owner]} size={26} />
                                <span>
                                    <b>{owner === myId ? 'You' : people[owner]?.name || 'Investigator'}</b>
                                    <span className="wh-muted"> &middot; {meta.name}</span>
                                </span>
                            </span>
                            <InvChip color={col} />
                        </div>
                    );
                })}
            </div>
        </div>

        {/* Special Movement Tile Supply */}
        <div className="wh-panel">
            <h3>Jack&apos;s Special Movement supply</h3>
            <div className="wh-tile-row" style={{ marginTop: 8 }}>
                {(['coach', 'alley', 'boat'] as SpecialMoveType[]).map(t => (
                    <span key={t} className="wh-tile-btn" style={{ cursor: 'default' }}>
                        <Icon id={t} size={16} color={SPECIAL_TONES[t].deep} bg={WH_COLORS.paper} />
                        <span>{SPECIAL_TONES[t].label}</span>
                        <span className="wh-tile-count">{game.tilesRemaining[t]} / 2</span>
                    </span>
                ))}
            </div>
            {game.trackTiles.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span className="wh-muted">Used this round:</span>
                    {game.trackTiles.map((t, i) => (
                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <SpecialTilePill type={t.type} />
                            <span className="wh-muted wh-num">#{t.turns.join('-')}</span>
                        </span>
                    ))}
                </div>
            )}
        </div>

        {/* Secret Move Sheet (Jack only during game, everyone at GameOver) */}
        {game.secretDiscoveries && (
            <div className="wh-panel">
                <h3>{game.phase === Phase.GameOver ? "Jack's full move sheet" : 'Your secret move sheet'}</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
                    <span className="wh-muted">Discovery Locations:</span>
                    {game.secretDiscoveries.map(cid => {
                        const done = game.revealedDiscoveries.indexOf(cid) !== -1;
                        return (
                            <span
                                key={cid}
                                className="wh-role-badge"
                                style={{
                                    background: done ? WH_COLORS.discovery : WH_COLORS.discoverySoft,
                                    color: done ? '#ffffff' : WH_COLORS.discovery,
                                }}
                            >
                                <Icon id="discovery" size={12} color={done ? '#ffffff' : WH_COLORS.discovery} />
                                <span className="wh-num">{cid}</span>
                                <span>({QUADRANT_META[CIRCLE_BY_ID[cid].quadrant!].short})</span>
                            </span>
                        );
                    })}
                </div>

                {game.currentRoundSteps && game.currentRoundSteps.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                        <p className="wh-muted" style={{ marginBottom: 6 }}>
                            Round {game.round} trail:
                        </p>
                        <div className="wh-sheet-grid">
                            {game.currentRoundSteps.map((cid, idx) => (
                                <div
                                    key={idx}
                                    className={cx(
                                        'wh-sheet-cell',
                                        game.secretDiscoveries!.indexOf(cid) !== -1 && 'is-disc'
                                    )}
                                >
                                    <small>{idx === 0 ? 'Start' : `M${idx}`}</small>
                                    <b>{cid}</b>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )}

        {/* Active Round Clues */}
        <div className="wh-panel">
            <h3>Clues found this round ({game.roundClues.length})</h3>
            {game.roundClues.length === 0 ? (
                <p className="wh-muted" style={{ marginTop: 6 }}>
                    No clues found yet in Round {game.round}.
                </p>
            ) : (
                <div className="wh-tile-row" style={{ marginTop: 8 }}>
                    {game.roundClues.map(c => (
                        <span
                            key={c.circleId}
                            className="wh-role-badge"
                            style={{ background: WH_COLORS.clueSoft, color: INV_TONES.yellow.ink, padding: '4px 10px' }}
                        >
                            <Icon id="clue" size={13} color={WH_COLORS.clue} bg={WH_COLORS.clueSoft} />
                            <b className="wh-num">{c.circleId}</b>
                            <span style={{ opacity: 0.75 }}>(turn {c.foundOnTurn})</span>
                        </span>
                    ))}
                </div>
            )}
        </div>

        {/* Full Chronological Log */}
        <div className="wh-panel">
            <h3>Investigation log</h3>
            <div className="wh-log-list" style={{ marginTop: 8 }}>
                {[...game.log].reverse().map(entry => (
                    <div key={entry.id} className="wh-log-row">
                        <ActionSentence action={entry} people={people} myId={myId} />
                        <span className="wh-log-meta">
                            R{entry.round} &middot; M{entry.turn}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    </div>
);

// ===========================================================================
// Settings Tab
// ===========================================================================

const SettingsView: React.FC<{ isHost: boolean; MP: any }> = ({ isHost, MP: mp }) => (
    <div className="wh-page">
        <div className="wh-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
                <h3>Sound effects</h3>
                <p className="wh-muted">Synthesized footsteps, clue chimes, and turn cues.</p>
            </div>
            <MuteToggle synth={synth} />
        </div>
        {isHost && (
            <div className="wh-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3>Host controls</h3>
                <div className="wh-dock-actions">
                    <button
                        type="button"
                        className="wh-btn primary"
                        onClick={() => {
                            sfx.tap();
                            mp.restartGame();
                        }}
                    >
                        Restart game
                    </button>
                    <button
                        type="button"
                        className="wh-btn ghost"
                        onClick={() => {
                            sfx.tap();
                            mp.backToLobby();
                        }}
                    >
                        Back to lobby
                    </button>
                </div>
            </div>
        )}
    </div>
);

// ===========================================================================
// Main Shell Container (drives sound cues from prop diffs)
// ===========================================================================

export class WhitehallMainPage extends React.Component<WhitehallProps, {}> {
    private turnTimer: any = null;

    public componentDidUpdate(prevProps: WhitehallProps) {
        const prevAct = prevProps.game?.lastAction;
        const curAct = this.props.game?.lastAction;

        if (curAct && (!prevAct || curAct.id !== prevAct.id)) {
            this.playActionSound(curAct);
        }

        const wasMyTurn = prevProps.game?.activePlayerId === prevProps.myId;
        const isMyTurn = this.props.game?.activePlayerId === this.props.myId;
        const turnChanged =
            isMyTurn &&
            (!wasMyTurn ||
                prevProps.game?.phase !== this.props.game?.phase ||
                prevProps.game?.activeInvestigator !== this.props.game?.activeInvestigator);

        if (turnChanged && this.props.game?.phase !== Phase.GameOver) {
            if (this.turnTimer) clearTimeout(this.turnTimer);
            this.turnTimer = setTimeout(() => {
                sfx.turn();
                this.turnTimer = null;
            }, 340);
        }
    }

    public componentWillUnmount() {
        if (this.turnTimer) {
            clearTimeout(this.turnTimer);
            this.turnTimer = null;
        }
    }

    private playActionSound(act: ActionRecord) {
        const { game } = this.props;
        switch (act.kind) {
            case 'jack_move':
                if (act.moveType === 'coach') sfx.coach();
                else if (act.moveType === 'alley') sfx.alley();
                else if (act.moveType === 'boat') sfx.boat();
                else if (act.moveType === 'hidden') sfx.mystery();
                else sfx.step(1);
                break;
            case 'investigator_move':
                sfx.step(act.stepsMoved || 1);
                break;
            case 'investigator_ability':
                sfx.ability();
                break;
            case 'clue_found':
                sfx.clueFound();
                break;
            case 'clue_miss':
                sfx.clueMiss();
                break;
            case 'arrest_miss':
                sfx.arrestMiss();
                break;
            case 'discovery_revealed':
            case 'jack_started':
                if (game.phase === Phase.GameOver) {
                    if (game.myRole === 'jack') sfx.victory();
                    else sfx.defeat();
                } else {
                    sfx.discovery();
                }
                break;
            case 'arrest_success':
            case 'jack_trapped':
            case 'jack_out_of_moves':
                if (game.myRole === 'investigator') sfx.victory();
                else sfx.defeat();
                break;
            default:
                break;
        }
    }

    public render() {
        const { MP: mp, game, myId, isHost } = this.props;
        const isMyTurn = game.activePlayerId === myId && game.phase !== Phase.GameOver;

        const links = {
            home: { icon: 'map', label: 'Map', view: <ArenaView {...this.props} /> },
            casefile: { icon: 'clipboard-list', label: 'Case File', view: <CaseFileView {...this.props} /> },
            rules: { icon: 'book', label: 'Rules', view: <WhitehallRulesView /> },
            settings: { icon: 'cogs', label: 'Settings', view: <SettingsView isHost={isHost} MP={mp} /> },
        };

        const topBarContent = (
            <span className="wh-topbar">
                <span className={cx('wh-topbar-pill', game.myRole === 'jack' ? 'role-jack' : 'role-inv')}>
                    <Icon
                        id={game.myRole === 'jack' ? 'tophat' : 'inv_blue'}
                        size={13}
                        color="#ffffff"
                        bg={game.myRole === 'jack' ? WH_COLORS.discovery : WH_COLORS.house}
                    />
                    <span>{game.myRole === 'jack' ? 'Jack' : 'Investigator'}</span>
                </span>
                <span className="wh-num">
                    R{game.round} &middot; M{game.moveTrack}/{MAX_MOVES}
                </span>
                <MuteToggle synth={synth} />
            </span>
        );

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            links,
            gameName: GAME_NAME,
            topBarContent,
            roomClassName: isMyTurn ? 'attention-bg' : '',
        });
    }
}
