/**
 * ChinatownGameState.ts - Pure, serialisable state machine for Chinatown (3-5 players).
 *
 * Round flow (6 rounds, 1965-1970):
 *   Select  - each player is dealt building cards privately and keeps some (simultaneous)
 *             -> kept buildings are claimed, shop tiles are drawn and revealed
 *   Trade   - free-form offers between players; ends when everyone taps "Done"
 *   Place   - each player places tiles on own vacant buildings, then confirms (simultaneous)
 *             -> income is paid automatically
 *   Income  - round summary; everyone taps "Continue" (skipped after round 6 -> GameOver)
 *
 * Money is in $k (50 === $50,000) and is private to its owner; the view layer is
 * responsible for only sending each player their own balance.
 */

import {
    ShopType, SHOP_TYPES, TileCounts, Board, Business, emptyBoard, businessesOf,
    tilesOnBoard, tileCount, dealFor, ALL_BUILDINGS, BUILDING_COUNT, ROUNDS, START_MONEY,
    START_YEAR, nextRandom, totalTiles, fmtMoney, SHOPS
} from './ChinatownData';

export enum Phase {
    Select = 'select',
    Trade = 'trade',
    Place = 'place',
    Income = 'income',
    GameOver = 'gameover'
}

export interface TradeSide {
    buildings: number[];
    tiles: TileCounts;
    money: number;
}

export type TradeStatus = 'open' | 'done' | 'rejected' | 'cancelled' | 'countered' | 'invalid' | 'expired';

export interface Trade {
    id: number;
    round: number;
    proposer: string;
    parties: string[];
    gives: { [playerId: string]: TradeSide };
    accepted: string[];
    status: TradeStatus;
    note?: string;
}

export interface PlayerState {
    money: number;
    hand: TileCounts;
    dealt: number[];
    kept: number[] | null;
    tradeDone: boolean;
    placeDone: boolean;
    ready: boolean;
    placedThisRound: number[];
    incomeHistory: number[];
    lastBusinesses: Business[];
    gained: { buildings: number[]; tiles: TileCounts };
}

export interface GameEvent {
    id: number;
    round: number;
    kind: 'round' | 'reveal' | 'offer' | 'trade' | 'fail' | 'phase' | 'income' | 'gameover' | 'info';
    /** May hold {playerId} placeholders, resolved by the view. */
    text: string;
    playerId: string | null;
    /** For offers and trades. */
    tradeId?: number;
}

export interface Notice {
    id: number;
    text: string;
    /** Absent in older saves. */
    round?: number;
}

export interface GameStateData {
    /** Fresh per game, so client-side bookkeeping doesn't carry over to a rematch. */
    gameId?: number;
    phase: Phase;
    round: number;
    playerIds: string[];
    board: Board;
    deck: number[];
    bag: ShopType[];
    seed: number;
    players: { [playerId: string]: PlayerState };
    trades: Trade[];
    nextId: number;
    log: GameEvent[];
    notices: { [playerId: string]: Notice | null };
    winnerIds: string[];
}

/** Per-player info that every client may see (money only at game over). */
export interface PublicPlayer {
    id: string;
    name: string;
    accent: string;
    icon: number;
    hand: { [shop: string]: number };
    handCount: number;
    buildingCount: number;
    vacantCount: number;
    tilesOnBoard: number;
    tradeDone: boolean;
    placeDone: boolean;
    ready: boolean;
    locked: boolean;
    incomeHistory: number[];
    lastBusinesses: Business[];
    gained: { buildings: number[]; tiles: { [shop: string]: number } };
    money: number | null; // only revealed at game over
}

const LOG_LIMIT = 80;

export const emptySide = (): TradeSide => ({ buildings: [], tiles: {}, money: 0 });

export const sideIsEmpty = (s: TradeSide): boolean =>
    s.buildings.length === 0 && totalTiles(s.tiles) === 0 && !s.money;

export const describeSide = (s: TradeSide): string => {
    const parts: string[] = [];
    if (s.buildings.length) parts.push(`#${s.buildings.join(', #')}`);
    for (const t of SHOP_TYPES) {
        const n = s.tiles[t] || 0;
        if (n) parts.push(`${n}× ${SHOPS[t].name}`);
    }
    if (s.money) parts.push(fmtMoney(s.money));
    return parts.length ? parts.join(' + ') : 'nothing';
};

export class ChinatownGameState {
    private data: GameStateData;
    private readonly playerIds: string[];

    constructor(playerIds: string[]) {
        this.playerIds = [...playerIds];
        this.data = {
            phase: Phase.Select,
            round: 1,
            playerIds: [...playerIds],
            board: emptyBoard(),
            deck: [],
            bag: [],
            seed: 1,
            players: {},
            trades: [],
            nextId: 1,
            log: [],
            notices: {},
            winnerIds: []
        };
    }

    public static from_data(data: GameStateData, playerIds: string[]): ChinatownGameState {
        const s = new ChinatownGameState(playerIds);
        s.data = JSON.parse(JSON.stringify(data));
        return s;
    }

    public get_data(): GameStateData {
        return this.data;
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private rand(): number {
        const [v, next] = nextRandom(this.data.seed);
        this.data.seed = next;
        return v;
    }

    private shuffle<T>(arr: T[]): T[] {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(this.rand() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    private newId(): number {
        return this.data.nextId++;
    }

    private event(kind: GameEvent['kind'], text: string, playerId: string | null = null, tradeId?: number) {
        this.data.log.push({
            id: this.newId(), round: this.data.round, kind, text, playerId,
            ...(tradeId !== undefined ? { tradeId } : {})
        });
        if (this.data.log.length > LOG_LIMIT) {
            this.data.log.splice(0, this.data.log.length - LOG_LIMIT);
        }
    }

    private notify(playerId: string, text: string) {
        this.data.notices[playerId] = { id: this.newId(), text, round: this.data.round };
    }

    private player(pid: string): PlayerState {
        const p = this.data.players[pid];
        if (!p) throw new Error('Unknown player');
        return p;
    }

    private requirePhase(phase: Phase) {
        if (this.data.phase !== phase) {
            throw new Error(`Not allowed during the ${this.data.phase} phase`);
        }
    }

    public deal_info() {
        return dealFor(this.data.playerIds.length, this.data.round);
    }

    public year(): number {
        return START_YEAR + this.data.round - 1;
    }

    // -----------------------------------------------------------------------
    // Setup / rounds
    // -----------------------------------------------------------------------

    public start_game(seed?: number) {
        const n = this.data.playerIds.length;
        if (n < 3 || n > 5) {
            throw new Error('Chinatown requires 3 to 5 players.');
        }
        this.data.seed = (seed === undefined ? Math.floor(Math.random() * 2147483647) : seed) | 0;
        this.data.gameId = Math.floor(Math.random() * 2147483647);
        this.data.round = 1;
        this.data.board = emptyBoard();
        this.data.trades = [];
        this.data.log = [];
        this.data.notices = {};
        this.data.winnerIds = [];
        this.data.deck = this.shuffle([...ALL_BUILDINGS]);

        const bag: ShopType[] = [];
        for (const t of SHOP_TYPES) {
            for (let i = 0; i < tileCount(t); i++) bag.push(t);
        }
        this.data.bag = this.shuffle(bag);

        this.data.players = {};
        for (const pid of this.data.playerIds) {
            this.data.players[pid] = {
                money: START_MONEY,
                hand: {},
                dealt: [],
                kept: null,
                tradeDone: false,
                placeDone: false,
                ready: false,
                placedThisRound: [],
                incomeHistory: [],
                lastBusinesses: [],
                gained: { buildings: [], tiles: {} }
            };
        }
        this.begin_round();
    }

    private begin_round() {
        const { dealt } = this.deal_info();
        this.data.phase = Phase.Select;
        for (const pid of this.data.playerIds) {
            const p = this.data.players[pid];
            p.dealt = this.data.deck.splice(0, dealt).sort((a, b) => a - b);
            p.kept = null;
            p.tradeDone = false;
            p.placeDone = false;
            p.ready = false;
            p.placedThisRound = [];
            p.gained = { buildings: [], tiles: {} };
        }
        this.event('round', `${this.year()} — Year of the ${['Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog'][this.data.round - 1]} begins`);
    }

    // -----------------------------------------------------------------------
    // Phase 1: choose buildings
    // -----------------------------------------------------------------------

    public choose_buildings(pid: string, ids: number[]) {
        this.requirePhase(Phase.Select);
        const p = this.player(pid);
        const { kept } = this.deal_info();
        const uniq = Array.from(new Set(ids));
        if (uniq.length !== kept) {
            throw new Error(`You must keep exactly ${kept} buildings`);
        }
        for (const id of uniq) {
            if (p.dealt.indexOf(id) === -1) throw new Error(`Building #${id} was not dealt to you`);
        }
        p.kept = uniq.sort((a, b) => a - b);
        if (this.data.playerIds.every(x => this.data.players[x].kept)) {
            this.reveal_buildings();
        }
    }

    public unchoose_buildings(pid: string) {
        this.requirePhase(Phase.Select);
        this.player(pid).kept = null;
    }

    private reveal_buildings() {
        const { tiles } = this.deal_info();
        const returned: number[] = [];
        for (const pid of this.data.playerIds) {
            const p = this.data.players[pid];
            const kept = p.kept || [];
            for (const id of kept) {
                this.data.board[id] = { owner: pid, shop: null };
            }
            returned.push(...p.dealt.filter(id => kept.indexOf(id) === -1));
            p.gained.buildings = [...kept];
            p.dealt = [];
        }
        this.data.deck = this.shuffle([...this.data.deck, ...returned]);

        // Phase 2: draw shop tiles (revealed simultaneously).
        for (const pid of this.data.playerIds) {
            const p = this.data.players[pid];
            for (let i = 0; i < tiles && this.data.bag.length > 0; i++) {
                const t = this.data.bag.pop() as ShopType;
                p.hand[t] = (p.hand[t] || 0) + 1;
                p.gained.tiles[t] = (p.gained.tiles[t] || 0) + 1;
            }
        }

        this.data.phase = Phase.Trade;
        for (const pid of this.data.playerIds) this.data.players[pid].tradeDone = false;
        this.event('reveal', 'Buildings claimed and shop tiles revealed — trading is open');
    }

    // -----------------------------------------------------------------------
    // Phase 3: trading
    // -----------------------------------------------------------------------

    private normaliseSide(side: TradeSide): TradeSide {
        const tiles: TileCounts = {};
        for (const t of SHOP_TYPES) {
            const n = Math.floor((side && side.tiles && side.tiles[t]) || 0);
            if (n < 0) throw new Error('Invalid tile count');
            if (n > 0) tiles[t] = n;
        }
        const money = Math.floor((side && side.money) || 0);
        if (money < 0) throw new Error('Invalid money amount');
        if (money % 10 !== 0) throw new Error('Money must be in $10k steps');
        const buildings = Array.from(new Set(((side && side.buildings) || []).map(Number))).sort((a, b) => a - b);
        return { buildings, tiles, money };
    }

    /** Ownership + tile check (public information). Returns an error string or null. */
    private assetProblem(pid: string, side: TradeSide): string | null {
        const p = this.data.players[pid];
        for (const id of side.buildings) {
            if (id < 1 || id > BUILDING_COUNT || this.data.board[id].owner !== pid) {
                return `Building #${id} is no longer owned by that player`;
            }
        }
        for (const t of SHOP_TYPES) {
            if ((side.tiles[t] || 0) > (p.hand[t] || 0)) {
                return `Not enough ${SHOPS[t].name} tiles`;
            }
        }
        return null;
    }

    public propose_trade(pid: string, to: string, give: TradeSide, get: TradeSide, replaces?: number | null): number {
        this.requirePhase(Phase.Trade);
        if (pid === to || this.data.playerIds.indexOf(to) === -1) {
            throw new Error('Choose another player to trade with');
        }
        const me = this.player(pid);
        const g = this.normaliseSide(give);
        const r = this.normaliseSide(get);
        if (sideIsEmpty(g) && sideIsEmpty(r)) throw new Error('An offer needs something in it');
        if (g.money && r.money) throw new Error('Only one side can pay money');

        const myProblem = this.assetProblem(pid, g);
        if (myProblem) throw new Error(myProblem);
        if (g.money > me.money) throw new Error('You do not have that much money');
        const theirProblem = this.assetProblem(to, r);
        if (theirProblem) throw new Error(theirProblem);

        if (replaces !== undefined && replaces !== null) {
            const old = this.data.trades.find(t => t.id === replaces);
            if (old && old.status === 'open' && old.parties.indexOf(pid) !== -1) {
                old.status = 'countered';
            }
        }

        const trade: Trade = {
            id: this.newId(),
            round: this.data.round,
            proposer: pid,
            parties: [pid, to],
            gives: { [pid]: g, [to]: r },
            accepted: [pid],
            status: 'open'
        };
        this.data.trades.push(trade);
        me.tradeDone = false;
        this.player(to).tradeDone = false;
        this.event('offer', `{${pid}} made an offer to {${to}}`, pid, trade.id);
        return trade.id;
    }

    private openTrade(id: number): Trade {
        const t = this.data.trades.find(x => x.id === id);
        if (!t || t.status !== 'open') throw new Error('That offer is no longer open');
        return t;
    }

    public accept_trade(pid: string, id: number) {
        this.requirePhase(Phase.Trade);
        const t = this.openTrade(id);
        if (t.parties.indexOf(pid) === -1) throw new Error('You are not part of this offer');
        if (t.accepted.indexOf(pid) === -1) t.accepted.push(pid);
        if (t.parties.every(x => t.accepted.indexOf(x) !== -1)) {
            this.execute_trade(t);
        }
    }

    private execute_trade(t: Trade) {
        // Validate everything at execution time.
        for (const pid of t.parties) {
            const problem = this.assetProblem(pid, t.gives[pid]);
            if (problem) {
                t.status = 'invalid';
                t.note = problem;
                for (const x of t.parties) this.notify(x, `Deal fell through: ${problem}`);
                return;
            }
        }
        for (const pid of t.parties) {
            if (t.gives[pid].money > this.data.players[pid].money) {
                t.status = 'invalid';
                t.note = 'Not enough cash';
                for (const x of t.parties) {
                    this.notify(x, x === pid
                        ? 'Deal fell through: you do not have enough cash'
                        : 'Deal fell through: the other side could not cover the cash');
                }
                return;
            }
        }

        // Each party's goods go to the other party (2-party trades).
        for (const from of t.parties) {
            const to = t.parties.find(x => x !== from) as string;
            const side = t.gives[from];
            const pf = this.data.players[from];
            const pt = this.data.players[to];
            for (const id of side.buildings) this.data.board[id].owner = to;
            for (const s of SHOP_TYPES) {
                const n = side.tiles[s] || 0;
                if (n) {
                    pf.hand[s] = (pf.hand[s] || 0) - n;
                    if (!pf.hand[s]) delete pf.hand[s];
                    pt.hand[s] = (pt.hand[s] || 0) + n;
                }
            }
            pf.money -= side.money;
            pt.money += side.money;
        }
        t.status = 'done';
        for (const pid of t.parties) this.data.players[pid].tradeDone = false;
        const [a, b] = t.parties;
        this.event('trade', `{${a}} and {${b}} made a deal`, t.proposer, t.id);

        // Invalidate other open offers whose (public) assets no longer exist.
        for (const other of this.data.trades) {
            if (other.status !== 'open') continue;
            for (const pid of other.parties) {
                const problem = this.assetProblem(pid, other.gives[pid]);
                if (problem) {
                    other.status = 'invalid';
                    other.note = problem;
                    break;
                }
            }
        }
    }

    public reject_trade(pid: string, id: number) {
        this.requirePhase(Phase.Trade);
        const t = this.openTrade(id);
        if (t.parties.indexOf(pid) === -1) throw new Error('You are not part of this offer');
        if (t.proposer === pid) {
            t.status = 'cancelled';
        } else {
            t.status = 'rejected';
            this.notify(t.proposer, 'Your offer was declined');
        }
    }

    public set_trade_done(pid: string, done: boolean) {
        this.requirePhase(Phase.Trade);
        this.player(pid).tradeDone = !!done;
        if (this.data.playerIds.every(x => this.data.players[x].tradeDone)) {
            this.end_trading();
        }
    }

    private end_trading() {
        for (const t of this.data.trades) {
            if (t.status === 'open') t.status = 'expired';
        }
        this.data.phase = Phase.Place;
        for (const pid of this.data.playerIds) {
            const p = this.data.players[pid];
            p.placeDone = false;
            p.placedThisRound = [];
            // Nothing to place? Auto-confirm so nobody waits on an empty turn.
            const vacant = this.data.board.some(c => c && c.owner === pid && !c.shop);
            if (totalTiles(p.hand) === 0 || !vacant) p.placeDone = true;
        }
        this.event('phase', 'Trading closed — build your shops');
        this.maybe_finish_placing();
    }

    // -----------------------------------------------------------------------
    // Phase 4: place shop tiles
    // -----------------------------------------------------------------------

    public place_tile(pid: string, id: number, shop: ShopType) {
        this.requirePhase(Phase.Place);
        const p = this.player(pid);
        if (p.placeDone) throw new Error('You already confirmed your placements');
        const cell = this.data.board[id];
        if (!cell || cell.owner !== pid) throw new Error('You can only build on your own buildings');
        if (cell.shop) throw new Error('That building already has a shop');
        if (!SHOPS[shop] || !(p.hand[shop] > 0)) throw new Error('You do not have that tile');
        cell.shop = shop;
        p.hand[shop] = (p.hand[shop] || 0) - 1;
        if (!p.hand[shop]) delete p.hand[shop];
        p.placedThisRound.push(id);
    }

    public undo_place(pid: string, id: number) {
        this.requirePhase(Phase.Place);
        const p = this.player(pid);
        if (p.placeDone) throw new Error('You already confirmed your placements');
        const idx = p.placedThisRound.indexOf(id);
        if (idx === -1) throw new Error('Placed tiles are permanent once confirmed');
        const shop = this.data.board[id].shop as ShopType;
        this.data.board[id].shop = null;
        p.hand[shop] = (p.hand[shop] || 0) + 1;
        p.placedThisRound.splice(idx, 1);
    }

    public set_place_done(pid: string, done: boolean) {
        this.requirePhase(Phase.Place);
        this.player(pid).placeDone = !!done;
        this.maybe_finish_placing();
    }

    private maybe_finish_placing() {
        if (this.data.playerIds.every(x => this.data.players[x].placeDone)) {
            this.pay_income();
        }
    }

    // -----------------------------------------------------------------------
    // Phase 5/6: income and year advance
    // -----------------------------------------------------------------------

    private pay_income() {
        for (const pid of this.data.playerIds) {
            const p = this.data.players[pid];
            const biz = businessesOf(this.data.board, pid);
            const total = biz.reduce((n, b) => n + b.income, 0);
            p.money += total;
            p.incomeHistory.push(total);
            p.lastBusinesses = biz;
            p.ready = false;
            p.placedThisRound = [];
        }
        if (this.data.round >= ROUNDS) {
            this.finish_game();
        } else {
            this.data.phase = Phase.Income;
            this.event('income', `${this.year()} income has been paid`);
        }
    }

    public set_ready(pid: string) {
        this.requirePhase(Phase.Income);
        this.player(pid).ready = true;
        if (this.data.playerIds.every(x => this.data.players[x].ready)) {
            this.data.round += 1;
            this.begin_round();
        }
    }

    private finish_game() {
        this.data.phase = Phase.GameOver;
        const ids = this.data.playerIds;
        const best = Math.max(...ids.map(id => this.data.players[id].money));
        let winners = ids.filter(id => this.data.players[id].money === best);
        if (winners.length > 1) {
            const mostTiles = Math.max(...winners.map(id => tilesOnBoard(this.data.board, id)));
            winners = winners.filter(id => tilesOnBoard(this.data.board, id) === mostTiles);
        }
        this.data.winnerIds = winners;
        this.event('gameover', 'The game is over — fortunes revealed');
    }

    /** Final ranking (only meaningful at game over). */
    public standings(): { id: string; money: number; tiles: number }[] {
        return this.data.playerIds
            .map(id => ({ id, money: this.data.players[id].money, tiles: tilesOnBoard(this.data.board, id) }))
            .sort((a, b) => (b.money - a.money) || (b.tiles - a.tiles));
    }

    // -----------------------------------------------------------------------
    // Host override for stalled games
    // -----------------------------------------------------------------------

    public force_advance() {
        switch (this.data.phase) {
            case Phase.Select: {
                const { kept } = this.deal_info();
                for (const pid of this.data.playerIds) {
                    const p = this.data.players[pid];
                    if (!p.kept) {
                        p.kept = p.dealt.slice(0, kept);
                        this.notify(pid, 'The host locked in your buildings for you');
                    }
                }
                this.reveal_buildings();
                break;
            }
            case Phase.Trade:
                for (const pid of this.data.playerIds) this.data.players[pid].tradeDone = true;
                this.end_trading();
                break;
            case Phase.Place:
                for (const pid of this.data.playerIds) this.data.players[pid].placeDone = true;
                this.maybe_finish_placing();
                break;
            case Phase.Income:
                for (const pid of this.data.playerIds) this.data.players[pid].ready = true;
                this.data.round += 1;
                this.begin_round();
                break;
            default:
                break;
        }
    }
}
