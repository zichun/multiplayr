/**
 * SchadenfreudeViews.tsx — React screens for "Seconds, Please!".
 *
 * Flat minimalist pastel skin, vector treat iconography, lobby player
 * identities, on-table move ticker, prop-diff WebAudio synth cues,
 * 4-stage trick resolution choreography and play-once transitions.
 * Zero emoji, zero gameshell toasts, zero MP3 audio files.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { ExpressiveIcon } from '../../../client/lib/card-renderer/IconEngine';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    BUST_LIMIT,
    Card,
    CardSuit,
    CompletedTrick,
    LastMove,
    Phase,
    ResolvingTrick,
    Suit,
    TrickPlay,
    formatValue,
    getDealConfig,
    suitName
} from '../SchadenfreudeGameState';
import {
    SUIT_TREAT_NAME,
    TREAT_ICONS,
    chipPalette
} from '../SchadenfreudeAssets';
import sfx, { synth } from '../SchadenfreudeSound';
import {
    Confetti,
    Dots,
    LeadTag,
    PlateTile,
    PublicPlayer,
    SFIcon,
    Ticker,
    TreatCard,
    TreatChip,
    TummyMeter,
    cx
} from './SchadenfreudeBits';
import { SchadenfreudeRulesView } from './SchadenfreudeRules';

const GAME_NAME = 'Seconds, Please!';

// Resolution timeline (ms from the moment the last card lands).
const STAGE_SORT = 1900;      // rank badges + winner pulse, then split taken / discarded
const STAGE_COLLAPSE = 3100;  // taken cards slide together onto the winner's plate
const STAGE_FADE = 3600;
const STAGE_FINISH = 3950;    // host commits the trick

type ResolveStage = 'rank' | 'sort' | 'collapse' | 'fade';

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    lobbyPeople?: People;
    lobbyIds?: string[];
    myId?: string;
}

const LobbyHero: React.FC = () => (
    <div className="sf-lobby-hero">
        <div className="sf-hero-treats" aria-hidden="true">
            {(['berry', 'mint', 'wild', 'blueberry', 'lemon'] as CardSuit[]).map((suit, i) => (
                <span key={suit} className={cx('sf-hero-treat', suit === 'wild' && 'is-tall')} style={{ animationDelay: `${i * 60}ms` }}>
                    <TreatChip suit={suit} size={suit === 'wild' ? 40 : 32} />
                </span>
            ))}
        </div>
        <h2>{GAME_NAME}</h2>
        <p className="sf-muted">A second-highest-wins dessert trick-taker. Fill your plate carefully &mdash; cross {BUST_LIMIT} and you&rsquo;re too full to win!</p>
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({ MP: mp, lobbyPeople, lobbyIds, myId, host }) => {
    const ids = lobbyIds || [];
    const count = ids.length || (host && typeof mp.playersCount === 'function' ? mp.playersCount() + 1 : 0);
    const ok = count >= 3 && count <= 5;
    const cfg = ok ? getDealConfig(count) : null;

    return (
        <div className="sf-page sf-lobby">
            <LobbyHero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            {lobbyPeople && ids.length > 0 && (
                <div className="sf-lobby-roster">
                    {ids.map(id => (
                        <span key={id} className="sf-roster-pill">
                            <PlayerAvatar p={lobbyPeople[id]} size={28} />
                            <span>{id === (myId || mp.clientId) ? `${lobbyPeople[id]?.name || 'You'} (You)` : lobbyPeople[id]?.name || 'Player'}</span>
                        </span>
                    ))}
                </div>
            )}
            <div className={cx('sf-lobby-note', !ok && 'is-warn')}>
                {!ok && <SFIcon id="warning" size={16} color="#b45309" bg="#fef3d6" />}
                <span>
                    {ok && cfg
                        ? `${count} players ready: ${cfg.handSize} cards each${cfg.setAside > 0 ? `, ${cfg.setAside} set aside` : ''}.`
                        : `${GAME_NAME} needs 3 to 5 players. Currently ${count}.`}
                </span>
            </div>
            {!host && (
                <div className="sf-waiting-pill">
                    <Dots />
                    <span>Waiting for the host to start the picnic</span>
                </div>
            )}
        </div>
    );
};

export class SchadenfreudeHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <SchadenfreudeRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class SchadenfreudeClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <SchadenfreudeRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Settings Tab (Sound for everyone; Host controls for host)
// ===========================================================================

const SchadenfreudeSettingsView: React.FC<{ isHost: boolean; MP: any }> = ({ isHost, MP: mp }) => (
    <div className="sf-page sf-settings">
        <div className="sf-panel">
            <h3>Sound</h3>
            <p className="sf-muted">Synthesized card snaps, twin-cancel pops, plate clinks, and turn chimes. Saved per browser.</p>
            <div>
                <MuteToggle synth={synth} className="sf-btn sf-btn-soft" label={true} />
            </div>
        </div>
        {isHost && (
            <div className="sf-panel">
                <h3>Host controls</h3>
                <div className="sf-btn-row">
                    <button
                        type="button"
                        className="sf-btn sf-btn-primary"
                        onClick={() => { if (window.confirm('Start a fresh picnic with the same players?')) mp.restartGame(); }}
                    >
                        Restart game
                    </button>
                    <button
                        type="button"
                        className="sf-btn sf-btn-ghost"
                        onClick={() => { if (window.confirm('End this picnic and return to the lobby?')) mp.backToLobby(); }}
                    >
                        Back to lobby
                    </button>
                </div>
            </div>
        )}
    </div>
);

// ===========================================================================
// Main Page
// ===========================================================================

interface SfProps extends ViewPropsInterface {
    gameId: string;
    gameStatus: Phase;
    round: number;
    numPlayers: number;
    handSize: number;
    setAsideCount: number;
    playerOrder: string[];
    roundLeaderId: string;
    leaderReason: 'random' | 'lowest';
    currentPlayerId: string;
    trickLeaderId: string;
    currentTrick: TrickPlay[];
    leadSuit: Suit | null;
    trickNumber: number;
    totalTricks: number;
    resolvingTrick: ResolvingTrick | null;
    trickHistory: CompletedTrick[];
    bustedIds: string[];
    winnerId: string | null;
    lastMove: LastMove | null;
    publicPlayers: Record<string, PublicPlayer>;
    people: People;
    myId: string;
    isHost: boolean;
    myHand: Card[];
    legalCardIds: number[];
}

interface MainState {
    selectedCardId: number | null;
    resolveStage: ResolveStage | null;
    resolveKey: number | null;
}

export class SchadenfreudeMainPage extends React.Component<SfProps, MainState> {
    private resolveTimers: ReturnType<typeof setTimeout>[] = [];
    private soundTimers: ReturnType<typeof setTimeout>[] = [];
    private finishScheduledKey: number | null = null;

    constructor(props: SfProps) {
        super(props);
        this.state = { selectedCardId: null, resolveStage: null, resolveKey: null };
    }

    public componentDidMount() {
        if (this.props.resolvingTrick) this.startResolveAnimation();
    }

    public componentDidUpdate(prev: SfProps) {
        const myId = this.props.myId || this.props.MP.clientId;

        // Clear local selection when game/turn/phase changes
        if (
            prev.gameId !== this.props.gameId ||
            prev.currentPlayerId !== this.props.currentPlayerId ||
            prev.gameStatus !== this.props.gameStatus ||
            !!prev.resolvingTrick !== !!this.props.resolvingTrick
        ) {
            if (this.state.selectedCardId !== null) this.setState({ selectedCardId: null });
        }

        // New game started
        if (prev.gameId !== this.props.gameId) {
            this.clearSoundTimers();
            this.finishScheduledKey = null;
            if (this.props.gameStatus === Phase.Play && !this.props.resolvingTrick && this.props.currentPlayerId === myId) {
                this.laterSound(() => sfx.turn(), 450);
            }
        } else {
            // Sound cues driven by prop diffs so every client hears every move
            const prevMoveId = prev.lastMove ? prev.lastMove.moveId : 0;
            const lm = this.props.lastMove;
            if (lm && lm.moveId !== prevMoveId) {
                if (lm.kind === 'play') {
                    sfx.play(lm.card?.suit === 'wild');
                } else if (lm.kind === 'round') {
                    sfx.roundEnd();
                } else if (lm.kind === 'gameover') {
                    this.laterSound(() => (this.props.winnerId === myId ? sfx.win() : sfx.bust()), 220);
                }
            }

            // Your-turn chime when control becomes yours (after play, after trick clears, or new round)
            const nowMyTurn = this.props.gameStatus === Phase.Play && !this.props.resolvingTrick && this.props.currentPlayerId === myId;
            const wasMyTurn = prev.gameStatus === Phase.Play && !prev.resolvingTrick && prev.currentPlayerId === myId;
            if (nowMyTurn && (!wasMyTurn || prev.round !== this.props.round)) {
                this.laterSound(() => sfx.turn(), 420);
            }
        }

        // Trick-resolution choreography
        const rt = this.props.resolvingTrick;
        if (rt && rt.resolveId !== this.state.resolveKey) {
            this.startResolveAnimation();
        } else if (!rt && this.state.resolveStage !== null) {
            this.clearResolveTimers();
            this.setState({ resolveStage: null, resolveKey: null });
        }
    }

    public componentWillUnmount() {
        this.clearResolveTimers();
        this.clearSoundTimers();
    }

    private clearResolveTimers() {
        this.resolveTimers.forEach(t => clearTimeout(t));
        this.resolveTimers = [];
    }

    private clearSoundTimers() {
        this.soundTimers.forEach(t => clearTimeout(t));
        this.soundTimers = [];
    }

    private laterSound(fn: () => void, ms: number) {
        this.soundTimers.push(setTimeout(fn, ms));
    }

    private startResolveAnimation() {
        const rt = this.props.resolvingTrick;
        if (!rt) return;
        this.clearResolveTimers();
        this.setState({ resolveStage: 'rank', resolveKey: rt.resolveId });

        this.resolveTimers.push(setTimeout(() => sfx.rank(), 180));
        this.resolveTimers.push(setTimeout(() => {
            this.setState({ resolveStage: 'sort' });
            if (rt.cancelIds.length > 0) sfx.twin(Math.floor(rt.cancelIds.length / 2));
        }, STAGE_SORT));
        this.resolveTimers.push(setTimeout(() => {
            this.setState({ resolveStage: 'collapse' });
            sfx.collect(rt.takenIds.length);
        }, STAGE_COLLAPSE));
        this.resolveTimers.push(setTimeout(() => this.setState({ resolveStage: 'fade' }), STAGE_FADE));

        if (this.props.isHost && this.finishScheduledKey !== rt.resolveId) {
            this.finishScheduledKey = rt.resolveId;
            this.resolveTimers.push(setTimeout(() => this.props.MP.finishTrick(), STAGE_FINISH));
        }
    }

    // ---- interactions ----
    private onHandCard(card: Card) {
        if (!this.props.legalCardIds.includes(card.id)) return;
        if (this.state.selectedCardId === card.id) {
            this.playSelected();
        } else {
            sfx.tap();
            this.setState({ selectedCardId: card.id });
        }
    }

    private playSelected() {
        const id = this.state.selectedCardId;
        if (id === null) return;
        this.props.MP.playCard(id);
        this.setState({ selectedCardId: null });
    }

    // ---- sub-renders ----
    private renderTrick(myId: string) {
        const { gameId, round, trickNumber, currentTrick, resolvingTrick, trickLeaderId, people } = this.props;
        const stage = this.state.resolveStage;
        const plays = resolvingTrick ? resolvingTrick.plays : currentTrick;

        if (plays.length === 0) {
            return (
                <div className="sf-trick-empty">
                    <span>Waiting for</span>
                    <PlayerInline p={people[trickLeaderId]} me={trickLeaderId === myId} size={22} />
                    <span>to lead</span>
                    <Dots />
                </div>
            );
        }

        const rt = resolvingTrick;
        const sorting = stage === 'sort' || stage === 'collapse' || stage === 'fade';
        const containerCls = cx(
            'sf-trick-plays',
            rt && 'is-resolving',
            (stage === 'collapse' || stage === 'fade') && 'is-collapsing',
            stage === 'fade' && 'is-fading'
        );

        return (
            <div className={containerCls}>
                {plays.map((p, i) => {
                    const id = p.card.id;
                    const rank = rt ? rt.rankedIds.indexOf(id) : -1;
                    const isWinner = rt ? rt.winnerCardId === id : false;
                    const taken = rt ? rt.takenIds.includes(id) : false;
                    const discarded = rt ? rt.discardIds.includes(id) : false;
                    const cancels = rt ? rt.cancelIds.includes(id) : false;
                    const isFreshPlay = !rt && fresh(myId, `${gameId}-r${round}-t${trickNumber}-p${id}`, 700);

                    const cls = cx(
                        'sf-trick-play',
                        isFreshPlay && 'is-played',
                        isWinner && stage === 'rank' && 'is-winner',
                        sorting && taken && 'is-taken',
                        sorting && discarded && 'is-discarded',
                        sorting && cancels && 'is-cancel'
                    );

                    let tag: React.ReactNode = null;
                    if (rt && stage === 'rank' && rank >= 0) {
                        tag = <span className={cx('sf-tp-rank', isWinner && 'is-win')}>{['1st', '2nd', '3rd', '4th', '5th'][rank]}</span>;
                    } else if (rt && sorting) {
                        tag = cancels
                            ? <span className="sf-tp-rank is-pop">Twin!</span>
                            : taken ? <span className="sf-tp-rank is-take">Plate</span> : null;
                    }

                    return (
                        <div className={cls} key={`${p.playerId}-${id}-${i}`}>
                            <div className="sf-tp-tag">{tag}</div>
                            <TreatCard card={p.card} width={56} flipped={sorting && discarded} back={true} />
                            <div className="sf-trick-who">
                                <PlayerInline p={people[p.playerId]} me={p.playerId === myId} size={18} />
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    private renderPlayers(myId: string) {
        const { gameId, round, playerOrder, publicPlayers, people, currentPlayerId, trickLeaderId, gameStatus, resolvingTrick } = this.props;
        const stage = this.state.resolveStage;
        const popping = resolvingTrick && (stage === 'sort' || stage === 'collapse' || stage === 'fade')
            ? resolvingTrick.cancelIds : [];

        return (
            <div className="sf-player-panels">
                {playerOrder.map(id => {
                    const p = publicPlayers[id];
                    if (!p) return null;
                    const person = people[id];
                    const isMe = id === myId;
                    const active = gameStatus === Phase.Play && !resolvingTrick && id === currentPlayerId;
                    const sortedPlate = [...p.plate].sort((a, b) => a.value - b.value);

                    return (
                        <div
                            key={id}
                            className={cx('sf-panel sf-player-panel', active && 'is-acting', isMe && 'is-you')}
                            style={{ ['--acc' as any]: person ? person.accent : '#b0527a' }}
                        >
                            <div className="sf-pp-head">
                                <PlayerInline p={person} me={isMe} size={24} />
                                {id === trickLeaderId && gameStatus === Phase.Play && <span className="sf-pp-badge">Lead</span>}
                                {active && !isMe && <Dots />}
                                <span className="sf-pp-hand" title="Cards in hand">{p.handCount} card{p.handCount === 1 ? '' : 's'}</span>
                            </div>
                            <TummyMeter p={p} showProjected={gameStatus === Phase.Play} />
                            <div className="sf-pp-plate">
                                <span className={cx('sf-pp-plate-total', p.plateTotal < 0 && 'is-neg')}>
                                    Plate <b key={p.plateTotal} className="sf-bump">{p.plateTotal >= 0 ? '+' : ''}{p.plateTotal}</b>
                                </span>
                                <div className="sf-pp-plate-tiles">
                                    {sortedPlate.length === 0 && <span className="sf-pp-empty">Empty</span>}
                                    {sortedPlate.map(c => (
                                        <PlateTile
                                            key={c.id}
                                            card={c}
                                            pop={popping.includes(c.id)}
                                            isNew={fresh(myId, `${gameId}-r${round}-pl-${id}-${c.id}`, 850)}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    private renderPlayControls(myId: string) {
        const { gameId, round, currentPlayerId, myHand, legalCardIds, resolvingTrick, leadSuit, currentTrick, people } = this.props;
        const myTurn = currentPlayerId === myId && !resolvingTrick;
        const leading = myTurn && currentTrick.length === 0;
        const sel = this.state.selectedCardId;
        const selCard = myHand.find(c => c.id === sel) || null;
        const mustFollow = myTurn && leadSuit && myHand.some(c => c.suit === leadSuit);

        let note: React.ReactNode;
        if (resolvingTrick) {
            note = (
                <div className="sf-action-hint">
                    <PlayerInline p={people[resolvingTrick.winnerId]} me={resolvingTrick.winnerId === myId} size={20} />
                    <span>{resolvingTrick.winnerId === myId ? 'win with the second-highest card' : 'wins with the second-highest card'}</span>
                    <Dots />
                </div>
            );
        } else if (myTurn) {
            note = (
                <div className="sf-action-hint is-turn">
                    <span className="sf-turn-dot" aria-hidden="true" />
                    {leading ? (
                        <span><strong>Your lead.</strong> Tap any treat to serve it.</span>
                    ) : mustFollow && leadSuit ? (
                        <span className="sf-hint-inline">
                            <strong>Your turn.</strong> Follow <TreatChip suit={leadSuit} size={16} /> <strong>{SUIT_TREAT_NAME[leadSuit]}</strong> (or play a Rainbow).
                        </span>
                    ) : (
                        <span><strong>Your turn.</strong> You can&rsquo;t follow suit &mdash; play any treat.</span>
                    )}
                </div>
            );
        } else {
            note = (
                <div className="sf-action-hint">
                    <PlayerInline p={people[currentPlayerId]} size={20} />
                    <span>is picking a treat</span>
                    <Dots />
                </div>
            );
        }

        return (
            <div className={cx('sf-panel sf-hand-panel', myTurn && 'is-acting')}>
                <div className="sf-hand-head">
                    <h3>Your hand</h3>
                    {myTurn && sel === null && <span className="sf-muted sf-small">Tap a card to serve</span>}
                </div>
                <div className="sf-hand-row">
                    {myHand.map((card, i) => {
                        const legal = myTurn && legalCardIds.includes(card.id);
                        const dealt = fresh(myId, `${gameId}-r${round}-h${card.id}`, 900);
                        return (
                            <div
                                key={card.id}
                                className={cx('sf-hand-card', myTurn && !legal && 'is-illegal', dealt && 'is-deal')}
                                style={dealt ? { animationDelay: `${i * 35}ms` } : undefined}
                            >
                                <TreatCard
                                    card={card}
                                    width={58}
                                    selectable={legal}
                                    selected={sel === card.id}
                                    onClick={legal ? () => this.onHandCard(card) : undefined}
                                />
                            </div>
                        );
                    })}
                </div>
                <div className={cx('sf-action-bar', myTurn && 'is-active')}>
                    {myTurn && selCard ? (
                        <div className="sf-btn-row">
                            <button type="button" className="sf-btn sf-btn-primary" onClick={() => this.playSelected()}>
                                <TreatChip suit={selCard.suit} size={18} />
                                <span>Serve {suitName(selCard.suit)} {formatValue(selCard.value)}</span>
                            </button>
                            <button
                                type="button"
                                className="sf-btn sf-btn-ghost"
                                onClick={() => { sfx.tap(); this.setState({ selectedCardId: null }); }}
                            >
                                Cancel
                            </button>
                        </div>
                    ) : note}
                </div>
            </div>
        );
    }

    private renderScoreTable(final: boolean, myId: string) {
        const { playerOrder, publicPlayers, bustedIds, winnerId, people } = this.props;
        const sorted = [...playerOrder].sort((a, b) => publicPlayers[b].score - publicPlayers[a].score);
        return (
            <div className="sf-table-wrap">
                <table className="sf-table sf-score-table">
                    <thead>
                        <tr>
                            <th>Player</th>
                            <th>Plate</th>
                            <th>Tummy</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sorted.map(id => {
                            const p = publicPlayers[id];
                            const busted = bustedIds.includes(id) || p.score > BUST_LIMIT;
                            const isWinner = final && id === winnerId;
                            return (
                                <tr key={id} className={cx(busted && 'is-busted', isWinner && 'is-winner')}>
                                    <td>
                                        <span className="sf-score-who">
                                            {isWinner && <SFIcon id="trophy" size={18} bg="#eaf7f0" title="Winner" />}
                                            <PlayerInline p={people[id]} me={id === myId} size={22} />
                                        </span>
                                    </td>
                                    <td className={cx('sf-num', p.roundPoints < 0 && 'is-neg')}>
                                        {p.roundPoints >= 0 ? '+' : ''}{p.roundPoints}
                                    </td>
                                    <td className="sf-num">
                                        {p.scoreBefore} &rarr; <strong>{p.score}</strong>
                                        {busted && <span className="sf-too-full">Too full</span>}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        );
    }

    private renderRoundEnd(myId: string) {
        const { round, isHost } = this.props;
        return (
            <div className="sf-panel sf-result-card">
                <h2>Round {round + 1} results</h2>
                <p className="sf-muted">Nobody went over {BUST_LIMIT} yet &mdash; the picnic continues.</p>
                {this.renderScoreTable(false, myId)}
                {isHost ? (
                    <div className="sf-btn-row">
                        <button type="button" className="sf-btn sf-btn-primary" onClick={() => this.props.MP.nextRound()}>
                            Deal round {round + 2}
                        </button>
                    </div>
                ) : (
                    <div className="sf-action-hint">
                        <Dots />
                        <span>Waiting for the host to deal the next round</span>
                    </div>
                )}
            </div>
        );
    }

    private renderGameOver(myId: string) {
        const { gameId, winnerId, bustedIds, isHost, people } = this.props;
        const iWon = winnerId === myId;
        const showConfetti = iWon && fresh(myId, `${gameId}-win`, 6000);

        return (
            <div className={cx('sf-panel sf-result-card sf-game-over', iWon && 'is-victory')}>
                {showConfetti && <Confetti />}
                <div className="sf-go-icon" aria-hidden="true">
                    <ExpressiveIcon icon={winnerId ? TREAT_ICONS.trophy : TREAT_ICONS.treat_cupcake} palette={chipPalette('berry')} />
                </div>
                <h2>
                    {winnerId ? (
                        <span className="sf-go-title-inline">
                            <PlayerInline p={people[winnerId]} me={iWon} size={28} />
                            <span>{iWon ? 'win the picnic!' : 'wins the picnic!'}</span>
                        </span>
                    ) : 'Nobody wins this time'}
                </h2>
                {bustedIds.length > 0 && (
                    <p className="sf-go-busted">
                        {bustedIds.map((id, i) => (
                            <React.Fragment key={id}>
                                {i > 0 && <span>{i === bustedIds.length - 1 ? ' and ' : ', '}</span>}
                                <PlayerInline p={people[id]} me={id === myId} size={18} />
                            </React.Fragment>
                        ))}
                        <span>{bustedIds.length === 1 ? 'went' : 'went'} over {BUST_LIMIT} and got too full.</span>
                    </p>
                )}
                {this.renderScoreTable(true, myId)}
                {isHost ? (
                    <div className="sf-btn-row">
                        <button type="button" className="sf-btn sf-btn-primary" onClick={() => this.props.MP.restartGame()}>Play again</button>
                        <button type="button" className="sf-btn sf-btn-ghost" onClick={() => this.props.MP.backToLobby()}>Back to lobby</button>
                    </div>
                ) : (
                    <p className="sf-muted sf-small">Waiting for the host to start another picnic.</p>
                )}
            </div>
        );
    }

    private renderHistory(myId: string) {
        const { trickHistory, playerOrder, publicPlayers, people } = this.props;
        const roundsPlayed = playerOrder.length > 0 && publicPlayers[playerOrder[0]]
            ? publicPlayers[playerOrder[0]].history.length : 0;

        const byRound: Record<number, CompletedTrick[]> = {};
        for (const t of trickHistory || []) (byRound[t.round] = byRound[t.round] || []).push(t);
        const rounds = Object.keys(byRound).map(Number).sort((a, b) => b - a);

        return (
            <div className="sf-page sf-history">
                {roundsPlayed > 0 && (
                    <div className="sf-panel">
                        <h3>Tummy by round</h3>
                        <div className="sf-table-wrap">
                            <table className="sf-table sf-score-table">
                                <thead>
                                    <tr>
                                        <th>Player</th>
                                        {Array.from({ length: roundsPlayed }, (_, i) => <th key={i}>R{i + 1}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {playerOrder.map(id => (
                                        <tr key={id}>
                                            <td><PlayerInline p={people[id]} me={id === myId} size={20} /></td>
                                            {publicPlayers[id].history.map((s, i) => (
                                                <td key={i} className={cx('sf-num', s > BUST_LIMIT && 'is-neg')}>{s}</td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {rounds.length === 0 ? (
                    <div className="sf-panel"><p className="sf-muted">No tricks completed yet.</p></div>
                ) : (
                    rounds.map(r => (
                        <div className="sf-panel" key={r}>
                            <h3>Round {r + 1}</h3>
                            <div className="sf-history-list">
                                {[...byRound[r]].sort((a, b) => b.trickNumber - a.trickNumber).map(t => (
                                    <div className="sf-history-trick" key={t.trickNumber}>
                                        <div className="sf-ht-head">
                                            <span className="sf-ht-index">Trick {t.trickNumber}</span>
                                            <LeadTag suit={t.leadSuit} />
                                            <span className="sf-ht-winner">
                                                <PlayerInline p={people[t.winnerId]} me={t.winnerId === myId} size={18} />
                                                <span>won</span>
                                            </span>
                                        </div>
                                        <div className="sf-ht-cards">
                                            {t.plays.map((p, i) => {
                                                const taken = t.takenIds.includes(p.card.id);
                                                const cancelled = t.cancelIds.includes(p.card.id);
                                                return (
                                                    <div className={cx('sf-ht-card', taken ? 'is-taken' : 'is-discard')} key={i}>
                                                        <TreatCard card={p.card} width={44} />
                                                        <PlayerInline p={people[p.playerId]} me={p.playerId === myId} size={15} className="sf-ht-who" />
                                                        {taken && <span className={cx('sf-ht-flag', cancelled && 'is-pop')}>{cancelled ? 'Twin' : 'Plate'}</span>}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))
                )}
            </div>
        );
    }

    public render() {
        const mp = this.props.MP;
        const myId = this.props.myId || mp.clientId;
        const {
            gameStatus, round, currentPlayerId, resolvingTrick, leadSuit, trickNumber, totalTricks,
            lastMove, people, publicPlayers, isHost
        } = this.props;

        if (!people || !publicPlayers) return null;

        const isMyTurn = gameStatus === Phase.Play && !resolvingTrick && currentPlayerId === myId;
        const playing = gameStatus === Phase.Play;
        const shownLead = resolvingTrick ? resolvingTrick.leadSuit : leadSuit;
        const me = publicPlayers[myId];

        const arena = (
            <div className="sf-page sf-arena">
                <div className="sf-topline">
                    <span className="sf-pill">Round {round + 1}</span>
                    {playing && <span className="sf-pill">Trick {resolvingTrick ? resolvingTrick.trickNumber : trickNumber} / {totalTricks}</span>}
                    {playing && <LeadTag suit={shownLead} />}
                    <span className="sf-pill is-accent">
                        {playing ? 'Second highest wins' : gameStatus === Phase.RoundEnd ? 'Round scoring' : 'Picnic over'}
                    </span>
                </div>

                {/* On-table move ticker (replaces gameshell toasts) */}
                <Ticker lastMove={lastMove} currentPlayerId={currentPlayerId} people={people} myId={myId} />

                {gameStatus === Phase.RoundEnd && this.renderRoundEnd(myId)}
                {gameStatus === Phase.GameOver && this.renderGameOver(myId)}

                {playing && (
                    <div className="sf-panel sf-trick-zone">
                        {this.renderTrick(myId)}
                    </div>
                )}

                {playing && this.renderPlayControls(myId)}

                <div className="sf-section-head">
                    <h3>Picnic table</h3>
                    <span className="sf-muted sf-small">Go over {BUST_LIMIT} and you&rsquo;re too full</span>
                </div>
                {this.renderPlayers(myId)}
            </div>
        );

        const links: any = {
            'home': { 'icon': 'gamepad', 'label': gameStatus === Phase.GameOver ? 'Result' : 'Picnic', 'view': arena },
            'history': { 'icon': 'scroll', 'label': 'History', 'view': this.renderHistory(myId) },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <SchadenfreudeRulesView players={this.props.numPlayers} /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <SchadenfreudeSettingsView isHost={isHost} MP={mp} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': (
                <span className="sf-topbar">
                    {me && (
                        <span className="sf-topbar-stat" title={`Your tummy score (${me.score} of ${BUST_LIMIT})`}>
                            <SFIcon id="treat_plate" size={16} color="#f6d5e3" bg="#353535" />
                            <b key={me.score}>{me.score}</b>
                            <small>/{BUST_LIMIT}</small>
                        </span>
                    )}
                    <span className="sf-topbar-round" title={`Round ${round + 1}`}>R{round + 1}</span>
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': isMyTurn ? 'attention-bg' : ''
        });
    }
}
