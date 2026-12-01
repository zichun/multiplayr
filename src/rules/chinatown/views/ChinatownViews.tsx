/**
 * ChinatownViews.tsx - Lobby + main arena for Chinatown.
 *
 * The arena is one screen whose action panel changes with the phase:
 *   Select -> pick building deeds to keep
 *   Trade  -> deal desk + open offers (tap buildings on the map to add them to a deal)
 *   Place  -> pick a tile, tap your empty buildings (income gain shown on each)
 *   Income -> year summary
 * UI-only staging (selected deeds, the deal being drafted) lives in component
 * state; everything authoritative comes from host props.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import {
    Board, ShopType, SHOPS, SHOP_TYPES, TileCounts, ADJ, incomeOf, placementGain, fmtMoney, ROUNDS,
    YEAR_ANIMALS, totalTiles
} from '../ChinatownData';
import { Phase, PublicPlayer, Trade, TradeSide, GameEvent, sideIsEmpty } from '../ChinatownGameState';
import {
    BoardView, CellDecoration, ShopTile, BuildingCard, PlayerChip, Money, Stepper,
    accentMap, completeBuildingIds
} from './ChinatownBits';
import {
    ChinatownRulesView, ChinatownPlayersView, ChinatownLogView, ChinatownIncomeView,
    ChinatownGameOverView, HandRow, BusinessList
} from './ChinatownPanels';
import { businessesOf } from '../ChinatownData';
import CoinFewSound from '../../../sounds/coin_few.mp3';
import CoinManySound from '../../../sounds/coin_many.mp3';
import BellSound from '../../../sounds/microwave_bell.mp3';
import SoftSound from '../../../sounds/softnotification.mp3';

const GAME_NAME = 'Chinatown';

// ===========================================================================
// Lobby
// ===========================================================================

export class ChinatownHostLobby extends React.Component<ViewPropsInterface, {}> {
    public render() {
        const mp = this.props.MP;
        const playerCount = mp.playersCount() + 1;
        const ok = playerCount >= 3 && playerCount <= 5;
        const links = {
            'home': {
                'icon': 'home',
                'label': 'Lobby',
                'view': (
                    <div className="chinatown-game">
                        {mp.getPluginView('lobby', 'SetNameWithLobby')}
                        {!ok && (
                            <div className="ct-lobby-note">
                                Chinatown is for 3&ndash;5 players. Currently {playerCount} in the lobby.
                            </div>
                        )}
                    </div>
                )
            },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class ChinatownClientLobby extends React.Component<ViewPropsInterface, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': {
                'icon': 'id-card',
                'label': 'Lobby',
                'view': (
                    <div className="chinatown-game">
                        {mp.getPluginView('lobby', 'SetNameWithLobby')}
                        <div className="ct-wait is-banner">Waiting for the host to start&hellip;</div>
                    </div>
                )
            },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Props
// ===========================================================================

export interface ChinatownProps extends ViewPropsInterface {
    phase: Phase;
    round: number;
    year: number;
    board: Board;
    players: PublicPlayer[];
    trades: Trade[];
    log: GameEvent[];
    deal: { dealt: number; kept: number; tiles: number };
    deckSize: number;
    bagSize: number;
    winnerIds: string[];
    isHost: boolean;
    myId: string;
    myMoney: number;
    myDealt: number[];
    myKept: number[] | null;
    myPlaced: number[];
    toast: any;
}

interface Draft {
    to: string | null;
    give: TradeSide;
    get: TradeSide;
    cash: number;           // > 0: I pay, < 0: they pay
    replaces: number | null;
}

const emptyDraft = (): Draft => ({
    to: null,
    give: { buildings: [], tiles: {}, money: 0 },
    get: { buildings: [], tiles: {}, money: 0 },
    cash: 0,
    replaces: null
});

interface ArenaState {
    keep: number[];
    placeShop: ShopType | null;
    placeTarget: number | null;
    draft: Draft;
    focus: number[];
}

/** Does this player still need to act in the current phase? */
export const needsAction = (props: ChinatownProps): boolean => {
    const me = props.players.find(p => p.id === props.myId);
    if (!me) return false;
    switch (props.phase) {
        case Phase.Select: return !props.myKept;
        case Phase.Trade:
            return props.trades.some(t => t.status === 'open' && t.parties.indexOf(props.myId) !== -1
                && t.accepted.indexOf(props.myId) === -1) || !me.tradeDone;
        case Phase.Place: return !me.placeDone;
        case Phase.Income: return !me.ready;
        default: return false;
    }
};

/** Board after applying a 2-party trade's building transfers. */
const boardAfter = (board: Board, moves: { ids: number[]; to: string }[]): Board => {
    const copy = board.map(c => ({ ...c }));
    for (const m of moves) for (const id of m.ids) copy[id] = { ...copy[id], owner: m.to };
    return copy;
};

// ===========================================================================
// Arena
// ===========================================================================

export class ChinatownArena extends React.Component<ChinatownProps, ArenaState> {
    private deskRef = React.createRef<HTMLDivElement>();
    private offersRef = React.createRef<HTMLDivElement>();

    constructor(props: ChinatownProps) {
        super(props);
        this.state = { keep: [], placeShop: null, placeTarget: null, draft: emptyDraft(), focus: [] };
    }

    public componentDidUpdate(prev: ChinatownProps) {
        if (prev.phase !== this.props.phase || prev.round !== this.props.round) {
            this.setState({ keep: [], placeShop: null, placeTarget: null, draft: emptyDraft(), focus: [] });
            return;
        }
        if (prev.board !== this.props.board || prev.players !== this.props.players) {
            this.sanitiseDraft();
            const s = this.state.placeShop;
            if (s && !(this.myHand()[s] > 0)) this.setState({ placeShop: null });
        }
    }

    // ---- helpers ----------------------------------------------------------

    private me(): PublicPlayer | undefined {
        return this.props.players.find(p => p.id === this.props.myId);
    }

    private player(id: string | null): PublicPlayer | undefined {
        return this.props.players.find(p => p.id === id);
    }

    private myHand(): TileCounts {
        const me = this.me();
        return (me ? me.hand : {}) as TileCounts;
    }

    private ownerOf(id: number): string | null {
        const c = this.props.board[id];
        return c ? c.owner : null;
    }

    private sanitiseDraft() {
        const d = this.state.draft;
        const them = this.player(d.to);
        const myHand = this.myHand();
        const give = {
            ...d.give,
            buildings: d.give.buildings.filter(id => this.ownerOf(id) === this.props.myId),
            tiles: { ...d.give.tiles }
        };
        const get = {
            ...d.get,
            buildings: d.get.buildings.filter(id => d.to && this.ownerOf(id) === d.to),
            tiles: { ...d.get.tiles }
        };
        for (const t of SHOP_TYPES) {
            if ((give.tiles[t] || 0) > (myHand[t] || 0)) give.tiles[t] = myHand[t] || 0;
            if (them && (get.tiles[t] || 0) > (them.hand[t] || 0)) get.tiles[t] = them.hand[t] || 0;
        }
        const cash = Math.min(d.cash, this.props.myMoney);
        const changed = give.buildings.length !== d.give.buildings.length || get.buildings.length !== d.get.buildings.length
            || cash !== d.cash || SHOP_TYPES.some(t => (give.tiles[t] || 0) !== (d.give.tiles[t] || 0) || (get.tiles[t] || 0) !== (d.get.tiles[t] || 0));
        let replaces = d.replaces;
        if (replaces !== null) {
            const t = this.props.trades.find(x => x.id === replaces);
            if (!t || t.status !== 'open') replaces = null;
        }
        if (changed || replaces !== d.replaces) {
            this.setState({ draft: { ...d, give, get, cash, replaces } });
        }
    }

    private scrollTo(ref: React.RefObject<HTMLDivElement>) {
        if (ref.current && ref.current.scrollIntoView) {
            ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    // ---- board interaction --------------------------------------------------

    private onCell(id: number) {
        const { phase, myId } = this.props;
        const owner = this.ownerOf(id);

        if (phase === Phase.Select) {
            if (this.props.myKept || this.props.myDealt.indexOf(id) === -1) return;
            this.toggleKeep(id);
            return;
        }

        if (phase === Phase.Trade) {
            if (!owner) return;
            const d = this.state.draft;
            if (owner === myId) {
                const has = d.give.buildings.indexOf(id) !== -1;
                const buildings = has ? d.give.buildings.filter(x => x !== id) : [...d.give.buildings, id];
                this.setState({ draft: { ...d, give: { ...d.give, buildings } } });
            } else {
                if (d.to && d.to !== owner) {
                    // Switching partner: keep what I give, reset what I ask for.
                    this.setState({ draft: { ...d, to: owner, get: { buildings: [id], tiles: {}, money: 0 }, cash: Math.max(0, d.cash), replaces: null } });
                    return;
                }
                const has = d.get.buildings.indexOf(id) !== -1;
                const buildings = has ? d.get.buildings.filter(x => x !== id) : [...d.get.buildings, id];
                this.setState({ draft: { ...d, to: owner, get: { ...d.get, buildings } } });
            }
            return;
        }

        if (phase === Phase.Place) {
            const me = this.me();
            if (!me || me.placeDone) return;
            if (this.props.myPlaced.indexOf(id) !== -1) {
                this.props.MP.undoPlace(id);
                return;
            }
            const cell = this.props.board[id];
            if (cell.owner !== myId || cell.shop) return;
            if (this.state.placeShop) {
                const shop = this.state.placeShop;
                this.props.MP.placeTile(id, shop);
                const left = (this.myHand()[shop] || 0) - 1;
                this.setState({ placeShop: left > 0 ? shop : null, placeTarget: null });
            } else {
                this.setState({ placeTarget: this.state.placeTarget === id ? null : id });
            }
        }
    }

    private decorate(id: number): CellDecoration | null {
        const { phase, myId, board } = this.props;
        const cell = board[id];
        const cls: string[] = [];
        let badge: string | null = null;
        let clickable = false;

        if (this.state.focus.indexOf(id) !== -1) cls.push('is-focus');

        if (phase === Phase.Select) {
            const dealt = this.props.myDealt.indexOf(id) !== -1;
            const kept = this.props.myKept ? this.props.myKept.indexOf(id) !== -1 : this.state.keep.indexOf(id) !== -1;
            if (dealt) {
                cls.push(kept ? 'is-selected' : 'is-option');
                clickable = !this.props.myKept;
            }
        } else if (phase === Phase.Trade) {
            const d = this.state.draft;
            if (d.give.buildings.indexOf(id) !== -1) { cls.push('is-give'); badge = 'give'; }
            if (d.get.buildings.indexOf(id) !== -1) { cls.push('is-get'); badge = 'get'; }
            clickable = !!cell.owner;
        } else if (phase === Phase.Place) {
            const me = this.me();
            const active = me && !me.placeDone;
            if (this.props.myPlaced.indexOf(id) !== -1) {
                cls.push('is-new');
                clickable = !!active;
                if (active) badge = 'undo';
            } else if (cell.owner === myId && !cell.shop) {
                if (active) {
                    cls.push(this.state.placeTarget === id ? 'is-selected' : 'is-option');
                    clickable = true;
                    if (this.state.placeShop) {
                        const gain = placementGain(board, myId, id, this.state.placeShop);
                        badge = `+${gain}`;
                        if (gain === this.bestGain()) cls.push('is-best');
                    }
                }
            } else if (active) {
                cls.push('is-dim');
            }
        }

        return { className: cls.join(' '), badge, onClick: clickable ? () => this.onCell(id) : undefined };
    }

    private bestGain(): number {
        const shop = this.state.placeShop;
        if (!shop) return -1;
        const { board, myId } = this.props;
        let best = -1;
        for (let id = 1; id < board.length; id++) {
            if (board[id].owner === myId && !board[id].shop) best = Math.max(best, placementGain(board, myId, id, shop));
        }
        return best;
    }

    // ---- select -------------------------------------------------------------

    private toggleKeep(id: number) {
        const keep = this.state.keep;
        if (keep.indexOf(id) !== -1) {
            this.setState({ keep: keep.filter(x => x !== id) });
        } else if (keep.length < this.props.deal.kept) {
            this.setState({ keep: [...keep, id] });
        } else if (this.props.deal.kept === 1) {
            this.setState({ keep: [id] });
        }
    }

    private deedTag(id: number): string | null {
        const { board, myId } = this.props;
        const nbrs = ADJ[id] || [];
        if (nbrs.some(n => board[n].owner === myId)) return 'next to yours';
        const otherDealt = this.props.myDealt.filter(x => x !== id);
        if (nbrs.some(n => otherDealt.indexOf(n) !== -1)) return 'pairs up';
        if (nbrs.some(n => board[n].owner)) return 'near rivals';
        return null;
    }

    private renderSelect() {
        const { myDealt, myKept, deal, players, myId } = this.props;
        const locked = !!myKept;
        const keep = locked ? (myKept as number[]) : this.state.keep;
        const waiting = players.filter(p => !p.locked);
        return (
            <div className="ct-action">
                <div className="ct-action-head">
                    <h3>Choose your deeds</h3>
                    <span className="ct-count">{keep.length}/{deal.kept}</span>
                </div>
                <p className="ct-hint">Keep <strong>{deal.kept}</strong> of the {deal.dealt} buildings dealt to you.
                    They light up on the map. The rest go back in the deck.</p>
                <div className="ct-deed-row">
                    {myDealt.map(id => (
                        <BuildingCard key={id} id={id} selected={keep.indexOf(id) !== -1}
                            tag={this.deedTag(id)} disabled={locked}
                            onClick={locked ? undefined : () => this.toggleKeep(id)} />
                    ))}
                </div>
                {locked ? (
                    <div className="ct-btn-row">
                        <div className="ct-wait">Locked in. Waiting for {waiting.map(p => p.name).join(', ') || 'reveal'}&hellip;</div>
                        <button className="ct-btn" onClick={() => this.props.MP.unchooseBuildings()}>Change</button>
                    </div>
                ) : (
                    <button className="ct-btn is-primary is-block" disabled={keep.length !== deal.kept}
                        onClick={() => this.props.MP.chooseBuildings(keep)}>
                        {keep.length === deal.kept ? `Keep these ${deal.kept}` : `Pick ${deal.kept - keep.length} more`}
                    </button>
                )}
                <StatusRow players={players} myId={myId} isDone={p => p.locked} />
            </div>
        );
    }

    // ---- trade --------------------------------------------------------------

    private setDraft(patch: Partial<Draft>) {
        this.setState({ draft: { ...this.state.draft, ...patch } });
    }

    private setTile(side: 'give' | 'get', shop: ShopType, n: number) {
        const d = this.state.draft;
        const tiles = { ...d[side].tiles, [shop]: n };
        if (!n) delete tiles[shop];
        this.setDraft({ [side]: { ...d[side], tiles } } as any);
    }

    private draftSides(): { give: TradeSide; get: TradeSide } {
        const d = this.state.draft;
        return {
            give: { ...d.give, money: d.cash > 0 ? d.cash : 0 },
            get: { ...d.get, money: d.cash < 0 ? -d.cash : 0 }
        };
    }

    private propose() {
        const d = this.state.draft;
        if (!d.to) return;
        const { give, get } = this.draftSides();
        this.props.MP.proposeTrade(d.to, give, get, d.replaces);
        this.setState({ draft: emptyDraft() });
        setTimeout(() => this.scrollTo(this.offersRef), 50);
    }

    private counter(t: Trade) {
        const other = t.parties.find(x => x !== this.props.myId) as string;
        const mine = t.gives[this.props.myId];
        const theirs = t.gives[other];
        this.setState({
            draft: {
                to: other,
                give: { buildings: [...mine.buildings], tiles: { ...mine.tiles }, money: 0 },
                get: { buildings: [...theirs.buildings], tiles: { ...theirs.tiles }, money: 0 },
                cash: (mine.money || 0) - (theirs.money || 0),
                replaces: t.id
            },
            focus: []
        });
        setTimeout(() => this.scrollTo(this.deskRef), 50);
    }

    /** Income change for me and the other party if buildings move as described. */
    private impact(myGive: number[], myGet: number[], other: string) {
        const { board, myId } = this.props;
        const after = boardAfter(board, [{ ids: myGive, to: other }, { ids: myGet, to: myId }]);
        return {
            mine: [incomeOf(board, myId), incomeOf(after, myId)],
            theirs: [incomeOf(board, other), incomeOf(after, other)]
        };
    }

    private renderSideEditor(side: 'give' | 'get', owner: PublicPlayer) {
        const d = this.state.draft;
        const s = d[side];
        const hand = owner.hand as TileCounts;
        const types = SHOP_TYPES.filter(t => (hand[t] || 0) > 0);
        return (
            <div className={`ct-side is-${side}`}>
                <div className="ct-side-title">{side === 'give' ? 'You give' : `${owner.name} gives`}</div>
                <div className="ct-side-buildings">
                    {s.buildings.length === 0 && <span className="ct-muted">Tap {side === 'give' ? 'your' : 'their'} buildings on the map</span>}
                    {s.buildings.map(id => (
                        <BuildingChip key={id} id={id} board={this.props.board}
                            onRemove={() => this.setDraft({ [side]: { ...s, buildings: s.buildings.filter(x => x !== id) } } as any)} />
                    ))}
                </div>
                {types.length > 0 && (
                    <div className="ct-side-tiles">
                        {types.map(t => (
                            <div key={t} className={`ct-tile-pick ${(s.tiles[t] || 0) > 0 ? 'is-on' : ''}`}>
                                <ShopTile shop={t} size="sm" count={hand[t]} />
                                <Stepper value={s.tiles[t] || 0} min={0} max={hand[t] || 0}
                                    onChange={v => this.setTile(side, t, v)} />
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    private renderDesk() {
        const { players, myId, myMoney } = this.props;
        const d = this.state.draft;
        const me = this.me() as PublicPlayer;
        const others = players.filter(p => p.id !== myId);
        const them = this.player(d.to);
        const { give, get } = this.draftSides();
        const empty = sideIsEmpty(give) && sideIsEmpty(get);
        const impact = them ? this.impact(d.give.buildings, d.get.buildings, them.id) : null;
        const cashLabel = d.cash > 0 ? `You pay ${fmtMoney(d.cash)}` : d.cash < 0 ? `${them ? them.name : 'They'} pays ${fmtMoney(-d.cash)}` : 'No cash';

        return (
            <div className="ct-desk" ref={this.deskRef}>
                <div className="ct-action-head">
                    <h3>{d.replaces ? 'Counter-offer' : 'Make a deal'}</h3>
                    {(!empty || d.to) && <button className="ct-link" onClick={() => this.setState({ draft: emptyDraft() })}>Clear</button>}
                </div>
                <div className="ct-chip-row">
                    {others.map(p => (
                        <PlayerChip key={p.id} player={p} selected={d.to === p.id}
                            onClick={() => this.setDraft(d.to === p.id ? {} : { to: p.id, get: { buildings: [], tiles: {}, money: 0 }, cash: Math.max(0, d.cash), replaces: null })} />
                    ))}
                </div>
                {!them ? (
                    <p className="ct-hint">Pick a player, or tap anyone&rsquo;s building on the map to start a deal.</p>
                ) : (
                    <>
                        <div className="ct-sides">
                            {this.renderSideEditor('give', me)}
                            {this.renderSideEditor('get', them)}
                        </div>
                        <div className="ct-cash-row">
                            <span className="ct-cash-label">Cash</span>
                            <Stepper value={d.cash} min={-990} max={myMoney} step={10}
                                onChange={v => this.setDraft({ cash: v })} label={cashLabel} />
                        </div>
                        {impact && (
                            <div className="ct-impact">
                                <ImpactLine label="Your income" pair={impact.mine} />
                                <ImpactLine label={`${them.name}'s income`} pair={impact.theirs} />
                            </div>
                        )}
                        <button className="ct-btn is-primary is-block" disabled={empty} onClick={() => this.propose()}>
                            {d.replaces ? 'Send counter-offer' : `Offer to ${them.name}`}
                        </button>
                    </>
                )}
            </div>
        );
    }

    private renderOffer(t: Trade) {
        const { myId, players } = this.props;
        const name = (id: string) => (id === myId ? 'You' : (this.player(id) || { name: 'Player' }).name);
        const mine = t.parties.indexOf(myId) !== -1;
        const accepted = t.accepted.indexOf(myId) !== -1;
        const other = t.parties.find(x => x !== myId) as string;
        const open = t.status === 'open';
        const ids = t.parties.reduce((a, pid) => a.concat(t.gives[pid].buildings), [] as number[]);
        const focused = ids.length > 0 && ids.every(id => this.state.focus.indexOf(id) !== -1);
        const impact = mine && open ? this.impact(t.gives[myId].buildings, t.gives[other].buildings, other) : null;
        const needsMe = open && mine && !accepted;
        const statusText: { [k: string]: string } = {
            done: 'Deal done', rejected: 'Declined', cancelled: 'Withdrawn', countered: 'Countered',
            invalid: t.note || 'Fell through', expired: 'Expired'
        };

        return (
            <div key={t.id} className={`ct-offer is-${t.status} ${needsMe ? 'needs-me' : ''} ${focused ? 'is-focused' : ''}`}
                onClick={() => this.setState({ focus: focused ? [] : ids })}>
                <div className="ct-offer-head">
                    <span className="ct-offer-who">
                        {t.parties.map((pid, i) => (
                            <React.Fragment key={pid}>
                                {i > 0 && <span className="ct-offer-arrow">⇄</span>}
                                <span className="ct-dot" style={{ background: (players.find(p => p.id === pid) || { accent: '#999' }).accent }} />
                                {name(pid)}
                            </React.Fragment>
                        ))}
                    </span>
                    <span className="ct-offer-status">{open ? (needsMe ? 'Your call' : 'Open') : statusText[t.status]}</span>
                </div>
                {t.parties.map(pid => (
                    <div key={pid} className="ct-offer-line">
                        <span className="ct-offer-label">{name(pid)} give{pid === myId ? '' : 's'}</span>
                        <SideChips side={t.gives[pid]} board={this.props.board} />
                    </div>
                ))}
                {impact && (
                    <div className="ct-impact is-compact">
                        <ImpactLine label="Your income" pair={impact.mine} />
                    </div>
                )}
                {open && mine && (
                    <div className="ct-offer-actions" onClick={e => e.stopPropagation()}>
                        {!accepted && <button className="ct-btn is-primary is-small" onClick={() => this.props.MP.acceptTrade(t.id)}>Accept</button>}
                        {!accepted && <button className="ct-btn is-small" onClick={() => this.counter(t)}>Counter</button>}
                        {!accepted && <button className="ct-btn is-danger is-small" onClick={() => this.props.MP.rejectTrade(t.id)}>Decline</button>}
                        {accepted && <span className="ct-muted">Waiting for {name(other)}&hellip;</span>}
                        {accepted && <button className="ct-btn is-small" onClick={() => this.props.MP.rejectTrade(t.id)}>Withdraw</button>}
                    </div>
                )}
            </div>
        );
    }

    private renderTrade() {
        const { players, myId, trades } = this.props;
        const me = this.me() as PublicPlayer;
        const open = trades.filter(t => t.status === 'open');
        const incoming = open.filter(t => t.parties.indexOf(myId) !== -1 && t.accepted.indexOf(myId) === -1);
        const outgoing = open.filter(t => t.parties.indexOf(myId) !== -1 && t.accepted.indexOf(myId) !== -1);
        const others = open.filter(t => t.parties.indexOf(myId) === -1);
        const closed = trades.filter(t => t.status !== 'open' && t.round === this.props.round).slice(-6).reverse();

        return (
            <>
                <div className="ct-action">
                    <div className="ct-action-head">
                        <h3>Trading</h3>
                        {incoming.length > 0 && (
                            <button className="ct-pill is-alert" onClick={() => this.scrollTo(this.offersRef)}>
                                {incoming.length} offer{incoming.length > 1 ? 's' : ''} for you
                            </button>
                        )}
                    </div>
                    <p className="ct-hint">Swap buildings, tiles and cash to join shops of the same type. Tap <strong>Done</strong> when
                        you&rsquo;re finished &mdash; a new offer to you reopens trading for you.</p>
                    <button className={`ct-btn is-block ${me.tradeDone ? '' : 'is-primary'}`}
                        onClick={() => this.props.MP.setTradeDone(!me.tradeDone)}>
                        {me.tradeDone ? 'Not done — keep trading' : 'Done trading'}
                    </button>
                    <StatusRow players={players} myId={myId} isDone={p => p.tradeDone} />
                </div>

                {incoming.length === 0 && this.renderDesk()}

                <div className="ct-offers" ref={this.offersRef}>
                    <div className="ct-action-head"><h3>Offers</h3></div>
                    {open.length === 0 && closed.length === 0 && <p className="ct-muted">No offers yet. Be the first to deal.</p>}
                    {incoming.map(t => this.renderOffer(t))}
                    {outgoing.map(t => this.renderOffer(t))}
                    {others.map(t => this.renderOffer(t))}
                    {closed.length > 0 && <div className="ct-subhead">Recent</div>}
                    {closed.map(t => this.renderOffer(t))}
                </div>

                {incoming.length > 0 && this.renderDesk()}
            </>
        );
    }

    // ---- place --------------------------------------------------------------

    private renderPlace() {
        const { players, myId, board } = this.props;
        const me = this.me() as PublicPlayer;
        const hand = this.myHand();
        const types = SHOP_TYPES.filter(t => (hand[t] || 0) > 0);
        const vacant = me.vacantCount;
        const projected = incomeOf(board, myId);
        const target = this.state.placeTarget;

        if (me.placeDone) {
            const waiting = players.filter(p => !p.placeDone);
            return (
                <div className="ct-action">
                    <div className="ct-action-head"><h3>Building done</h3></div>
                    <p className="ct-hint">Income this year: <strong>{fmtMoney(projected)}</strong></p>
                    <div className="ct-btn-row">
                        <div className="ct-wait">Waiting for {waiting.map(p => p.name).join(', ')}&hellip;</div>
                        <button className="ct-btn" onClick={() => this.props.MP.setPlaceDone(false)}>Edit</button>
                    </div>
                    <StatusRow players={players} myId={myId} isDone={p => p.placeDone} />
                </div>
            );
        }

        return (
            <div className="ct-action">
                <div className="ct-action-head">
                    <h3>Build shops</h3>
                    <span className="ct-count">{fmtMoney(projected)}/yr</span>
                </div>
                {types.length === 0 || vacant === 0 ? (
                    <p className="ct-hint">{types.length === 0 ? 'You have no tiles to build.' : 'You have no empty buildings.'}</p>
                ) : target ? (
                    <p className="ct-hint">Build on <strong>#{target}</strong> &mdash; pick a tile:</p>
                ) : (
                    <p className="ct-hint">Pick a tile, then tap one of your empty buildings. The badge shows the income each spot adds. Tap a new shop to undo.</p>
                )}
                <div className="ct-tile-row is-wrap">
                    {types.map(t => {
                        const gain = target ? placementGain(board, myId, target, t) : null;
                        return (
                            <ShopTile key={t} shop={t} count={hand[t]} size="md"
                                selected={this.state.placeShop === t}
                                caption={gain !== null ? `+${fmtMoney(gain)}` : null}
                                onClick={() => {
                                    if (target) {
                                        this.props.MP.placeTile(target, t);
                                        this.setState({ placeTarget: null });
                                    } else {
                                        this.setState({ placeShop: this.state.placeShop === t ? null : t });
                                    }
                                }} />
                        );
                    })}
                </div>
                <button className="ct-btn is-primary is-block" onClick={() => this.props.MP.setPlaceDone(true)}>
                    {this.props.myPlaced.length ? `Confirm ${this.props.myPlaced.length} new shop${this.props.myPlaced.length > 1 ? 's' : ''}` : 'Build nothing this year'}
                </button>
                <p className="ct-muted ct-center">Shops are permanent once confirmed. Unbuilt tiles stay in your hand.</p>
                <StatusRow players={players} myId={myId} isDone={p => p.placeDone} />
            </div>
        );
    }

    // ---- header ---------------------------------------------------------------

    private renderHeader() {
        const { phase, round, year, myMoney, board, myId } = this.props;
        const me = this.me();
        const steps: [Phase, string][] = [[Phase.Select, 'Deeds'], [Phase.Trade, 'Trade'], [Phase.Place, 'Build'], [Phase.Income, 'Income']];
        const idx = steps.findIndex(s => s[0] === phase);
        return (
            <div className="ct-header">
                <div className="ct-year">
                    <span className="ct-year-num">{year}</span>
                    <span className="ct-year-sub">Year of the {YEAR_ANIMALS[round - 1]} · {round}/{ROUNDS}</span>
                </div>
                <div className="ct-steps-bar">
                    {steps.map((s, i) => (
                        <span key={s[0]} className={`ct-step ${i === idx ? 'is-now' : ''} ${i < idx ? 'is-past' : ''}`}>{s[1]}</span>
                    ))}
                </div>
                <div className="ct-mystats">
                    <span className="ct-stat-pill is-cash" title="Your cash (secret)">💵 {fmtMoney(myMoney)}</span>
                    <span className="ct-stat-pill" title="Projected income per year">📈 {fmtMoney(incomeOf(board, myId))}</span>
                    <span className="ct-stat-pill" title="Tiles in hand">🀄 {me ? me.handCount : 0}</span>
                    <span className="ct-stat-pill" title="Your buildings (empty)">🏢 {me ? `${me.buildingCount}` : 0}{me && me.vacantCount ? ` (${me.vacantCount})` : ''}</span>
                </div>
            </div>
        );
    }

    private renderNewThisYear() {
        const me = this.me();
        if (!me || this.props.phase !== Phase.Trade) return null;
        const tiles = me.gained.tiles as TileCounts;
        if (!me.gained.buildings.length && !totalTiles(tiles)) return null;
        return (
            <div className="ct-gained">
                <span className="ct-gained-label">New this year</span>
                {me.gained.buildings.map(id => <span key={id} className="ct-bchip is-plain">#{id}</span>)}
                {SHOP_TYPES.filter(t => (tiles[t] || 0) > 0).map(t => (
                    <span key={t} className="ct-tchip" style={{ background: SHOPS[t].color, color: SHOPS[t].ink }}>
                        {SHOPS[t].glyph}{(tiles[t] || 0) > 1 ? `×${tiles[t]}` : ''}
                    </span>
                ))}
            </div>
        );
    }

    public render() {
        const { phase, board, players } = this.props;
        const accents = accentMap(players);
        const complete = completeBuildingIds(board, players);
        const me = this.me();

        let panel: React.ReactNode = null;
        if (phase === Phase.Select) panel = this.renderSelect();
        else if (phase === Phase.Trade) panel = this.renderTrade();
        else if (phase === Phase.Place) panel = this.renderPlace();

        return (
            <div className="chinatown-game">
                {this.renderHeader()}
                <div className="ct-layout">
                    <div className="ct-layout-board">
                        <BoardView board={board} accents={accents} complete={complete} decorate={id => this.decorate(id)} />
                        <div className="ct-legend">
                            {players.map(p => <PlayerChip key={p.id} player={p} me={p.id === this.props.myId} small />)}
                            <span className="ct-legend-item"><span className="ct-legend-swatch is-complete" />complete</span>
                        </div>
                        {this.renderNewThisYear()}
                        {me && phase !== Phase.Place && (
                            <div className="ct-myhand">
                                <span className="ct-gained-label">Your tiles</span>
                                <HandRow hand={me.hand} />
                            </div>
                        )}
                    </div>
                    <div className="ct-layout-side">{panel}</div>
                </div>
            </div>
        );
    }
}

// ===========================================================================
// Small view pieces
// ===========================================================================

function StatusRow(props: { players: PublicPlayer[]; myId: string; isDone: (p: PublicPlayer) => boolean }) {
    return (
        <div className="ct-chip-row is-status">
            {props.players.map(p => (
                <PlayerChip key={p.id} player={p} me={p.id === props.myId} small status={props.isDone(p) ? 'done' : 'waiting'} />
            ))}
        </div>
    );
}

function ImpactLine(props: { label: string; pair: number[] }) {
    const [a, b] = props.pair;
    const delta = b - a;
    return (
        <div className="ct-impact-line">
            <span>{props.label}</span>
            <span>{fmtMoney(a)} → <strong>{fmtMoney(b)}</strong>
                <span className={`ct-delta ${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}`}>{delta > 0 ? '+' : ''}{delta !== 0 ? fmtMoney(delta) : '±0'}</span>
            </span>
        </div>
    );
}

function BuildingChip(props: { id: number; board: Board; onRemove?: () => void }) {
    const cell = props.board[props.id];
    const shop = cell && cell.shop ? SHOPS[cell.shop] : null;
    return (
        <span className="ct-bchip" style={shop ? { background: shop.color, color: shop.ink } : undefined}>
            #{props.id}{shop ? ` ${shop.glyph}` : ''}
            {props.onRemove && (
                <button type="button" className="ct-bchip-x" aria-label={`remove ${props.id}`}
                    onClick={(e) => { e.stopPropagation(); props.onRemove(); }}>×</button>
            )}
        </span>
    );
}

function SideChips(props: { side: TradeSide; board: Board }) {
    const s = props.side;
    if (sideIsEmpty(s)) return <span className="ct-muted">nothing</span>;
    return (
        <span className="ct-side-chips">
            {s.buildings.map(id => <BuildingChip key={id} id={id} board={props.board} />)}
            {SHOP_TYPES.filter(t => (s.tiles[t] || 0) > 0).map(t => (
                <span key={t} className="ct-tchip" style={{ background: SHOPS[t].color, color: SHOPS[t].ink }} title={SHOPS[t].name}>
                    {SHOPS[t].glyph}{(s.tiles[t] || 0) > 1 ? `×${s.tiles[t]}` : ''}
                </span>
            ))}
            {s.money ? <span className="ct-mchip">{fmtMoney(s.money)}</span> : null}
        </span>
    );
}

// ===========================================================================
// Main page (gameshell wrapper)
// ===========================================================================

export class ChinatownMainPage extends React.Component<ChinatownProps, {}> {
    public render() {
        const mp = this.props.MP;
        const { phase, players, board, myId, myMoney, isHost, trades, log, round, year } = this.props;
        if (!players || !board) return null;

        let home: React.ReactNode;
        if (phase === Phase.GameOver) {
            home = (
                <div className="chinatown-game">
                    <ChinatownGameOverView players={players} myId={myId} winnerIds={this.props.winnerIds} isHost={isHost}
                        onRestart={() => mp.restartGame()} onLobby={() => mp.backToLobby()} />
                    <BoardView board={board} accents={accentMap(players)} complete={completeBuildingIds(board, players)} />
                </div>
            );
        } else if (phase === Phase.Income) {
            home = (
                <div className="chinatown-game">
                    <ChinatownIncomeView players={players} myId={myId} myMoney={myMoney} year={year}
                        onReady={() => mp.setReady()} />
                    <BoardView board={board} accents={accentMap(players)} complete={completeBuildingIds(board, players)} />
                </div>
            );
        } else {
            home = <ChinatownArena {...this.props} />;
        }

        const me = players.find(p => p.id === myId);
        const links: any = {
            'home': { 'icon': 'map', 'label': 'Street', 'view': home },
            'players': {
                'icon': 'users', 'label': 'Players',
                'view': <ChinatownPlayersView players={players} board={board} myId={myId} myMoney={myMoney} />
            },
            'mine': {
                'icon': 'money-bill', 'label': 'My shops',
                'view': (
                    <div className="ct-panel">
                        <h3>Your businesses</h3>
                        <BusinessList businesses={businessesOf(board, myId)} />
                        <h3>Your tiles</h3>
                        {me && <HandRow hand={me.hand} size="md" />}
                    </div>
                )
            },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <ChinatownLogView log={log} trades={trades} players={players} round={round} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> }
        };

        if (isHost) {
            const forceLabel: { [k: string]: string } = {
                [Phase.Select]: 'Lock in deeds for everyone',
                [Phase.Trade]: 'End trading now',
                [Phase.Place]: 'Finish building for everyone',
                [Phase.Income]: 'Start next year'
            };
            links['settings'] = {
                'icon': 'cogs', 'label': 'Host',
                'view': (
                    <div className="ct-panel ct-center">
                        <h3>Host controls</h3>
                        {forceLabel[phase] && (
                            <>
                                <p className="ct-muted">Use this if someone is away or the table agrees to move on.</p>
                                <button className="ct-btn is-block" onClick={() => mp.forceAdvance()}>{forceLabel[phase]}</button>
                            </>
                        )}
                        <div className="ct-btn-row is-center">
                            <button className="ct-btn is-danger" onClick={() => mp.restartGame()}>Restart game</button>
                            <button className="ct-btn" onClick={() => mp.backToLobby()}>Back to lobby</button>
                        </div>
                    </div>
                )
            };
        }

        const toast = this.props.toast;
        let toastNotification = null;
        if (toast) {
            const sound = toast.kind === 'trade' || toast.kind === 'income' || toast.kind === 'gameover' ? CoinManySound
                : toast.kind === 'offer' ? SoftSound
                : toast.kind === 'round' || toast.kind === 'reveal' || toast.kind === 'phase' ? BellSound
                : CoinFewSound;
            toastNotification = { ...toast, sound };
        }

        const attention = needsAction(this.props);
        const topBar = phase === Phase.GameOver ? 'Game over' : `💵 ${fmtMoney(myMoney)} · ${year}`;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': topBar,
            'roomClassName': attention ? 'attention-bg' : '',
            'toastNotification': toastNotification
        });
    }
}
