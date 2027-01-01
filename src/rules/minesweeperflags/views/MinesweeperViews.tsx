/**
 * MinesweeperViews.tsx — Lobby, Table, Game Over + Post-Game Stats, Log, Settings,
 * and Main Page wrapper for Minesweeper Flags.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    BOARD_PRESETS,
    BoardEl,
    BoardPreset,
    cellCoord,
    MinesweeperFlagsGameStatus,
    MinesweeperViewState
} from '../minesweeper';
import { MF_PALETTE, pastelTone, seatFlagIcon } from '../MinesweeperAssets';
import sfx, { synth } from '../MinesweeperSound';
import {
    cx,
    Icon,
    MinefieldBoard,
    MoveLine,
    MoveTicker,
    PostGameStatsCard,
    ScoreHeader
} from './MinesweeperBits';
import { MinesweeperRulesView } from './MinesweeperRules';

const GAME_NAME = 'Minesweeper Flags';

const SAFE_TAP_KEY = 'mf_safe_tap_v1';
const ASSIST_KEY = 'mf_assist_v1';

function readBoolPref(key: string, fallback: boolean): boolean {
    try {
        if (typeof localStorage === 'undefined') return fallback;
        const v = localStorage.getItem(key);
        if (v === '1') return true;
        if (v === '0') return false;
    } catch (_e) { /* storage blocked */ }
    return fallback;
}

function writeBoolPref(key: string, value: boolean) {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(key, value ? '1' : '0');
        }
    } catch (_e) { /* storage blocked */ }
}

function defaultSafeTap(): boolean {
    const coarse = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 640);
    return readBoolPref(SAFE_TAP_KEY, coarse);
}

// ===========================================================================
// Lobby
// ===========================================================================

export interface LobbyProps extends ViewPropsInterface {
    preset: BoardPreset;
    bombEnabled: boolean;
    playerCount?: number;
}

const LobbyHero: React.FC = () => {
    const t0 = pastelTone('#3b82f6');
    const t1 = pastelTone('#d94b5a');
    return (
        <div className="mf-hero" aria-hidden="true">
            <div className="mf-hero-grid">
                <span className="mf-hero-cell num-1">1</span>
                <span className="mf-hero-cell flag" style={{ background: t0.fill, borderColor: t0.border }}>
                    <Icon id="flag_pennant" size={26} color={t0.ink} bg={t0.fill} />
                </span>
                <span className="mf-hero-cell num-2">2</span>

                <span className="mf-hero-cell num-2">2</span>
                <span className="mf-hero-cell mine" style={{ background: MF_PALETTE.mineFill, borderColor: '#eab0aa' }}>
                    <Icon id="mine" size={28} color={MF_PALETTE.mineInk} bg={MF_PALETTE.mineFill} />
                </span>
                <span className="mf-hero-cell num-1">1</span>

                <span className="mf-hero-cell hidden" />
                <span className="mf-hero-cell num-3">3</span>
                <span className="mf-hero-cell flag" style={{ background: t1.fill, borderColor: t1.border }}>
                    <Icon id="flag_swallowtail" size={26} color={t1.ink} bg={t1.fill} />
                </span>
            </div>
            <div className="mf-hero-copy">
                <h2>Minesweeper Flags</h2>
                <p className="mf-muted">Head-to-head mine hunting duel. Find the majority of mines to win.</p>
            </div>
        </div>
    );
};

const PresetPicker: React.FC<{
    preset: BoardPreset;
    onPick?: (p: BoardPreset) => void;
}> = ({ preset, onPick }) => (
    <div className="mf-panel mf-options">
        <h3>Board size</h3>
        <div className="mf-preset-grid" role="radiogroup" aria-label="Board size">
            {([BoardPreset.Compact, BoardPreset.Classic, BoardPreset.Grand] as BoardPreset[]).map((p) => {
                const spec = BOARD_PRESETS[p];
                const active = p === preset;
                return (
                    <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={cx('mf-option-card', active && 'on')}
                        disabled={!onPick}
                        onClick={onPick ? () => { sfx.tap(); onPick(p); } : undefined}
                    >
                        <div className="mf-option-head">
                            <b>{spec.name}</b>
                            <span className="mf-option-dims">{spec.width}×{spec.height}</span>
                        </div>
                        <small>{spec.mines} mines &middot; first to {Math.floor(spec.mines / 2) + 1}</small>
                        {active && (
                            <span className="mf-option-tick" aria-hidden="true">
                                <Icon id="check" size={11} color="#ffffff" />
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    </div>
);

const BombOption: React.FC<{
    enabled: boolean;
    onToggle?: (next: boolean) => void;
}> = ({ enabled, onToggle }) => (
    <div className="mf-panel mf-options">
        <h3>Match rules</h3>
        <button
            type="button"
            role="switch"
            aria-checked={enabled}
            className={cx('mf-toggle-card', enabled && 'on')}
            disabled={!onToggle}
            onClick={onToggle ? () => { sfx.tap(); onToggle(!enabled); } : undefined}
        >
            <span className="mf-toggle-icon" style={{ background: enabled ? '#fff1d9' : MF_PALETTE.soft }}>
                <Icon id="bomb" size={22} color={enabled ? '#8f4700' : MF_PALETTE.muted} bg={enabled ? '#fff1d9' : MF_PALETTE.soft} />
            </span>
            <span className="mf-toggle-copy">
                <b>5×5 Trailing Bomb</b>
                <small>
                    {enabled
                        ? 'Enabled: once per match, a trailing player can clear a 5×5 blast area.'
                        : 'Off: classic pure deduction duel with no power-ups.'}
                </small>
            </span>
            <span className={cx('mf-switch-pill', enabled && 'on')} aria-hidden="true">
                <i />
            </span>
        </button>
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({ MP: mp, preset, bombEnabled, playerCount, host }) => {
    const n = playerCount || 1;
    const ready = n === 2;
    return (
        <div className="mf-page mf-lobby">
            <LobbyHero />
            <div className="mf-panel mf-lobby-card">
                {mp.getPluginView('lobby', 'SetNameWithLobby')}
                <p className={cx('mf-lobby-note', ready && 'ready')}>
                    {n < 2
                        ? 'Minesweeper Flags is a 2-player duel. Waiting for one more player to join.'
                        : n > 2
                            ? `Minesweeper Flags is strictly for 2 players (${n} currently in room).`
                            : host
                                ? '2 players ready. Choose your board size and start when set.'
                                : '2 players ready. Waiting for the host to start.'}
                </p>
            </div>
            <PresetPicker
                preset={preset || BoardPreset.Classic}
                onPick={host ? (p) => mp.setPreset(p) : undefined}
            />
            <BombOption
                enabled={!!bombEnabled}
                onToggle={host ? (next) => mp.setBombEnabled(next) : undefined}
            />
        </div>
    );
};

export class MinesweeperHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <MinesweeperRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': GAME_NAME,
            'links': links
        });
    }
}

export class MinesweeperClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <MinesweeperRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': GAME_NAME,
            'links': links
        });
    }
}

// ===========================================================================
// Active Game Table
// ===========================================================================

export interface MinesweeperMainProps extends ViewPropsInterface {
    game: MinesweeperViewState;
    people: People;
    myId: string;
    isHost: boolean;
}

interface TableState {
    aimed: [number, number] | null;
    clueFocus: [number, number] | null;
    bombArmed: boolean;
    zoom: number;
}

interface TableExtraProps extends MinesweeperMainProps {
    safeTapMode: boolean;
    assistEnabled: boolean;
    onToggleSafeTap: () => void;
    onToggleAssist: () => void;
}

const ZOOM_STEPS = [1, 1.45, 1.9];

function summarizeClueFocus(game: MinesweeperViewState, focus: [number, number]): string | null {
    const [r, c] = focus;
    if (r < 0 || r >= game.height || c < 0 || c >= game.width) return null;
    const el = game.board[r][c].el;
    if (el < BoardEl.Empty_1 || el > BoardEl.Empty_8) return null;
    let flagged = 0;
    let hidden = 0;
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= game.height || nc < 0 || nc >= game.width) continue;
            const nel = game.board[nr][nc].el;
            if (nel === BoardEl.Mine) flagged += 1;
            else if (nel === BoardEl.Unknown) hidden += 1;
        }
    }
    const left = Math.max(0, (el as number) - flagged);
    if (left === 0) {
        return `${cellCoord(r, c)} (${el}): all ${el} flagged · remaining ${hidden} safe`;
    }
    return `${cellCoord(r, c)} (${el}): ${flagged} flagged · ${left} ${left === 1 ? 'mine' : 'mines'} in ${hidden} hidden`;
}

export class MinesweeperTable extends React.Component<TableExtraProps, TableState> {
    constructor(props: TableExtraProps) {
        super(props);
        this.state = {
            aimed: null,
            clueFocus: null,
            bombArmed: false,
            zoom: 1
        };
    }

    public componentDidUpdate(prev: TableExtraProps) {
        if (prev.game.gameId !== this.props.game.gameId) {
            this.setState({ aimed: null, clueFocus: null, bombArmed: false, zoom: 1 });
            return;
        }
        if (prev.game.seq !== this.props.game.seq) {
            this.setState({ aimed: null, bombArmed: false });
        }
    }

    private isMyTurn(): boolean {
        const g = this.props.game;
        return g.status === MinesweeperFlagsGameStatus.Playing && g.currentPlayerId === this.props.myId;
    }

    private commitMove(row: number, col: number) {
        if (!this.isMyTurn()) return;
        if (this.state.bombArmed) {
            this.props.MP.useBomb(row, col);
        } else {
            this.props.MP.make_move(row, col);
        }
        this.setState({ aimed: null, bombArmed: false });
    }

    private stepZoom(dir: -1 | 0 | 1) {
        sfx.tap();
        if (dir === 0) {
            this.setState({ zoom: 1 });
            return;
        }
        const cur = this.state.zoom;
        if (dir > 0) {
            const next = ZOOM_STEPS.find(z => z > cur + 0.05) || ZOOM_STEPS[ZOOM_STEPS.length - 1];
            this.setState({ zoom: next });
        } else {
            const rev = [...ZOOM_STEPS].reverse();
            const next = rev.find(z => z < cur - 0.05) || ZOOM_STEPS[0];
            this.setState({ zoom: next });
        }
    }

    public render() {
        const { game, people, myId, safeTapMode, assistEnabled, onToggleSafeTap, onToggleAssist } = this.props;
        const { aimed, clueFocus, bombArmed, zoom } = this.state;
        const myTurn = this.isMyTurn();
        const myStats = game.myIndex >= 0 ? game.stats[game.myIndex] : null;
        const myStreak = myStats ? myStats.currentStreak : 0;
        const activePerson = game.currentPlayerId ? people[game.currentPlayerId] : undefined;
        const clueText = clueFocus ? summarizeClueFocus(game, clueFocus) : null;
        const canBomb = myTurn && game.canUseBomb;

        return (
            <div className="mf-page mf-table">
                <div className="mf-layout">
                    <div className="mf-field-col">
                        <div className="mf-mobile-header">
                            <ScoreHeader game={game} people={people} myId={myId} />
                        </div>

                        <div className="mf-board-card mf-panel">
                            <MinefieldBoard
                                game={game}
                                people={people}
                                myId={myId}
                                interactive={myTurn}
                                safeTapMode={safeTapMode}
                                bombArmed={bombArmed && canBomb}
                                assistEnabled={assistEnabled}
                                showUnfoundMines={false}
                                zoom={zoom}
                                onZoomChange={(z) => this.setState({ zoom: z })}
                                aimed={myTurn ? aimed : null}
                                clueFocus={clueFocus}
                                onAim={(cell) => this.setState({ aimed: cell })}
                                onClueFocus={(cell) => this.setState({ clueFocus: cell })}
                                onCommitMove={(r, c) => this.commitMove(r, c)}
                            />

                            {clueText && (
                                <div className="mf-clue-banner">
                                    <span>{clueText}</span>
                                    <button
                                        type="button"
                                        className="mf-icon-close"
                                        aria-label="Clear highlight"
                                        onClick={() => { sfx.tap(); this.setState({ clueFocus: null }); }}
                                    >
                                        <Icon id="cross" size={12} color={MF_PALETTE.muted} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="mf-side-col">
                        <div className="mf-desktop-header">
                            <ScoreHeader game={game} people={people} myId={myId} />
                        </div>

                        <MoveTicker game={game} people={people} myId={myId} />

                        {/* Stable Thumb-Reach Action Bar */}
                        <div className={cx('mf-panel mf-action-bar', myTurn && 'is-mine', bombArmed && 'is-bomb')}>
                            {myTurn && aimed ? (
                                <div className="mf-confirm-row">
                                    <button
                                        type="button"
                                        className={cx('mf-btn grow', bombArmed ? 'amber' : 'primary')}
                                        onClick={() => this.commitMove(aimed[0], aimed[1])}
                                    >
                                        <Icon
                                            id={bombArmed ? 'bomb' : 'target'}
                                            size={18}
                                            color="#ffffff"
                                            bg={bombArmed ? '#b86200' : MF_PALETTE.house}
                                        />
                                        <span>
                                            {bombArmed
                                                ? `Drop 5×5 bomb at ${cellCoord(aimed[0], aimed[1])}`
                                                : `Reveal ${cellCoord(aimed[0], aimed[1])}`}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="mf-btn round ghost"
                                        aria-label="Cancel selection"
                                        onClick={() => { sfx.tap(); this.setState({ aimed: null }); }}
                                    >
                                        <Icon id="cross" size={15} color={MF_PALETTE.ink} />
                                    </button>
                                </div>
                            ) : myTurn ? (
                                <div className="mf-turn-cue">
                                    <div className="mf-turn-copy">
                                        <b>
                                            {bombArmed ? 'Aim 5×5 bomb' : (myStreak >= 1 ? 'Your turn — keep hunting!' : 'Your turn')}
                                        </b>
                                        <span>
                                            {bombArmed
                                                ? 'Tap any hidden tile to preview the 5×5 blast zone.'
                                                : safeTapMode
                                                    ? 'Tap a tile to aim, then tap again or press Reveal.'
                                                    : 'Tap any hidden tile to reveal immediately.'}
                                        </span>
                                    </div>
                                    {canBomb && (
                                        <button
                                            type="button"
                                            className={cx('mf-btn small', bombArmed ? 'amber' : 'tint')}
                                            aria-pressed={bombArmed}
                                            onClick={() => {
                                                sfx.tap();
                                                this.setState({ bombArmed: !bombArmed, aimed: null });
                                            }}
                                        >
                                            <Icon
                                                id="bomb"
                                                size={16}
                                                color={bombArmed ? '#ffffff' : '#8f4700'}
                                                bg={bombArmed ? '#b86200' : '#fff3e0'}
                                            />
                                            <span>{bombArmed ? 'Cancel bomb' : '5×5 Bomb'}</span>
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="mf-waiting-cue">
                                    <PlayerInline p={activePerson} size={22} />
                                    <span>is choosing a tile</span>
                                    <span className="mf-dots" aria-hidden="true"><i /><i /><i /></span>
                                </div>
                            )}
                        </div>

                        {/* Ergonomic Controls Strip (Zoom, Safe/Quick Tap, Assist) */}
                        <div className="mf-controls-strip">
                            <div className="mf-zoom-group" role="group" aria-label="Board zoom">
                                <button
                                    type="button"
                                    className="mf-tool-btn"
                                    disabled={zoom <= 1.01}
                                    aria-label="Zoom out"
                                    onClick={() => this.stepZoom(-1)}
                                >
                                    <Icon id="zoom_out" size={17} color={MF_PALETTE.ink} bg={MF_PALETTE.panel} />
                                </button>
                                <button
                                    type="button"
                                    className={cx('mf-tool-btn label-btn', zoom <= 1.01 && 'on')}
                                    aria-label="Fit board to screen"
                                    onClick={() => this.stepZoom(0)}
                                >
                                    <span>{zoom <= 1.01 ? 'Fit' : `${zoom.toFixed(1)}×`}</span>
                                </button>
                                <button
                                    type="button"
                                    className="mf-tool-btn"
                                    disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1] - 0.05}
                                    aria-label="Zoom in"
                                    onClick={() => this.stepZoom(1)}
                                >
                                    <Icon id="zoom_in" size={17} color={MF_PALETTE.ink} bg={MF_PALETTE.panel} />
                                </button>
                            </div>

                            <button
                                type="button"
                                className={cx('mf-tool-pill', safeTapMode && 'on')}
                                aria-pressed={safeTapMode}
                                onClick={() => {
                                    sfx.tap();
                                    this.setState({ aimed: null });
                                    onToggleSafeTap();
                                }}
                                title={safeTapMode ? 'Safe tap: tap once to aim, again to reveal' : 'Quick tap: single tap reveals immediately'}
                            >
                                <Icon
                                    id={safeTapMode ? 'target' : 'quick'}
                                    size={16}
                                    color={safeTapMode ? '#ffffff' : MF_PALETTE.ink}
                                    bg={safeTapMode ? MF_PALETTE.house : MF_PALETTE.panel}
                                />
                                <span>{safeTapMode ? 'Safe tap' : 'Quick tap'}</span>
                            </button>

                            <button
                                type="button"
                                className={cx('mf-tool-pill', assistEnabled && 'on')}
                                aria-pressed={assistEnabled}
                                onClick={() => {
                                    sfx.tap();
                                    onToggleAssist();
                                }}
                                title="Mark hidden tiles adjacent to satisfied numbers as known safe"
                            >
                                <Icon
                                    id="assist"
                                    size={16}
                                    color={assistEnabled ? '#ffffff' : MF_PALETTE.ink}
                                    bg={assistEnabled ? MF_PALETTE.house : MF_PALETTE.panel}
                                />
                                <span>Assist</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }
}

// ===========================================================================
// Post-Game View (Board Reveal + Full Head-to-Head Match Stats)
// ===========================================================================

export const MinesweeperGameOverView: React.FC<MinesweeperMainProps> = ({ game, people, myId, isHost, MP: mp }) => {
    const [showUnfound, setShowUnfound] = React.useState(true);
    const [zoom, setZoom] = React.useState(1);
    const [clueFocus, setClueFocus] = React.useState<[number, number] | null>(null);

    const winnerIdx = game.winner >= 0 ? game.winner : (game.scores[0] >= game.scores[1] ? 0 : 1);
    const winnerId = game.playerIds[winnerIdx];
    const winnerPerson = people[winnerId];
    const winnerTone = pastelTone(winnerPerson ? winnerPerson.accent : MF_PALETTE.house);
    const iWon = winnerId === myId;
    const margin = Math.abs(game.scores[0] - game.scores[1]);
    const unfoundCount = game.unfoundMines ? game.unfoundMines.length : 0;

    return (
        <div className="mf-page mf-over">
            <div
                className="mf-panel mf-victory-banner"
                style={{ '--acc': winnerTone.accent, '--fill': winnerTone.fill, '--ink': winnerTone.ink } as React.CSSProperties}
            >
                <div className="mf-victory-badge">
                    <Icon id="trophy" size={30} color={winnerTone.ink} bg={winnerTone.fill} />
                </div>
                <div className="mf-victory-copy">
                    <h2>{iWon ? 'Victory!' : `${winnerPerson ? winnerPerson.name : 'Opponent'} wins`}</h2>
                    <div className="mf-victory-who">
                        <PlayerAvatar p={winnerPerson} size={24} />
                        <span>
                            {iWon ? 'You' : (winnerPerson ? winnerPerson.name : 'Winner')} captured <b>{game.scores[winnerIdx]}</b> flags (won by {margin})
                        </span>
                    </div>
                </div>
                <div className="mf-victory-score">
                    <b>{game.scores[0]}</b>
                    <span>&ndash;</span>
                    <b>{game.scores[1]}</b>
                </div>
                {isHost ? (
                    <div className="mf-btns">
                        <button type="button" className="mf-btn primary" onClick={() => mp.restartGame()}>
                            Play again
                        </button>
                        <button type="button" className="mf-btn ghost" onClick={() => mp.backToLobby()}>
                            Back to lobby
                        </button>
                    </div>
                ) : (
                    <p className="mf-muted">Waiting for the host to start a rematch.</p>
                )}
            </div>

            <div className="mf-over-cols">
                <div className="mf-over-board">
                    <div className="mf-panel mf-board-card">
                        <div className="mf-over-board-head">
                            <h3>Final minefield</h3>
                            <div className="mf-over-board-controls">
                                <button
                                    type="button"
                                    className={cx('mf-tool-pill compact', showUnfound && 'on-mine')}
                                    aria-pressed={showUnfound}
                                    onClick={() => { sfx.tap(); setShowUnfound(!showUnfound); }}
                                >
                                    <Icon
                                        id="mine"
                                        size={14}
                                        color={showUnfound ? MF_PALETTE.mineInk : MF_PALETTE.muted}
                                        bg={showUnfound ? MF_PALETTE.mineFill : MF_PALETTE.panel}
                                    />
                                    <span>{showUnfound ? `Mines shown (${unfoundCount})` : 'Show unfound mines'}</span>
                                </button>
                                <button
                                    type="button"
                                    className="mf-tool-btn compact"
                                    aria-label={zoom > 1.05 ? 'Reset zoom' : 'Zoom in'}
                                    onClick={() => { sfx.tap(); setZoom(zoom > 1.05 ? 1 : 1.55); }}
                                >
                                    <Icon id={zoom > 1.05 ? 'zoom_fit' : 'zoom_in'} size={15} color={MF_PALETTE.ink} bg={MF_PALETTE.panel} />
                                </button>
                            </div>
                        </div>

                        <MinefieldBoard
                            game={game}
                            people={people}
                            myId={myId}
                            interactive={false}
                            safeTapMode={false}
                            bombArmed={false}
                            assistEnabled={false}
                            showUnfoundMines={showUnfound}
                            zoom={zoom}
                            onZoomChange={setZoom}
                            aimed={null}
                            clueFocus={clueFocus}
                            onAim={() => undefined}
                            onClueFocus={setClueFocus}
                            onCommitMove={() => undefined}
                        />
                    </div>
                </div>

                <div className="mf-over-stats">
                    <PostGameStatsCard game={game} people={people} myId={myId} />
                </div>
            </div>
        </div>
    );
};

// ===========================================================================
// Log & Settings Tabs
// ===========================================================================

export const MinesweeperLogView: React.FC<MinesweeperMainProps> = ({ game, people, myId }) => (
    <div className="mf-page">
        <div className="mf-panel">
            <h3>Move log <small>({game.moveLog.length})</small></h3>
            {game.moveLog.length === 0 ? (
                <p className="mf-muted">No moves made yet.</p>
            ) : (
                <ol className="mf-log">
                    {[...game.moveLog].reverse().map((m) => (
                        <li key={m.id} className={cx(m.hitMine && 'is-hit', m.type === 'bomb' && 'is-bomb')}>
                            <span className="mf-log-seq">#{m.seq}</span>
                            <span className="mf-log-body">
                                <MoveLine move={m} people={people} myId={myId} />
                            </span>
                            <span className="mf-log-score">{m.scores[0]}&ndash;{m.scores[1]}</span>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    </div>
);

const MinesweeperSettingsView: React.FC<TableExtraProps> = ({
    game,
    isHost,
    MP: mp,
    safeTapMode,
    assistEnabled,
    onToggleSafeTap,
    onToggleAssist
}) => {
    const spec = BOARD_PRESETS[game.preset] || BOARD_PRESETS[BoardPreset.Classic];
    return (
        <div className="mf-page mf-settings">
            <div className="mf-panel">
                <h3>Sound</h3>
                <MuteToggle synth={synth} className="mf-btn tint" label={true} />
            </div>

            <div className="mf-panel">
                <h3>Touch &amp; controls</h3>
                <div className="mf-setting-row">
                    <div>
                        <b>Safe tap (Aim &amp; Confirm)</b>
                        <p className="mf-muted">First tap highlights a tile; tap again or press Reveal to commit.</p>
                    </div>
                    <button
                        type="button"
                        className={cx('mf-btn small', safeTapMode ? 'primary' : 'ghost')}
                        onClick={() => { sfx.tap(); onToggleSafeTap(); }}
                    >
                        {safeTapMode ? 'On' : 'Off'}
                    </button>
                </div>
                <div className="mf-setting-row">
                    <div>
                        <b>Safe-tile assist</b>
                        <p className="mf-muted">Marks hidden tiles next to satisfied numbers that cannot hold a mine.</p>
                    </div>
                    <button
                        type="button"
                        className={cx('mf-btn small', assistEnabled ? 'primary' : 'ghost')}
                        onClick={() => { sfx.tap(); onToggleAssist(); }}
                    >
                        {assistEnabled ? 'On' : 'Off'}
                    </button>
                </div>
            </div>

            <div className="mf-panel">
                <h3>Current match</h3>
                <p><b>{spec.name}</b> &mdash; {game.width}×{game.height}, {game.mines} mines (first to {game.targetScore})</p>
                <p className="mf-muted">5×5 Trailing Bomb: {game.bombEnabled ? 'Enabled' : 'Disabled'}</p>
            </div>

            {isHost && (
                <div className="mf-panel">
                    <h3>Host controls</h3>
                    <div className="mf-btns">
                        <button
                            type="button"
                            className="mf-btn"
                            onClick={() => {
                                if (window.confirm('Generate a fresh minefield with the same settings?')) {
                                    mp.restartGame();
                                }
                            }}
                        >
                            Restart match
                        </button>
                        <button
                            type="button"
                            className="mf-btn ghost"
                            onClick={() => {
                                if (window.confirm('End this match and return to the lobby?')) {
                                    mp.backToLobby();
                                }
                            }}
                        >
                            Back to lobby
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

// ===========================================================================
// Main Page (GameShell wrapper + Prop-diff sound cues)
// ===========================================================================

interface MainPageState {
    safeTapMode: boolean;
    assistEnabled: boolean;
}

export class MinesweeperMainPage extends React.Component<MinesweeperMainProps, MainPageState> {
    private timers: any[] = [];

    constructor(props: MinesweeperMainProps) {
        super(props);
        this.state = {
            safeTapMode: defaultSafeTap(),
            assistEnabled: readBoolPref(ASSIST_KEY, false)
        };
    }

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentDidUpdate(prev: MinesweeperMainProps) {
        const a = prev.game;
        const b = this.props.game;
        if (!a || !b) return;
        const me = this.props.myId;

        if (a.gameId !== b.gameId) {
            if (b.currentPlayerId === me) {
                this.later(() => sfx.turn(), 450);
            }
            return;
        }

        const move = b.lastMove;
        if (!move || (a.lastMove && a.lastMove.id === move.id)) return;

        if (move.type === 'bomb') {
            sfx.bomb(move.minesFound);
        } else if (move.hitMine) {
            sfx.flag(move.streak || 1);
        } else {
            sfx.open(move.cascade);
        }

        if (b.status === MinesweeperFlagsGameStatus.Gameover) {
            this.later(() => (b.winnerId === me ? sfx.win() : sfx.lose()), 420);
            return;
        }

        // Play gentle turn chime when control passes to this player
        if (b.currentPlayerId === me && a.currentPlayerId !== me) {
            this.later(() => sfx.turn(), 360);
        }
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    private toggleSafeTap = () => {
        const next = !this.state.safeTapMode;
        writeBoolPref(SAFE_TAP_KEY, next);
        this.setState({ safeTapMode: next });
    };

    private toggleAssist = () => {
        const next = !this.state.assistEnabled;
        writeBoolPref(ASSIST_KEY, next);
        this.setState({ assistEnabled: next });
    };

    public render() {
        const { MP: mp, game, people, myId } = this.props;
        if (!game || !people) return null;

        const isOver = game.status === MinesweeperFlagsGameStatus.Gameover;
        const myTurn = !isOver && game.currentPlayerId === myId;
        const minesLeft = Math.max(0, game.mines - game.scores[0] - game.scores[1]);
        const myScore = game.myIndex >= 0 ? game.scores[game.myIndex] : game.scores[0];
        const myFlagIcon = seatFlagIcon(game.myIndex >= 0 ? game.myIndex : 0);

        const extraProps: TableExtraProps = {
            ...this.props,
            safeTapMode: this.state.safeTapMode,
            assistEnabled: this.state.assistEnabled,
            onToggleSafeTap: this.toggleSafeTap,
            onToggleAssist: this.toggleAssist
        };

        const links: any = {
            'home': {
                'icon': isOver ? 'trophy' : 'flag',
                'label': isOver ? 'Result' : 'Field',
                'view': isOver
                    ? <MinesweeperGameOverView {...this.props} />
                    : <MinesweeperTable {...extraProps} />
            },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <MinesweeperLogView {...this.props} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <MinesweeperRulesView /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <MinesweeperSettingsView {...extraProps} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': (
                <span className="mf-topbar">
                    <span title={`${minesLeft} mines remaining`}>
                        <Icon id="mine" size={15} color="#ffffff" bg="#353535" />
                        {minesLeft}
                    </span>
                    <span title={`Your flags (${myScore}/${game.targetScore})`}>
                        <Icon id={myFlagIcon} size={15} color="#ffffff" bg="#353535" />
                        {myScore}
                    </span>
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': myTurn ? 'attention-bg' : ''
        });
    }
}
