/**
 * HanabiViews.tsx — lobby, table and main page for Hanabi.
 *
 * The table, top to bottom: status, the fireworks, the last move, teammates'
 * hands (tap one to give a clue), your own hand, and the action bar. Wide
 * containers put teammates beside the show. UI-only staging (a selected card, a
 * drafted clue) lives in component state; everything else comes from the host.
 * Sounds and one-off motion are driven by changes to `game.lastAction`.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerInline } from '../../lobby/players';
import {
    Variant, VARIANT_INFO, ViewState, ViewPlayer, ViewCard, Clue, Phase, VALUES, MAX_CLUES, MAX_FUSES, BASE_COLORS, Color,
    clueTouches, nameableColors, colorName, ratingFor, copiesOf, colorsFor
} from '../HanabiGameState';
import sfx, { synth } from '../HanabiSound';
import { Chip, cx, DiscardGrid, Dots, EntryLine, Fireworks, HCard, Icon, Suit, Ticker, Tokens, tone } from './HanabiBits';
import { HanabiRulesView } from './HanabiRules';

const GAME_NAME = 'Hanabi';

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    variant: Variant;
    playerCount?: number;
}

const Hero: React.FC = () => (
    <div className="hb-hero" aria-hidden="true">
        {BASE_COLORS.map((c, i) => (
            <span key={c} className="hb-hero-card" style={{ '--r': `${(i - 2) * 9}deg`, '--y': `${Math.abs(i - 2) * 7}px`, '--i': i } as React.CSSProperties}>
                <HCard color={c} value={i + 1} />
            </span>
        ))}
    </div>
);

const VariantPicker: React.FC<{ variant: Variant; onPick?: (v: Variant) => void }> = ({ variant, onPick }) => (
    <div className="hb-variants" role="radiogroup" aria-label="Deck">
        <h3>Deck</h3>
        {Object.values(Variant).map(v => (
            <button key={v} type="button" role="radio" aria-checked={v === variant}
                className={cx('hb-variant', v === variant && 'on')}
                disabled={!onPick}
                onClick={onPick ? () => { sfx.tap(); onPick(v); } : undefined}>
                <span className="hb-variant-suits">{colorsFor(v).map(c => <Suit key={c} color={c} size={16} />)}</span>
                <b>{VARIANT_INFO[v].name}</b>
                <small>{VARIANT_INFO[v].blurb}</small>
                {v === variant && <span className="hb-tick"><Icon id="check" size={11} color="#ffffff" /></span>}
            </button>
        ))}
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({ MP: mp, variant, playerCount, host }) => {
    const n = playerCount || 1;
    const ok = n >= 2 && n <= 5;
    return (
        <div className="hb-page hb-lobby">
            <Hero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className="hb-lobby-note">
                {!ok
                    ? (n < 2 ? 'Hanabi needs 2 to 5 players. Waiting for someone to join.' : `Hanabi is for 2 to 5 players, and there are ${n} here.`)
                    : host ? `${n} players. Start whenever everyone is in.` : 'Waiting for the host to start.'}
            </p>
            <VariantPicker variant={variant || Variant.Classic} onPick={host ? (v) => mp.setVariant(v) : undefined} />
        </div>
    );
};

export class HanabiHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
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
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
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
    people: People;
    myId: string;
    isHost: boolean;
}

interface TableState {
    selectedCard: number | null;
    target: string | null;
    clue: Clue | null;
}

const sameClue = (a: Clue | null, b: Clue) =>
    !!a && a.kind === b.kind && (a.kind === 'color' ? a.color === (b as any).color : a.value === (b as any).value);

const clueLabel = (c: Clue, n: number) =>
    c.kind === 'color' ? `${n} ${colorName(c.color)}` : `${n === 1 ? 'one' : n} ${c.value}${n === 1 ? '' : 's'}`;

/** The latest move, for as long as its animation should play on this screen. */
const liveAction = (p: HanabiProps) => {
    const a = p.game.lastAction;
    return a && fresh(p.myId, `${p.game.gameId}-a${a.id}`) ? a : null;
};

const Status: React.FC<HanabiProps> = ({ game: g }) => (
    <div className="hb-status hb-panel">
        <Tokens kind="clue" n={g.clues} />
        <Tokens kind="fuse" n={g.fuses} />
        <span className={cx('hb-stat', g.deckSize <= 5 && 'low')} title={`${g.deckSize} cards left in the deck`}>
            <Icon id="deck" size={18} /><b key={g.deckSize}>{g.deckSize}</b>
        </span>
        <span className="hb-stat score" title={`Score ${g.score} of ${g.maxScore}`}>
            <Icon id="burst" size={20} /><b key={g.score}>{g.score}</b><small>/{g.maxScore}</small>
            <span className="hb-meter"><i style={{ width: `${100 * g.score / g.maxScore}%` }} /></span>
        </span>
    </div>
);

export class HanabiTable extends React.Component<HanabiProps, TableState> {
    constructor(props: HanabiProps) {
        super(props);
        this.state = { selectedCard: null, target: null, clue: null };
    }

    public componentDidUpdate(prev: HanabiProps) {
        const g = this.props.game;
        if (prev.game.gameId !== g.gameId) {
            this.setState({ selectedCard: null, target: null, clue: null });
            return;
        }
        const a = prev.game.lastAction ? prev.game.lastAction.id : 0;
        const b = g.lastAction ? g.lastAction.id : 0;
        if (a !== b) {
            const mine = g.players.find(p => p.id === this.props.myId);
            const held = mine && mine.cards.some(c => c.id === this.state.selectedCard);
            this.setState({ target: null, clue: null, selectedCard: held ? this.state.selectedCard : null });
        }
    }

    private myTurn(): boolean {
        const g = this.props.game;
        return g.phase === Phase.Playing && g.currentPlayerId === this.props.myId;
    }

    private canClue(): boolean {
        return this.myTurn() && this.props.game.clues > 0;
    }

    private pickTarget(pid: string) {
        if (!this.canClue()) return;
        sfx.tap();
        this.setState({ target: this.state.target === pid ? null : pid, clue: null, selectedCard: null });
    }

    /** Tapping a teammate's card drafts its colour, then its number, then nothing. */
    private tapTheirCard(pid: string, card: ViewCard) {
        if (!this.canClue()) return;
        const g = this.props.game;
        const color = card.color as Color;
        const options: Clue[] = [];
        if (nameableColors(g.variant).indexOf(color) !== -1) options.push({ kind: 'color', color });
        options.push({ kind: 'value', value: card.value as number });
        const at = this.state.target === pid ? options.findIndex(o => sameClue(this.state.clue, o)) : -1;
        sfx.tap();
        this.setState({ target: pid, clue: options[at + 1] || null, selectedCard: null });
    }

    private ringFor(pid: string, cardId: number): string | null {
        const { game: g, people } = this.props;
        const a = g.lastAction;
        if (!a || a.type !== 'clue' || a.targetId !== pid || !a.touched || a.touched.indexOf(cardId) === -1) return null;
        return people[a.playerId] ? people[a.playerId].accent : '#f0a93b';
    }

    private isNew(cardId: number): boolean {
        return fresh(this.props.myId, `${this.props.game.gameId}-c${cardId}`, 1200);
    }

    private renderTeammate(p: ViewPlayer) {
        const { game: g, people } = this.props;
        const { target, clue } = this.state;
        const who = people[p.id];
        const isTarget = target === p.id;
        const acting = g.currentPlayerId === p.id;
        const canClue = this.canClue();
        return (
            <div key={p.id} className={cx('hb-seat hb-panel', isTarget && 'is-target', acting && 'is-acting', `n${p.cards.length > 4 ? 5 : 4}`)}
                style={{ '--acc': who ? who.accent : '#c9c3dd' } as React.CSSProperties}>
                <div className="hb-seat-head">
                    <PlayerInline p={who} size={28} />
                    {acting && <Dots />}
                    {canClue && (
                        <button type="button" className={cx('hb-btn small', isTarget ? 'ghost' : 'tint hb-cluebtn')} onClick={() => this.pickTarget(p.id)}
                            aria-label={isTarget ? 'Cancel' : `Give ${who ? who.name : 'them'} a clue`}>
                            {isTarget ? 'Cancel' : <><Icon id="clue" size={15} bg="#e6f0fb" /><span>Clue</span></>}
                        </button>
                    )}
                </div>
                <div className="hb-hand">
                    {p.cards.map((c, i) => {
                        const hit = isTarget && !!clue && clueTouches(g.variant, c as any, clue);
                        return (
                            <HCard key={c.id} color={c.color} value={c.value} know={c.know} colors={g.colors} index={i}
                                ring={isTarget && clue ? null : this.ringFor(p.id, c.id)} deal={this.isNew(c.id)}
                                preview={hit} dim={isTarget && !!clue && !hit}
                                label={`${colorName(c.color as Color)} ${c.value}`}
                                onClick={canClue ? () => this.tapTheirCard(p.id, c) : undefined} />
                        );
                    })}
                </div>
                {isTarget && this.renderClueBar(p)}
            </div>
        );
    }

    private renderClueBar(p: ViewPlayer) {
        const g = this.props.game;
        const { clue } = this.state;
        const name = this.props.people[p.id] ? this.props.people[p.id].name : 'them';
        const count = (c: Clue) => p.cards.filter(card => clueTouches(g.variant, card as any, c)).length;
        const option = (c: Clue, key: string, label: React.ReactNode, text: string) => {
            const n = count(c);
            const on = sameClue(clue, c);
            return (
                <button key={key} type="button" className={cx('hb-opt', c.kind, on && 'on')}
                    style={c.kind === 'color' ? tone(c.color) : undefined}
                    disabled={n === 0} aria-pressed={on} aria-label={`${text}, points at ${n}`}
                    onClick={() => { sfx.tap(); this.setState({ clue: on ? null : c }); }}>
                    {label}
                </button>
            );
        };
        return (
            <div className="hb-cluebar">
                <div className="hb-opts">
                    {nameableColors(g.variant).map(color => option({ kind: 'color', color }, color, <Suit color={color} size={24} />, colorName(color)))}
                </div>
                <div className="hb-opts">
                    {VALUES.map(value => option({ kind: 'value', value }, `v${value}`, value, `${value}s`))}
                </div>
                <button type="button" className="hb-btn primary block" disabled={!clue}
                    onClick={() => clue && this.props.MP.giveClue(p.id, clue)}>
                    {clue ? <><Icon id="clue" size={17} color="#ffffff" bg="#5b5396" />Tell {name}: {clueLabel(clue, count(clue))}</> : 'Pick a colour or a number'}
                </button>
            </div>
        );
    }

    private renderMine(me: ViewPlayer) {
        const { game: g, people, MP: mp } = this.props;
        const { selectedCard } = this.state;
        const mine = this.myTurn();
        const slot = me.cards.findIndex(c => c.id === selectedCard);
        const full = g.clues >= MAX_CLUES;
        const who = people[me.id];
        const select = (id: number) => {
            sfx.tap();
            this.setState({ selectedCard: selectedCard === id ? null : id, target: null, clue: null });
        };

        let hint: React.ReactNode;
        if (!mine) hint = <><PlayerInline p={people[g.currentPlayerId]} size={22} /><span>is choosing</span><Dots /></>;
        else if (g.clues === 0) hint = <span><b>Your turn.</b> No clue tokens left, so play or discard a card.</span>;
        else if (full) hint = <span><b>Your turn.</b> Tap a card to play it, or a teammate to give a clue.</span>;
        else hint = <span><b>Your turn.</b> Tap a card to play or discard it, or a teammate to give a clue.</span>;

        return (
            <div className={cx('hb-mine hb-panel', mine && 'is-acting')} style={{ '--acc': who ? who.accent : '#c9c3dd' } as React.CSSProperties}>
                <div className="hb-seat-head">
                    <PlayerInline p={who} size={28}>Your hand</PlayerInline>
                    {g.finalTurnsLeft !== null && (
                        <span className="hb-final"><Icon id="hourglass" size={14} bg="#fdeedd" />{g.finalTurnsLeft === 1 ? 'Last turn' : `${g.finalTurnsLeft} turns left`}</span>
                    )}
                </div>
                <div className="hb-hand big">
                    {me.cards.map((c, i) => (
                        <HCard key={c.id} color={null} value={null} know={c.know} colors={g.colors} index={i}
                            selected={selectedCard === c.id} ring={this.ringFor(me.id, c.id)} deal={this.isNew(c.id)}
                            label={`Your card in slot ${i + 1}`}
                            onClick={() => select(c.id)} />
                    ))}
                </div>
                <div className={cx('hb-action', mine && 'mine')}>
                    {slot === -1 ? <p className="hb-hint">{hint}</p> : (
                        <div className="hb-action-row" key={selectedCard}>
                            <button type="button" className="hb-btn round" disabled={slot === 0} aria-label="Move this card left"
                                onClick={() => { sfx.move(); mp.moveCard(selectedCard, slot - 1); }}><Icon id="left" size={16} /></button>
                            <button type="button" className="hb-btn primary grow" disabled={!mine} onClick={() => mp.playCard(selectedCard)}>
                                <Icon id="play" size={18} color="#ffffff" bg="#5b5396" />Play
                            </button>
                            <button type="button" className="hb-btn tint grow" disabled={!mine || full} onClick={() => mp.discardCard(selectedCard)}>
                                <Icon id="discard" size={17} />Discard
                            </button>
                            <button type="button" className="hb-btn round" disabled={slot === me.cards.length - 1} aria-label="Move this card right"
                                onClick={() => { sfx.move(); mp.moveCard(selectedCard, slot + 1); }}><Icon id="right" size={16} /></button>
                            <p className="hb-hint small">
                                {!mine ? 'Not your turn yet. You can still rearrange your hand.'
                                    : full ? 'All 8 clue tokens are available, so you can’t discard.'
                                        : <>Discarding brings back <span className="hb-gain clue">+1<Icon id="clue" size={13} /></span></>}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    public render() {
        const { game: g, myId, people } = this.props;
        const idx = g.players.findIndex(p => p.id === myId);
        // Teammates in turn order, starting with whoever plays after me.
        const others = idx === -1 ? g.players : [...g.players.slice(idx + 1), ...g.players.slice(0, idx)];
        const live = liveAction(this.props);
        return (
            <div className="hb-page hb-table">
                <div className="hb-cols">
                    <div className="hb-show">
                        <Status {...this.props} />
                        <Fireworks key={live ? live.id : 'still'} colors={g.colors} fireworks={g.fireworks} live={live} />
                        <Ticker a={g.lastAction} first={g.currentPlayerId} people={people} me={myId} players={g.players.length} />
                    </div>
                    <div className="hb-seats">{others.map(p => this.renderTeammate(p))}</div>
                    {idx !== -1 && this.renderMine(g.players[idx])}
                </div>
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
    const lost = game.colors.filter(c => VALUES.some(v => v > game.fireworks[c]
        && game.discard.filter(d => d.color === c && d.value === v).length >= copiesOf(game.variant, c, v)));
    return (
        <div className="hb-page">
            <div className="hb-panel">
                <h3>Still to come</h3>
                <p className="hb-key">
                    <span><i className="hb-pips"><i className="on" /><i /></i> copies left</span>
                    <span className="critical">last copy</span>
                    <span className="played"><Icon id="check" size={11} /> played</span>
                    <span className="lost"><Icon id="cross" size={9} /> can&rsquo;t be played</span>
                </p>
                <DiscardGrid variant={game.variant} colors={game.colors} discard={game.discard} fireworks={game.fireworks} />
                {lost.length > 0 && (
                    <p className="hb-muted hb-inline">Can&rsquo;t be finished any more: {lost.map(c => <Suit key={c} color={c} size={18} />)}</p>
                )}
            </div>
            <div className="hb-panel">
                <h3>Discarded <small>{game.discard.length}</small></h3>
                {sorted.length === 0 ? <p className="hb-muted">Nothing yet.</p> : (
                    <div className="hb-pile">{sorted.map(c => <Chip key={c.id} color={c.color} value={c.value} size={18} />)}</div>
                )}
            </div>
        </div>
    );
};

export const HanabiLogView: React.FC<HanabiProps> = ({ game, people, myId }) => (
    <div className="hb-page">
        <div className="hb-panel">
            <h3>Log</h3>
            <ol className="hb-log">
                {[...game.log].reverse().map(e => (
                    <li key={e.id} className={e.kind}>
                        <span className="hb-log-turn">{e.turn + 1}</span>
                        <span className="hb-log-line"><EntryLine e={e} people={people} me={myId} players={game.players.length} /></span>
                    </li>
                ))}
            </ol>
        </div>
    </div>
);

export const HanabiGameOverView: React.FC<HanabiProps> = (props) => {
    const { game: g, people, myId, MP: mp } = props;
    const headline = g.result === 'fuses' ? 'The show fizzles out' : g.result === 'perfect' ? 'A perfect show' : 'The show is over';
    const isNew = fresh(myId, `${g.gameId}-over`, 6000);
    return (
        <div className="hb-page hb-over">
            <div className={cx('hb-panel hb-result', String(g.result))}>
                <h2>{headline}</h2>
                <div className="hb-result-score"><b>{g.score}</b><small>/{g.maxScore}</small></div>
                <span className="hb-meter wide"><i style={{ width: `${100 * g.score / g.maxScore}%` }} /></span>
                <p>{g.result === 'fuses' ? 'The third fuse burned, so the fireworks score nothing.' : ratingFor(g.score, g.maxScore)}</p>
                {props.isHost
                    ? (
                        <div className="hb-btns">
                            <button type="button" className="hb-btn primary" onClick={() => mp.restartGame()}>Play again</button>
                            <button type="button" className="hb-btn ghost" onClick={() => mp.backToLobby()}>Back to lobby</button>
                        </div>
                    )
                    : <p className="hb-muted">Waiting for the host to start another show.</p>}
            </div>
            <Fireworks colors={g.colors} fireworks={g.fireworks} finale={isNew && g.result !== 'fuses'} />
            <Ticker a={g.lastAction} first={g.currentPlayerId} people={people} me={myId} players={g.players.length} />
            <div className="hb-seats">
                {g.players.map(p => (
                    <div key={p.id} className={cx('hb-seat hb-panel', `n${p.cards.length > 4 ? 5 : 4}`)}
                        style={{ '--acc': people[p.id] ? people[p.id].accent : '#c9c3dd' } as React.CSSProperties}>
                        <div className="hb-seat-head"><PlayerInline p={people[p.id]} me={p.id === myId} size={28} /></div>
                        <div className="hb-hand">{p.cards.map((c, i) => <HCard key={c.id} color={c.color} value={c.value} index={i} />)}</div>
                    </div>
                ))}
            </div>
        </div>
    );
};

const SettingsView: React.FC<HanabiProps> = ({ isHost, MP: mp, game }) => (
    <div className="hb-page hb-settings">
        <div className="hb-panel">
            <h3>Sound</h3>
            <MuteToggle synth={synth} className="hb-btn tint" label={true} />
        </div>
        <div className="hb-panel">
            <h3>Deck</h3>
            <p className="hb-inline">{game.colors.map(c => <Suit key={c} color={c} size={18} />)}<b>{VARIANT_INFO[game.variant].name}</b></p>
            <p className="hb-muted">{VARIANT_INFO[game.variant].blurb}</p>
        </div>
        {isHost && (
            <div className="hb-panel">
                <h3>Host</h3>
                <div className="hb-btns">
                    <button type="button" className="hb-btn" onClick={() => { if (window.confirm('Deal a fresh game with the same players?')) mp.restartGame(); }}>Restart game</button>
                    <button type="button" className="hb-btn ghost" onClick={() => { if (window.confirm('End this game and go back to the lobby?')) mp.backToLobby(); }}>Back to lobby</button>
                </div>
            </div>
        )}
    </div>
);

// ===========================================================================
// Main page (gameshell wrapper)
// ===========================================================================

export class HanabiMainPage extends React.Component<HanabiProps, {}> {
    private timers: any[] = [];

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentDidUpdate(prev: HanabiProps) {
        const a = prev.game, b = this.props.game;
        if (!a || !b) return;
        const me = this.props.myId;
        if (a.gameId !== b.gameId) {
            if (b.currentPlayerId === me) this.later(() => sfx.turn(), 900);
            return;
        }
        const move = b.lastAction;
        if (!move || (a.lastAction && a.lastAction.id === move.id)) return;

        if (move.type === 'clue') sfx.clue(move.touched ? move.touched.length : 1);
        else if (move.type === 'discard') sfx.discard();
        else if (move.success && move.card) sfx.launch(move.card.value, !!move.complete);
        else sfx.misplay();

        if (b.phase === Phase.Over) {
            this.later(() => (b.result === 'fuses' ? sfx.lose() : sfx.finale(b.score >= b.maxScore * 0.8)), 1000);
            return;
        }
        if (a.finalTurnsLeft === null && b.finalTurnsLeft !== null) this.later(() => sfx.lastRound(), 700);
        if (b.currentPlayerId === me) this.later(() => sfx.turn(), 1100);
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    public render() {
        const mp = this.props.MP;
        const g = this.props.game;
        if (!g || !this.props.people) return null;
        const over = g.phase === Phase.Over;
        const myTurn = !over && g.currentPlayerId === this.props.myId;

        const links: any = {
            'home': {
                'icon': 'rocket', 'label': over ? 'Result' : 'Show',
                'view': over ? <HanabiGameOverView {...this.props} /> : <HanabiTable {...this.props} />
            },
            'discards': { 'icon': 'trash', 'label': 'Discards', 'view': <HanabiDiscardsView game={g} /> },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <HanabiLogView {...this.props} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <HanabiRulesView /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <SettingsView {...this.props} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': (
                <span className="hb-topbar">
                    {!over && <span title="Clue tokens"><Icon id="clue" size={15} color="#ffffff" bg="#353535" />{g.clues}</span>}
                    {!over && <span title={`Fuses left of ${MAX_FUSES}`}><Icon id="fuse" size={15} color="#ffffff" bg="#353535" />{g.fuses}</span>}
                    <span title="Score"><Icon id="burst" size={16} color="#ffffff" bg="#353535" />{g.score}</span>
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': myTurn ? 'attention-bg' : ''
        });
    }
}
