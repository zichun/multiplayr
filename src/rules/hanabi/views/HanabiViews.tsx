/**
 * HanabiViews.tsx - Lobby, table and main page for Hanabi.
 *
 * Table layout (top to bottom): status (clues / fuses / deck / score), fireworks,
 * last move, teammates' hands (tap one to give a clue), your own hand (tap a
 * card to play, discard or move it). UI-only staging (selected card, drafted
 * clue) lives in component state; everything authoritative comes from host props.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import {
    Variant, VARIANT_INFO, ViewState, ViewPlayer, Clue, Phase, VALUES, MAX_CLUES,
    clueTouches, nameableColors, colorName, ratingFor
} from '../HanabiGameState';
import { HCard, SuitSymbol, ClueTokens, FuseTokens, Fireworks, DiscardGrid } from './HanabiBits';
import CoinFewSound from '../../../sounds/coin_few.mp3';
import CoinManySound from '../../../sounds/coin_many.mp3';
import BellSound from '../../../sounds/microwave_bell.mp3';
import SoftSound from '../../../sounds/softnotification.mp3';
import ScratchSound from '../../../sounds/scratch.mp3';

const GAME_NAME = 'Hanabi';

// ===========================================================================
// Rules
// ===========================================================================

export const HanabiRulesView: React.FC = () => (
    <div className="hb-panel hb-rules">
        <h3>Goal</h3>
        <p>
            Work together to build five fireworks, one per colour, each played in order from 1 to 5.
            The catch: you hold your cards facing <b>away</b> from you. You can see everyone&rsquo;s cards except your own.
        </p>
        <h3>Your turn: do one thing</h3>
        <ul>
            <li>
                <b>Give a clue</b> (spend a clue token). Pick a teammate and name <b>one colour</b> or <b>one number</b>.
                Every card in their hand that matches is pointed out &mdash; you can&rsquo;t point at some and not others,
                and a clue must point at least one card.
            </li>
            <li>
                <b>Discard</b> a card to get a clue token back, then draw. Not allowed when all 8 tokens are available.
            </li>
            <li>
                <b>Play</b> a card. If it is the next number for its colour it joins that firework.
                If not, it is discarded and a <b>fuse burns</b>. Then draw. Finishing a firework with a 5 returns a clue token.
            </li>
        </ul>
        <h3>The deck</h3>
        <p>Each colour has three 1s, two each of 2, 3 and 4, and a single 5. Discard carefully &mdash; once all copies of a number are gone, that firework can never be finished.</p>
        <p>Hand size: 5 cards with 2&ndash;3 players, 4 cards with 4&ndash;5 players. New cards go on the left.</p>
        <h3>End of the game</h3>
        <ul>
            <li>The third fuse burns: the show is a disaster and you score 0.</li>
            <li>All fireworks reach 5: a perfect score.</li>
            <li>The last card is drawn: everyone, including the player who drew it, takes one final turn.</li>
        </ul>
        <p>Your score is the total of the top card on every firework.</p>
        <table className="hb-rating-table">
            <tbody>
                <tr><td>0&ndash;5</td><td>Horrible, booed by the crowd</td></tr>
                <tr><td>6&ndash;10</td><td>Mediocre, scattered applause</td></tr>
                <tr><td>11&ndash;15</td><td>Honourable, but quickly forgotten</td></tr>
                <tr><td>16&ndash;20</td><td>Excellent, the crowd is pleased</td></tr>
                <tr><td>21&ndash;24</td><td>Extraordinary, remembered for a long time</td></tr>
                <tr><td>25</td><td>Legendary</td></tr>
            </tbody>
        </table>
        <h3>Clue memory on this table</h3>
        <p>
            Your own cards show what the clues so far tell you: a known colour fills the card, a known number is printed,
            and the dots and digits underneath are what it could still be. Under teammates&rsquo; cards you see what
            <i> they</i> know. A notch in the corner marks a card that has been clued.
        </p>
        <p>
            Talking about your cards outside of clues is against the spirit of the game.
        </p>
    </div>
);

// ===========================================================================
// Lobby
// ===========================================================================

const VariantPicker: React.FC<{ variant: Variant; onPick?: (v: Variant) => void }> = ({ variant, onPick }) => (
    <div className="hb-variants">
        <h3>Deck</h3>
        {Object.values(Variant).map(v => (
            <button key={v} type="button"
                className={`hb-variant ${v === variant ? 'is-on' : ''}`}
                disabled={!onPick}
                onClick={onPick ? () => onPick(v) : undefined}>
                <span className="hb-variant-name">
                    {v !== Variant.Classic && <SuitSymbol color="rainbow" className="c-rainbow" />}
                    {VARIANT_INFO[v].name}
                </span>
                <span className="hb-variant-blurb">{VARIANT_INFO[v].blurb}</span>
            </button>
        ))}
    </div>
);

interface LobbyProps extends ViewPropsInterface {
    variant: Variant;
}

export class HanabiHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const playerCount = mp.playersCount() + 1;
        const ok = playerCount >= 2 && playerCount <= 5;
        const links = {
            'home': {
                'icon': 'home',
                'label': 'Lobby',
                'view': (
                    <div className="hanabi-game">
                        {mp.getPluginView('lobby', 'SetNameWithLobby')}
                        {!ok && (
                            <div className="hb-note">
                                Hanabi is for 2&ndash;5 players. Currently {playerCount} in the lobby.
                            </div>
                        )}
                        <VariantPicker variant={this.props.variant || Variant.Classic} onPick={(v) => mp.setVariant(v)} />
                    </div>
                )
            },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <HanabiRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class HanabiClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': {
                'icon': 'id-card',
                'label': 'Lobby',
                'view': (
                    <div className="hanabi-game">
                        {mp.getPluginView('lobby', 'SetNameWithLobby')}
                        <div className="hb-note is-quiet">Waiting for the host to start&hellip;</div>
                        <VariantPicker variant={this.props.variant || Variant.Classic} />
                    </div>
                )
            },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <HanabiRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Table
// ===========================================================================

export interface HanabiProps extends ViewPropsInterface {
    game: ViewState;
    names: { [id: string]: string };
    accents: { [id: string]: string };
    myId: string;
    isHost: boolean;
    toast: any;
}

interface TableState {
    selectedCard: number | null;
    target: string | null;
    clue: Clue | null;
}

const sameClue = (a: Clue | null, b: Clue) =>
    !!a && a.kind === b.kind && (a.kind === 'color' ? a.color === (b as any).color : a.value === (b as any).value);

const PlayerTag: React.FC<{ name: string; accent: string; active?: boolean; you?: boolean }> = ({ name, accent, active, you }) => (
    <span className={`hb-tag ${active ? 'is-active' : ''}`} style={{ '--accent': accent } as React.CSSProperties}>
        <span className="hb-tag-dot" />
        {name}{you ? ' (you)' : ''}
    </span>
);

export class HanabiTable extends React.Component<HanabiProps, TableState> {
    constructor(props: HanabiProps) {
        super(props);
        this.state = { selectedCard: null, target: null, clue: null };
    }

    public componentDidUpdate(prev: HanabiProps) {
        const a = prev.game.lastAction ? prev.game.lastAction.id : 0;
        const b = this.props.game.lastAction ? this.props.game.lastAction.id : 0;
        if (a !== b) {
            const mine = this.props.game.players.find(p => p.id === this.props.myId);
            const stillHeld = mine && mine.cards.some(c => c.id === this.state.selectedCard);
            this.setState({ target: null, clue: null, selectedCard: stillHeld ? this.state.selectedCard : null });
        }
    }

    private myTurn(): boolean {
        const g = this.props.game;
        return g.phase === Phase.Playing && g.currentPlayerId === this.props.myId;
    }

    private pickTarget(pid: string) {
        if (!this.myTurn() || this.props.game.clues <= 0) return;
        this.setState({ target: this.state.target === pid ? null : pid, clue: null, selectedCard: null });
    }

    private renderStatus() {
        const g = this.props.game;
        const { names, myId } = this.props;
        const turnName = g.currentPlayerId === myId ? 'Your turn' : `${names[g.currentPlayerId]}'s turn`;
        return (
            <div className="hb-status">
                <ClueTokens clues={g.clues} />
                <FuseTokens fuses={g.fuses} />
                <div className="hb-stat"><span className="hb-stat-label">Deck</span><b>{g.deckSize}</b></div>
                <div className="hb-stat"><span className="hb-stat-label">Score</span><b>{g.score}<small>/{g.maxScore}</small></b></div>
                <div className={`hb-turn ${this.myTurn() ? 'is-mine' : ''}`}>
                    {turnName}
                    {g.finalTurnsLeft !== null && (
                        <span className="hb-final">Final round &middot; {g.finalTurnsLeft} turn{g.finalTurnsLeft === 1 ? '' : 's'} left</span>
                    )}
                </div>
            </div>
        );
    }

    private renderLastMove() {
        const g = this.props.game;
        const last = [...g.log].reverse().find(e => e.kind !== 'info');
        if (!last) return <div className="hb-last is-empty">No moves yet.</div>;
        return <div className={`hb-last k-${last.kind}`}>{last.text}</div>;
    }

    private renderTeammate(p: ViewPlayer) {
        const g = this.props.game;
        const { names, accents } = this.props;
        const { target, clue } = this.state;
        const isTarget = target === p.id;
        const flashIds = g.lastAction && g.lastAction.type === 'clue' && g.lastAction.targetId === p.id
            ? g.lastAction.touched || [] : [];
        const canClue = this.myTurn() && g.clues > 0;
        return (
            <div key={p.id}
                className={`hb-seat ${isTarget ? 'is-target' : ''} ${canClue ? 'is-cluable' : ''} ${g.currentPlayerId === p.id ? 'is-active' : ''}`}>
                <button type="button" className="hb-seat-head" onClick={() => this.pickTarget(p.id)} disabled={!canClue}>
                    <PlayerTag name={names[p.id]} accent={accents[p.id]} active={g.currentPlayerId === p.id} />
                    {canClue && <span className="hb-seat-hint">{isTarget ? 'Cancel' : 'Give clue'}</span>}
                </button>
                <div className="hb-hand">
                    {p.cards.map(c => (
                        <HCard key={c.id} color={c.color} value={c.value} know={c.know} colors={g.colors}
                            size="md" showKnowledge={true}
                            flash={flashIds.indexOf(c.id) !== -1}
                            preview={isTarget && !!clue && clueTouches(g.variant, c as any, clue)}
                            dim={isTarget && !!clue && !clueTouches(g.variant, c as any, clue)}
                            onClick={canClue ? () => this.pickTarget(p.id) : undefined} />
                    ))}
                </div>
                {isTarget && this.renderCluePanel(p)}
            </div>
        );
    }

    private renderCluePanel(p: ViewPlayer) {
        const g = this.props.game;
        const mp = this.props.MP;
        const { clue } = this.state;
        const count = (c: Clue) => p.cards.filter(card => clueTouches(g.variant, card as any, c)).length;
        const option = (c: Clue, label: React.ReactNode, cls: string) => {
            const n = count(c);
            return (
                <button key={cls} type="button"
                    className={`hb-clue-btn ${cls} ${sameClue(clue, c) ? 'is-on' : ''}`}
                    disabled={n === 0}
                    onClick={() => this.setState({ clue: sameClue(clue, c) ? null : c })}>
                    {label}
                </button>
            );
        };
        const n = clue ? count(clue) : 0;
        return (
            <div className="hb-clue-panel">
                <div className="hb-clue-row">
                    {nameableColors(g.variant).map(color =>
                        option({ kind: 'color', color }, <SuitSymbol color={color} />, `c-${color}`))}
                </div>
                <div className="hb-clue-row">
                    {VALUES.map(value => option({ kind: 'value', value }, value, `v-${value}`))}
                </div>
                <button type="button" className="hb-btn is-primary is-block" disabled={!clue}
                    onClick={() => clue && mp.giveClue(p.id, clue)}>
                    {clue
                        ? `Tell ${this.props.names[p.id]}: ${n === 1 ? 'this card is' : `these ${n} cards are`} ${clue.kind === 'color' ? colorName(clue.color) : `${clue.value}${n === 1 ? '' : 's'}`}`
                        : 'Pick a colour or number'}
                </button>
            </div>
        );
    }

    private renderMyHand(me: ViewPlayer) {
        const g = this.props.game;
        const mp = this.props.MP;
        const { selectedCard } = this.state;
        const myTurn = this.myTurn();
        const flashIds = g.lastAction && g.lastAction.type === 'clue' && g.lastAction.targetId === me.id
            ? g.lastAction.touched || [] : [];
        const slot = me.cards.findIndex(c => c.id === selectedCard);
        const select = (id: number) => this.setState({ selectedCard: selectedCard === id ? null : id, target: null, clue: null });
        return (
            <div className={`hb-seat is-me ${myTurn ? 'is-active' : ''}`}>
                <div className="hb-seat-head is-static">
                    <PlayerTag name={this.props.names[me.id]} accent={this.props.accents[me.id]} active={myTurn} you={true} />
                    <span className="hb-seat-hint">{selectedCard === null ? (myTurn ? 'Tap a card to play or discard' : 'Tap a card to move it') : `Slot ${slot + 1}`}</span>
                </div>
                <div className="hb-hand is-mine">
                    {me.cards.map(c => (
                        <HCard key={c.id} color={null} value={null} know={c.know} colors={g.colors} size="lg"
                            selected={selectedCard === c.id}
                            flash={flashIds.indexOf(c.id) !== -1}
                            onClick={() => select(c.id)} />
                    ))}
                </div>
                {selectedCard !== null && slot !== -1 && (
                    <div className="hb-actions">
                        <button type="button" className="hb-btn is-icon" disabled={slot === 0}
                            onClick={() => mp.moveCard(selectedCard, slot - 1)} aria-label="Move left">&larr;</button>
                        <button type="button" className="hb-btn is-primary" disabled={!myTurn}
                            onClick={() => mp.playCard(selectedCard)}>Play</button>
                        <button type="button" className="hb-btn" disabled={!myTurn || g.clues >= MAX_CLUES}
                            title={g.clues >= MAX_CLUES ? 'All clue tokens are available' : ''}
                            onClick={() => mp.discardCard(selectedCard)}>Discard</button>
                        <button type="button" className="hb-btn is-icon" disabled={slot === me.cards.length - 1}
                            onClick={() => mp.moveCard(selectedCard, slot + 1)} aria-label="Move right">&rarr;</button>
                    </div>
                )}
                {myTurn && g.clues >= MAX_CLUES && selectedCard !== null && (
                    <div className="hb-hint">All 8 clue tokens are available, so you can&rsquo;t discard &mdash; give a clue or play.</div>
                )}
                {myTurn && g.clues === 0 && (
                    <div className="hb-hint">No clue tokens left &mdash; play or discard a card.</div>
                )}
            </div>
        );
    }

    public render() {
        const g = this.props.game;
        const { myId } = this.props;
        const idx = g.players.findIndex(p => p.id === myId);
        // Teammates in turn order, starting with whoever plays after me.
        const others = idx === -1 ? g.players
            : [...g.players.slice(idx + 1), ...g.players.slice(0, idx)];
        const me = idx === -1 ? null : g.players[idx];
        const justPlayed = g.lastAction && g.lastAction.type === 'play' && g.lastAction.success ? g.lastAction.card : null;
        return (
            <div className="hanabi-game">
                {this.renderStatus()}
                <Fireworks colors={g.colors} fireworks={g.fireworks} justPlayed={justPlayed} />
                {this.renderLastMove()}
                <div className="hb-seats">
                    {others.map(p => this.renderTeammate(p))}
                </div>
                {me && this.renderMyHand(me)}
            </div>
        );
    }
}

// ===========================================================================
// Side panels
// ===========================================================================

export const HanabiDiscardsView: React.FC<{ game: ViewState }> = ({ game }) => {
    const sorted = [...game.discard].sort((a, b) =>
        game.colors.indexOf(a.color) - game.colors.indexOf(b.color) || a.value - b.value);
    return (
        <div className="hb-panel">
            <h3>Cards left</h3>
            <p className="hb-muted">
                Each pip is one copy: hollow pips are discarded. <span className="hb-key is-critical">Last copy</span>{' '}
                <span className="hb-key is-lost">Can no longer be played</span>{' '}
                <span className="hb-key is-played">On the firework</span>
            </p>
            <DiscardGrid variant={game.variant} colors={game.colors} discard={game.discard} fireworks={game.fireworks} />
            <h3>Discard pile ({game.discard.length})</h3>
            {sorted.length === 0 ? <p className="hb-muted">Nothing discarded yet.</p> : (
                <div className="hb-discard-pile">
                    {sorted.map(c => <HCard key={c.id} color={c.color} value={c.value} size="sm" />)}
                </div>
            )}
        </div>
    );
};

export const HanabiLogView: React.FC<{ game: ViewState }> = ({ game }) => (
    <div className="hb-panel">
        <h3>Log</h3>
        <ol className="hb-log">
            {[...game.log].reverse().map(e => (
                <li key={e.id} className={`k-${e.kind}`}>
                    <span className="hb-log-turn">{e.turn + 1}</span>{e.text}
                </li>
            ))}
        </ol>
    </div>
);

export const HanabiGameOverView: React.FC<HanabiProps> = (props) => {
    const g = props.game;
    const mp = props.MP;
    const headline = g.result === 'fuses' ? 'Kaboom.' : g.result === 'perfect' ? 'Perfect show!' : 'The show is over';
    return (
        <div className="hanabi-game">
            <div className={`hb-gameover r-${g.result}`}>
                <h2>{headline}</h2>
                <div className="hb-final-score">{g.score}<small>/{g.maxScore}</small></div>
                <p>{g.result === 'fuses' ? 'The third fuse burned, so the fireworks score nothing.' : ratingFor(g.score, g.maxScore)}</p>
                {props.isHost && (
                    <div className="hb-btn-row">
                        <button type="button" className="hb-btn is-primary" onClick={() => mp.restartGame()}>Play again</button>
                        <button type="button" className="hb-btn" onClick={() => mp.backToLobby()}>Back to lobby</button>
                    </div>
                )}
            </div>
            <Fireworks colors={g.colors} fireworks={g.fireworks} />
            <div className="hb-seats">
                {g.players.map(p => (
                    <div key={p.id} className="hb-seat">
                        <div className="hb-seat-head is-static">
                            <PlayerTag name={props.names[p.id]} accent={props.accents[p.id]} you={p.id === props.myId} />
                        </div>
                        <div className="hb-hand">
                            {p.cards.map(c => <HCard key={c.id} color={c.color} value={c.value} size="md" />)}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

// ===========================================================================
// Main page (gameshell wrapper)
// ===========================================================================

export class HanabiMainPage extends React.Component<HanabiProps, {}> {
    public render() {
        const mp = this.props.MP;
        const g = this.props.game;
        if (!g || !this.props.names) return null;
        const over = g.phase === Phase.Over;
        const myTurn = !over && g.currentPlayerId === this.props.myId;

        const links: any = {
            'home': {
                'icon': 'rocket', 'label': 'Table',
                'view': over ? <HanabiGameOverView {...this.props} /> : <HanabiTable {...this.props} />
            },
            'discards': { 'icon': 'trash', 'label': 'Discards', 'view': <HanabiDiscardsView game={g} /> },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <HanabiLogView game={g} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <HanabiRulesView /> }
        };

        if (this.props.isHost) {
            links['settings'] = {
                'icon': 'cogs', 'label': 'Host',
                'view': (
                    <div className="hb-panel hb-center">
                        <h3>Host controls</h3>
                        <p className="hb-muted">Restarting deals a fresh game with the same players and deck.</p>
                        <div className="hb-btn-row is-center">
                            <button type="button" className="hb-btn is-danger" onClick={() => mp.restartGame()}>Restart game</button>
                            <button type="button" className="hb-btn" onClick={() => mp.backToLobby()}>Back to lobby</button>
                        </div>
                    </div>
                )
            };
        }

        const toast = this.props.toast;
        let toastNotification = null;
        if (toast) {
            const sound = toast.kind === 'misplay' ? ScratchSound
                : myTurn ? BellSound
                    : toast.kind === 'play' ? CoinFewSound
                        : toast.kind === 'clue' && toast.targetsMe ? CoinManySound
                            : SoftSound;
            toastNotification = { ...toast, sound };
        }

        const topBar = over ? `Score ${g.score}/${g.maxScore}` : `💡${g.clues} · 🔥${g.fuses} · ${g.score}/${g.maxScore}`;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': topBar,
            'roomClassName': myTurn ? 'attention-bg' : '',
            'toastNotification': toastNotification
        });
    }
}
