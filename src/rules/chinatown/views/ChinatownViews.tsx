/**
 * ChinatownViews.tsx - Lobby + main arena for Chinatown.
 *
 * The arena is one screen whose action panel changes with the phase:
 *   Select -> pick building deeds to keep
 *   Trade  -> deal desk + open offers (tap buildings on the map to add them to a deal)
 *   Place  -> pick a tile, tap your empty buildings (income gain shown on each)
 *   Income -> year summary
 * UI-only staging (selected deeds, the deal being drafted) lives in component
 * state; everything authoritative comes from host props. Sounds are driven by
 * new log entries and notices, so every client hears what happened.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerInline } from '../../lobby/players';
import {
    Board, ShopType, SHOP_TYPES, TileCounts, ADJ, incomeOf, placementGain, fmtMoney, ROUNDS,
    YEAR_ANIMALS, START_YEAR, totalTiles, businessesOf
} from '../ChinatownData';
import { Phase, PublicPlayer, Trade, TradeSide, GameEvent, Notice, sideIsEmpty } from '../ChinatownGameState';
import sfx, { synth } from '../ChinatownSound';
import {
    BoardView, BuildingCard, BuildingChip, CellDecoration, Dots, EventLine, Icon, PlayerChip, ShopTile, SideChips,
    Stepper, TileChips, Waiting, completeBuildingIds, cx
} from './ChinatownBits';
import {
    ChinatownRulesView, ChinatownPlayersView, ChinatownLogView, ChinatownIncomeView,
    ChinatownGameOverView, HandRow, BusinessList, StreetHero
} from './ChinatownPanels';

const GAME_NAME = 'Chinatown';

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    playerCount?: number;
}

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({ MP: mp, playerCount, host }) => {
    const n = playerCount || 1;
    return (
        <div className="ct-page ct-lobby">
            <StreetHero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className="ct-lobby-note">
                {n < 3 ? `Chinatown needs 3 to 5 players. ${3 - n} more to go.`
                    : n > 5 ? `Chinatown is for 3 to 5 players, and there are ${n} here.`
                        : host ? `${n} players. Start whenever everyone is in.` : 'Waiting for the host to start.'}
            </p>
        </div>
    );
};

export class ChinatownHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class ChinatownClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Props
// ===========================================================================

export interface ChinatownProps extends ViewPropsInterface {
    gameId: number;
    phase: Phase;
    round: number;
    year: number;
    board: Board;
    players: PublicPlayer[];
    people: People;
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
    /** A private note, e.g. "your offer was declined". */
    notice: Notice | null;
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
    dismissed: number;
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
        this.state = { keep: [], placeShop: null, placeTarget: null, draft: emptyDraft(), focus: [], dismissed: 0 };
    }

    public componentDidUpdate(prev: ChinatownProps) {
        if (prev.phase !== this.props.phase || prev.round !== this.props.round || prev.gameId !== this.props.gameId) {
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
        if (phase !== Phase.Place) sfx.tap();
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
                sfx.tap();
                this.setState({ placeTarget: this.state.placeTarget === id ? null : id });
            }
        }
    }

    private decorate(id: number): CellDecoration | null {
        const { phase, myId, board } = this.props;
        const cell = board[id];
        const cls: string[] = [];
        let badge: React.ReactNode = null;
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
                if (active) badge = <Icon id="undo" size={11} />;
            } else if (cell.owner === myId && !cell.shop) {
                if (active) {
                    cls.push('is-site', this.state.placeTarget === id ? 'is-selected' : 'is-option');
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
        const { gameId, round, people } = this.props;
        const left = deal.kept - keep.length;
        return (
            <div className="ct-panel ct-action">
                <div className="ct-head">
                    <h3>Choose your deeds</h3>
                    <span className={cx('ct-count', left === 0 && 'ok')}>{keep.length} of {deal.kept}</span>
                </div>
                <p className="ct-hint">Keep <b>{deal.kept}</b> of these {deal.dealt}. They light up on the map, and the rest go back in the deck.</p>
                <div className="ct-deeds">
                    {myDealt.map((id, i) => (
                        <BuildingCard key={id} id={id} index={i} selected={keep.indexOf(id) !== -1}
                            deal={fresh(myId, `${gameId}-deed${round}-${id}`)}
                            tag={this.deedTag(id)} disabled={locked}
                            onClick={locked ? undefined : () => { sfx.tap(); this.toggleKeep(id); }} />
                    ))}
                </div>
                {locked ? (
                    <div className="ct-row">
                        <Waiting players={players.filter(p => !p.locked && !!people[p.id])} />
                        <button type="button" className="ct-btn" onClick={() => this.props.MP.unchooseBuildings()}>Change</button>
                    </div>
                ) : (
                    <button type="button" className="ct-btn primary block" disabled={left !== 0}
                        onClick={() => this.props.MP.chooseBuildings(keep)}>
                        {left === 0 ? `Keep these ${deal.kept}` : `Pick ${left} more`}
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
            <div className={`ct-side ${side}`} style={{ '--acc': owner.accent } as React.CSSProperties}>
                <div className="ct-side-title"><PlayerInline p={owner} me={side === 'give'} size={22} /> {side === 'give' ? 'give' : 'gives'}</div>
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
                            <div key={t} className={cx('ct-pick', (s.tiles[t] || 0) > 0 && 'on')}>
                                <ShopTile shop={t} size="sm" count={hand[t]} />
                                <Stepper value={s.tiles[t] || 0} min={0} max={hand[t] || 0}
                                    onChange={v => { sfx.tap(); this.setTile(side, t, v); }} />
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
            <div className="ct-panel ct-desk" ref={this.deskRef}>
                <div className="ct-head">
                    <h3>{d.replaces ? 'Counter-offer' : 'Make a deal'}</h3>
                    {(!empty || d.to) && <button type="button" className="ct-link" onClick={() => this.setState({ draft: emptyDraft() })}>Clear</button>}
                </div>
                <div className="ct-chips">
                    {others.map(p => (
                        <PlayerChip key={p.id} player={p} selected={d.to === p.id}
                            onClick={() => { sfx.tap(); this.setDraft(d.to === p.id ? {} : { to: p.id, get: { buildings: [], tiles: {}, money: 0 }, cash: Math.max(0, d.cash), replaces: null }); }} />
                    ))}
                </div>
                {!them ? (
                    <p className="ct-hint">Pick a player, or tap anyone&rsquo;s building on the map.</p>
                ) : (
                    <>
                        <div className="ct-sides">
                            {this.renderSideEditor('give', me)}
                            {this.renderSideEditor('get', them)}
                        </div>
                        <div className="ct-cash-row">
                            <Icon id="cash" size={26} bg="#fbf4e6" title="Cash" />
                            <Stepper value={d.cash} min={-990} max={myMoney} step={10}
                                onChange={v => { sfx.tap(); this.setDraft({ cash: v }); }} label={cashLabel} />
                        </div>
                        {impact && (
                            <div className="ct-impact">
                                <ImpactLine p={me} me={true} pair={impact.mine} />
                                <ImpactLine p={them} pair={impact.theirs} />
                            </div>
                        )}
                        <button type="button" className="ct-btn primary block" disabled={empty} onClick={() => this.propose()}>
                            {empty ? 'Add something to the deal' : d.replaces ? 'Send counter-offer' : `Offer this to ${them.name}`}
                        </button>
                    </>
                )}
            </div>
        );
    }

    private renderOffer(t: Trade) {
        const { myId, people, gameId } = this.props;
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
        const me = this.me();

        return (
            <div key={t.id} className={cx('ct-offer', t.status, needsMe && 'needs-me', focused && 'focused', open && fresh(myId, `${gameId}-offer${t.id}`) && 'in')}>
                <div className="ct-offer-head">
                    <span className={cx('ct-tag', needsMe && 'alert', t.status === 'done' && 'ok')}>
                        {t.status === 'done' && <Icon id="check" size={10} />}
                        {open ? (needsMe ? 'Your call' : 'Open') : statusText[t.status]}
                    </span>
                    {ids.length > 0 && open && (
                        <button type="button" className="ct-link" aria-pressed={focused}
                            onClick={() => { sfx.tap(); this.setState({ focus: focused ? [] : ids }); }}>{focused ? 'Hide on map' : 'Show on map'}</button>
                    )}
                </div>
                {t.parties.map(pid => (
                    <div key={pid} className="ct-offer-line">
                        <span className="ct-offer-who"><PlayerInline p={people[pid]} me={pid === myId} size={22} /> {pid === myId ? 'give' : 'gives'}</span>
                        <SideChips side={t.gives[pid]} board={this.props.board} />
                    </div>
                ))}
                {impact && me && <div className="ct-impact"><ImpactLine p={me} me={true} pair={impact.mine} /></div>}
                {open && mine && (
                    <div className="ct-btns">
                        {!accepted && <button type="button" className="ct-btn primary small" onClick={() => this.props.MP.acceptTrade(t.id)}><Icon id="check" size={13} />Accept</button>}
                        {!accepted && <button type="button" className="ct-btn small" onClick={() => this.counter(t)}>Counter</button>}
                        {!accepted && <button type="button" className="ct-btn small danger" onClick={() => this.props.MP.rejectTrade(t.id)}>Decline</button>}
                        {accepted && <span className="ct-wait"><span>Waiting for</span><PlayerInline p={people[other]} size={20} /><Dots /></span>}
                        {accepted && <button type="button" className="ct-btn small" onClick={() => this.props.MP.rejectTrade(t.id)}>Withdraw</button>}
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
                <div className="ct-panel ct-action">
                    <div className="ct-head"><h3>Trading is open</h3></div>
                    <p className="ct-hint">Swap buildings, tiles and cash to join shops of the same type.
                        A new offer to you reopens trading for you.</p>
                    <button type="button" className={cx('ct-btn block', !me.tradeDone && 'primary')}
                        onClick={() => { sfx.tap(); this.props.MP.setTradeDone(!me.tradeDone); }}>
                        {me.tradeDone ? 'Keep trading' : 'Done trading'}
                    </button>
                    <StatusRow players={players} myId={myId} isDone={p => p.tradeDone} />
                </div>

                {incoming.length === 0 && this.renderDesk()}

                <div className="ct-panel ct-offers" ref={this.offersRef}>
                    <div className="ct-head"><h3>Offers</h3></div>
                    {open.length === 0 && closed.length === 0 && <p className="ct-muted">No offers yet. Be the first to deal.</p>}
                    {incoming.map(t => this.renderOffer(t))}
                    {outgoing.map(t => this.renderOffer(t))}
                    {others.map(t => this.renderOffer(t))}
                    {closed.length > 0 && <h4>Earlier this year</h4>}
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
            return (
                <div className="ct-panel ct-action">
                    <div className="ct-head"><h3>Building done</h3><span className="ct-count ok">{fmtMoney(projected)} a year</span></div>
                    <div className="ct-row">
                        <Waiting players={players.filter(p => !p.placeDone)} />
                        <button type="button" className="ct-btn" onClick={() => this.props.MP.setPlaceDone(false)}>Edit</button>
                    </div>
                    <StatusRow players={players} myId={myId} isDone={p => p.placeDone} />
                </div>
            );
        }

        const placed = this.props.myPlaced.length;
        const gains = target ? types.map(t => placementGain(board, myId, target, t)) : [];
        const best = gains.length ? Math.max(...gains) : -1;
        return (
            <div className="ct-panel ct-action">
                <div className="ct-head">
                    <h3>Build shops</h3>
                    <span className="ct-count" key={projected}>{fmtMoney(projected)} a year</span>
                </div>
                <p className="ct-hint">
                    {types.length === 0 ? 'You have no tiles to build.'
                        : vacant === 0 ? 'You have no empty buildings.'
                            : target ? <>Pick a tile for building <b>{target}</b>.</>
                                : this.state.placeShop ? 'Now tap one of your empty buildings. The number is the income it adds.'
                                    : 'Pick a tile, then one of your empty buildings. Tap a new shop on the map to take it back.'}
                </p>
                <div className="ct-tiles captions">
                    {types.map((t, i) => (
                        <ShopTile key={t} shop={t} count={hand[t]} size="md"
                            selected={this.state.placeShop === t}
                            caption={target ? `+${fmtMoney(gains[i])}` : null} good={!!target && gains[i] === best}
                            onClick={() => {
                                if (target) {
                                    this.props.MP.placeTile(target, t);
                                    this.setState({ placeTarget: null });
                                } else {
                                    sfx.tap();
                                    this.setState({ placeShop: this.state.placeShop === t ? null : t });
                                }
                            }} />
                    ))}
                </div>
                <button type="button" className="ct-btn primary block" onClick={() => this.props.MP.setPlaceDone(true)}>
                    {placed ? `Confirm ${placed} new shop${placed > 1 ? 's' : ''}` : 'Build nothing this year'}
                </button>
                <p className="ct-muted">Shops are permanent once confirmed. Unused tiles stay in your hand.</p>
                <StatusRow players={players} myId={myId} isDone={p => p.placeDone} />
            </div>
        );
    }

    // ---- header ---------------------------------------------------------------

    private renderHeader() {
        const { phase, round, year, myMoney, board, myId, gameId } = this.props;
        const me = this.me();
        const steps: [Phase, string, string][] = [
            [Phase.Select, 'Deeds', 'deed'], [Phase.Trade, 'Trade', 'swap'], [Phase.Place, 'Build', 'build'], [Phase.Income, 'Income', 'cash']
        ];
        const idx = steps.findIndex(st => st[0] === phase);
        const income = incomeOf(board, myId);
        return (
            <div className="ct-header">
                <div className={cx('ct-year', fresh(myId, `${gameId}-year${year}`) && 'in')} key={year}>
                    <b>{year}</b>
                    <span>Year of the {YEAR_ANIMALS[round - 1]}</span>
                    <span className="ct-years" title={`Year ${round} of ${ROUNDS}`}>
                        {Array.from({ length: ROUNDS }, (_, i) => <i key={i} className={i + 1 < round ? 'past' : i + 1 === round ? 'now' : ''} title={String(START_YEAR + i)} />)}
                    </span>
                </div>
                <div className="ct-steps">
                    {steps.map((st, i) => (
                        <span key={st[0]} className={cx('ct-step', i === idx && 'now', i < idx && 'past')} aria-current={i === idx ? 'step' : undefined}>
                            <Icon id={st[2]} size={16} bg={i === idx ? '#f4c34d' : '#c8362b'} />{st[1]}
                        </span>
                    ))}
                </div>
                <div className="ct-mystats">
                    <span className="cash" title="Your cash (secret)"><Icon id="cash" size={18} bg="#f4c34d" /><b key={myMoney}>{fmtMoney(myMoney)}</b></span>
                    <span title="Income per year as things stand"><Icon id="income" size={17} bg="#fff" /><b key={income}>{fmtMoney(income)}</b></span>
                    <span title="Tiles in hand"><Icon id="tile" size={16} bg="#fff" /><b>{me ? me.handCount : 0}</b></span>
                    <span title="Your buildings (empty ones)"><Icon id="building" size={17} bg="#fff" /><b>{me ? me.buildingCount : 0}</b>{me && me.vacantCount ? <small>{me.vacantCount} empty</small> : null}</span>
                </div>
            </div>
        );
    }

    /** What just happened, and anything waiting for me. */
    private renderNews() {
        const { log, people, trades, board, myId, notice, phase, round } = this.props;
        const last = log[log.length - 1];
        const incoming = phase === Phase.Trade
            ? trades.filter(t => t.status === 'open' && t.parties.indexOf(myId) !== -1 && t.accepted.indexOf(myId) === -1) : [];
        const from = incoming.map(t => t.parties.find(x => x !== myId) as string).filter((x, i, a) => a.indexOf(x) === i);
        const note = notice && notice.round === round && notice.id !== this.state.dismissed ? notice : null;
        return (
            <>
                {incoming.length > 0 && (
                    <button type="button" className="ct-alert" key={incoming.map(t => t.id).join()} onClick={() => this.scrollTo(this.offersRef)}>
                        <Icon id="swap" size={20} bg="#f4c34d" />
                        <span>{from.map(id => <PlayerInline key={id} p={people[id]} size={22} />)} made you {incoming.length > 1 ? `${incoming.length} offers` : 'an offer'}</span>
                        <u>Review</u>
                    </button>
                )}
                {note && (
                    <div className="ct-notice" key={note.id} role="status">
                        <Icon id="info" size={18} bg="#fff" /><span>{note.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => this.setState({ dismissed: note.id })}><Icon id="cross" size={12} /></button>
                    </div>
                )}
                {last && !(last.kind === 'offer' && incoming.some(t => t.id === last.tradeId)) && (
                    <div className="ct-ticker" key={last.id} aria-live="polite">
                        <EventLine e={last} people={people} me={myId} trades={trades} board={board} />
                    </div>
                )}
            </>
        );
    }

    private renderNewThisYear() {
        const me = this.me();
        if (!me || this.props.phase !== Phase.Trade) return null;
        const tiles = me.gained.tiles as TileCounts;
        if (!me.gained.buildings.length && !totalTiles(tiles)) return null;
        return (
            <div className="ct-strip">
                <small>New this year</small>
                {me.gained.buildings.map(id => <BuildingChip key={id} id={id} board={this.props.board} />)}
                <TileChips tiles={tiles} />
            </div>
        );
    }

    public render() {
        const { phase, board, players, people } = this.props;
        const complete = completeBuildingIds(board, players);
        const me = this.me();

        let panel: React.ReactNode = null;
        if (phase === Phase.Select) panel = this.renderSelect();
        else if (phase === Phase.Trade) panel = this.renderTrade();
        else if (phase === Phase.Place) panel = this.renderPlace();

        return (
            <div className="ct-page ct-arena">
                {this.renderHeader()}
                {this.renderNews()}
                <div className="ct-layout">
                    <div className="ct-layout-board">
                        <BoardView board={board} people={people} complete={complete} decorate={id => this.decorate(id)} />
                        <div className="ct-legend">
                            {players.map(p => <PlayerInline key={p.id} p={p} me={p.id === this.props.myId} size={20} />)}
                            <span className="ct-legend-full"><i />Complete business</span>
                        </div>
                        {this.renderNewThisYear()}
                        {me && phase !== Phase.Place && (
                            <div className="ct-strip"><small>Your tiles</small><HandRow hand={me.hand} /></div>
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
        <div className="ct-chips">
            {props.players.map(p => (
                <PlayerChip key={p.id} player={p} me={p.id === props.myId} small status={props.isDone(p) ? 'done' : 'waiting'} />
            ))}
        </div>
    );
}

function ImpactLine(props: { p: PublicPlayer; me?: boolean; pair: number[] }) {
    const [a, b] = props.pair;
    const delta = b - a;
    return (
        <div className="ct-impact-line">
            <PlayerInline p={props.p} size={18}>{props.me ? 'Your income' : props.p.name}</PlayerInline>
            <span>{delta !== 0 && <>{fmtMoney(a)} → </>}<b>{fmtMoney(b)}</b>
                <span className={cx('ct-delta', delta > 0 && 'up', delta < 0 && 'down')}>{delta > 0 ? '+' : ''}{delta !== 0 ? fmtMoney(delta) : 'no change'}</span>
            </span>
        </div>
    );
}

const SettingsView: React.FC<ChinatownProps> = ({ isHost, MP: mp, phase }) => {
    const forceLabel: { [k: string]: string } = {
        [Phase.Select]: 'Lock in deeds for everyone',
        [Phase.Trade]: 'End trading now',
        [Phase.Place]: 'Finish building for everyone',
        [Phase.Income]: 'Start next year'
    };
    return (
        <div className="ct-page ct-settings">
            <div className="ct-panel">
                <h3>Sound</h3>
                <MuteToggle synth={synth} className="ct-btn block" label={true} />
            </div>
            {isHost && (
                <div className="ct-panel">
                    <h3>Host</h3>
                    {forceLabel[phase] && (
                        <>
                            <p className="ct-muted">If someone is away, or the table agrees to move on:</p>
                            <button type="button" className="ct-btn block" onClick={() => mp.forceAdvance()}>{forceLabel[phase]}</button>
                        </>
                    )}
                    <div className="ct-btns">
                        <button type="button" className="ct-btn danger" onClick={() => { if (window.confirm('Restart with the same players?')) mp.restartGame(); }}>Restart game</button>
                        <button type="button" className="ct-btn" onClick={() => { if (window.confirm('End this game and go back to the lobby?')) mp.backToLobby(); }}>Back to lobby</button>
                    </div>
                </div>
            )}
        </div>
    );
};

// ===========================================================================
// Main page (gameshell wrapper)
// ===========================================================================

export class ChinatownMainPage extends React.Component<ChinatownProps, {}> {
    private timers: any[] = [];

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    public componentDidUpdate(prev: ChinatownProps) {
        const p = this.props;
        if (!prev.log || !p.log) return;
        if (prev.gameId !== p.gameId) { sfx.year(); return; }

        const seen = new Set(prev.log.map(e => e.id));
        p.log.filter(e => !seen.has(e.id)).forEach((e, i) => this.later(() => this.cue(e), i * 450));

        if (p.notice && (!prev.notice || prev.notice.id !== p.notice.id)) sfx.declined();
        // Tiles I set down or took back
        const was = (prev.myPlaced || []).length, now = (p.myPlaced || []).length;
        if (prev.phase === Phase.Place && p.phase === Phase.Place && was !== now) (now > was ? sfx.place : sfx.lift)();
    }

    private cue(e: GameEvent) {
        const { trades, myId, players, winnerIds } = this.props;
        switch (e.kind) {
            case 'round': sfx.year(); break;
            case 'reveal': sfx.reveal(); break;
            case 'phase': sfx.phase(); break;
            case 'trade': sfx.deal(); break;
            case 'offer': {
                const t = trades.find(x => x.id === e.tradeId);
                if (t && t.parties.indexOf(myId) !== -1 && e.playerId !== myId) sfx.offer();
                break;
            }
            case 'income': {
                const me = players.find(x => x.id === myId);
                sfx.coins(me ? Math.round((me.incomeHistory[me.incomeHistory.length - 1] || 0) / 40) : 3);
                break;
            }
            case 'gameover': (winnerIds.indexOf(myId) !== -1 ? sfx.win : sfx.end)(); break;
            default: break;
        }
    }

    public render() {
        const mp = this.props.MP;
        const { phase, players, people, board, myId, myMoney, isHost, trades, log, year, gameId } = this.props;
        if (!players || !board || !people) return null;

        let home: React.ReactNode;
        if (phase === Phase.GameOver) {
            home = (
                <div className="ct-page ct-arena">
                    <ChinatownGameOverView players={players} myId={myId} winnerIds={this.props.winnerIds} isHost={isHost} gameId={gameId}
                        onRestart={() => mp.restartGame()} onLobby={() => mp.backToLobby()} />
                    <BoardView board={board} people={people} complete={completeBuildingIds(board, players)} />
                </div>
            );
        } else if (phase === Phase.Income) {
            home = (
                <div className="ct-page ct-arena">
                    <ChinatownIncomeView players={players} myId={myId} myMoney={myMoney} year={year} gameId={gameId}
                        onReady={() => { sfx.tap(); mp.setReady(); }} />
                    <BoardView board={board} people={people} complete={completeBuildingIds(board, players)} />
                </div>
            );
        } else {
            home = <ChinatownArena {...this.props} />;
        }

        const me = players.find(p => p.id === myId);
        const links: any = {
            'home': { 'icon': 'map', 'label': phase === Phase.GameOver ? 'Result' : 'Street', 'view': home },
            'players': {
                'icon': 'users', 'label': 'Players',
                'view': <ChinatownPlayersView players={players} board={board} myId={myId} myMoney={myMoney} />
            },
            'mine': {
                'icon': 'money-bill', 'label': 'My shops',
                'view': (
                    <div className="ct-page">
                        <div className="ct-panel"><h3>Your businesses</h3><BusinessList businesses={businessesOf(board, myId)} /></div>
                        <div className="ct-panel"><h3>Your tiles</h3>{me && <HandRow hand={me.hand} size="md" />}</div>
                    </div>
                )
            },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <ChinatownLogView log={log} trades={trades} people={people} myId={myId} board={board} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <ChinatownRulesView /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <SettingsView {...this.props} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': (
                <span className="ct-topbar">
                    <span title="Your cash (secret)"><Icon id="cash" size={18} color="#f4c34d" bg="#353535" />{fmtMoney(myMoney)}</span>
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': needsAction(this.props) ? 'attention-bg' : ''
        });
    }
}
