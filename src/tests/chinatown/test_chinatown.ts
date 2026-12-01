/**
 * test_chinatown.ts - Chinatown tests.
 *   Type A: pure data helpers + ChinatownGameState engine logic.
 *   Type B: end-to-end via GameRuleTest (remote methods + per-client props).
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';

import {
    ADJ, ALL_BUILDINGS, BUILDING_POS, DEAL_TABLE, SHOP_TYPES, tileCount, emptyBoard,
    businessesOf, incomeOf, Board, ShopType, placementGain, fmtMoney
} from '../../rules/chinatown/ChinatownData';
import { ChinatownGameState, Phase, GameStateData } from '../../rules/chinatown/ChinatownGameState';
import { GameRuleTest } from '../GameRuleTest';

const P = ['A', 'B', 'C'];

/** Put `owner`'s `shop` tiles on the given building ids. */
function build(board: Board, owner: string, shop: ShopType | null, ids: number[]): Board {
    for (const id of ids) board[id] = { owner, shop };
    return board;
}

function newGame(players = P, seed = 7): ChinatownGameState {
    const g = new ChinatownGameState(players);
    g.start_game(seed);
    return g;
}

/** Rehydrate with a modified copy of the raw data. */
function mutate(g: ChinatownGameState, fn: (d: GameStateData) => void): ChinatownGameState {
    const d = JSON.parse(JSON.stringify(g.get_data()));
    fn(d);
    return ChinatownGameState.from_data(d, d.playerIds);
}

/** Everyone keeps their first N dealt cards. */
function keepAll(g: ChinatownGameState) {
    const { kept } = g.deal_info();
    for (const pid of g.get_data().playerIds) {
        g.choose_buildings(pid, g.get_data().players[pid].dealt.slice(0, kept));
    }
}

describe('Chinatown', () => {
    // ======================================================================
    describe('Board data', () => {
        it('has exactly 85 buildings in 6 districts', () => {
            assert.equal(ALL_BUILDINGS.length, 85);
            assert.equal(Object.keys(BUILDING_POS).length, 85);
            const perDistrict = [0, 0, 0, 0, 0, 0];
            ALL_BUILDINGS.forEach(id => perDistrict[BUILDING_POS[id].district]++);
            assert.deepEqual(perDistrict, [15, 12, 15, 16, 12, 15]);
        });

        it('adjacency is orthogonal, symmetric and never crosses districts', () => {
            for (const id of ALL_BUILDINGS) {
                for (const nb of ADJ[id]) {
                    assert.ok(ADJ[nb].indexOf(id) !== -1, `${id}<->${nb} symmetric`);
                    assert.equal(BUILDING_POS[nb].district, BUILDING_POS[id].district);
                    const a = BUILDING_POS[id], b = BUILDING_POS[nb];
                    assert.equal(Math.abs(a.row - b.row) + Math.abs(a.col - b.col), 1);
                }
            }
            // District edges / gaps
            assert.equal(ADJ[15].indexOf(16), -1, '15 and 16 are in different districts');
            assert.deepEqual([...ADJ[1]].sort((x, y) => x - y), [2, 3]);
            assert.deepEqual([...ADJ[34]].sort((x, y) => x - y), [31, 35], '34 has a gap below it');
            assert.deepEqual([...ADJ[55]].sort((x, y) => x - y), [53, 56, 57]);
        });

        it('matches the rulebook examples', () => {
            // Tea houses at 16, 17, 19 are connected (trade example).
            const b = build(emptyBoard(), 'Lucy', 'teahouse', [16, 17, 19]);
            assert.deepEqual(businessesOf(b, 'Lucy').map(x => x.size), [3]);
            // Factories 52-53 and 56 are joined by 55.
            const f = build(emptyBoard(), 'S', 'factory', [52, 53, 56]);
            assert.equal(businessesOf(f, 'S').length, 2);
            build(f, 'S', 'factory', [55]);
            assert.deepEqual(businessesOf(f, 'S').map(x => x.size), [4]);
        });

        it('has 90 shop tiles (max + 3 of each type)', () => {
            assert.equal(SHOP_TYPES.reduce((n, t) => n + tileCount(t), 0), 90);
            assert.equal(tileCount('photo'), 6);
            assert.equal(tileCount('restaurant'), 9);
        });

        it('never runs out of building cards or tiles', () => {
            for (const n of [3, 4, 5]) {
                let deck = 85, bag = 90;
                for (const [dealt, kept, tiles] of DEAL_TABLE[n]) {
                    assert.ok(deck >= dealt * n, `${n}p deck`);
                    deck -= kept * n;
                    bag -= tiles * n;
                    assert.ok(bag >= 0, `${n}p bag`);
                }
            }
        });
    });

    // ======================================================================
    describe('Scoring', () => {
        it('scores the rulebook income example ($120k)', () => {
            const b = emptyBoard();
            build(b, 'S', 'seafood', [71, 72, 75]);
            build(b, 'S', 'laundry', [80, 81, 85]);
            build(b, 'S', 'factory', [52, 53, 56]);
            build(b, 'S', null, [55, 76, 84]);
            assert.equal(incomeOf(b, 'S'), 50 + 40 + 20 + 10);
        });

        it('separates same-type tiles owned by different players', () => {
            const b = emptyBoard();
            build(b, 'C', 'tropicalfish', [47, 48, 51]);
            build(b, 'G', 'tropicalfish', [52]);
            assert.equal(incomeOf(b, 'C'), 40);
            assert.equal(incomeOf(b, 'G'), 10);
            b[52].owner = 'C';
            assert.equal(incomeOf(b, 'C'), 80, 'complete fish shop of 4');
        });

        it('splits overflow into a complete business plus the remainder', () => {
            const b = build(emptyBoard(), 'C', 'photo', [35, 37, 38, 40, 41]);
            const biz = businessesOf(b, 'C');
            assert.deepEqual(biz.map(x => [x.size, x.complete]).sort(), [[2, false], [3, true]]);
            assert.equal(incomeOf(b, 'C'), 50 + 20);
        });

        it('computes placement gain', () => {
            const b = build(emptyBoard(), 'A', 'dimsum', [59, 60]);
            build(b, 'A', null, [61, 70]);
            assert.equal(placementGain(b, 'A', 61, 'dimsum'), 20, 'size 2→3 is 20k→40k');
            assert.equal(placementGain(b, 'A', 70, 'dimsum'), 10);
        });

        it('formats money', () => {
            assert.equal(fmtMoney(50), '$50k');
            assert.equal(fmtMoney(1500), '$1.5M');
        });
    });

    // ======================================================================
    describe('Type A: game state', () => {
        it('rejects fewer than 3 or more than 5 players', () => {
            assert.throws(() => new ChinatownGameState(['A', 'B']).start_game(1));
            assert.throws(() => new ChinatownGameState(['A', 'B', 'C', 'D', 'E', 'F']).start_game(1));
        });

        it('deals per Table 1 and starts everyone with $50k', () => {
            const g = newGame(['A', 'B', 'C', 'D']);
            const d = g.get_data();
            assert.equal(d.phase, Phase.Select);
            for (const pid of d.playerIds) {
                assert.equal(d.players[pid].dealt.length, 6);
                assert.equal(d.players[pid].money, 50);
            }
            assert.equal(d.deck.length, 85 - 24);
            assert.equal(d.bag.length, 90);
        });

        it('is deterministic for a seed', () => {
            assert.deepEqual(newGame(P, 42).get_data().deck, newGame(P, 42).get_data().deck);
        });

        it('requires the exact number of kept cards from your own deal', () => {
            const g = newGame();
            const dealt = g.get_data().players.A.dealt;
            assert.throws(() => g.choose_buildings('A', dealt.slice(0, 4)));
            const notMine = g.get_data().players.B.dealt.slice(0, 5);
            assert.throws(() => g.choose_buildings('A', notMine));
            g.choose_buildings('A', dealt.slice(0, 5));
            assert.equal(g.get_data().phase, Phase.Select, 'waits for everyone');
        });

        it('reveals buildings, returns unkept cards and draws tiles once all choose', () => {
            const g = newGame();
            const deckBefore = g.get_data().deck.length; // 85 - 21
            keepAll(g);
            const d = g.get_data();
            assert.equal(d.phase, Phase.Trade);
            assert.equal(d.deck.length, deckBefore + 3 * 2, '2 unkept cards each returned');
            for (const pid of P) {
                const owned = d.board.filter(c => c && c.owner === pid).length;
                assert.equal(owned, 5);
                assert.equal(Object.values(d.players[pid].hand).reduce((a: number, b: any) => a + b, 0), 7);
                assert.deepEqual(d.players[pid].dealt, []);
            }
            assert.equal(d.bag.length, 90 - 21);
        });

        describe('trading', () => {
            const setup = () => {
                let g = newGame();
                keepAll(g);
                g = mutate(g, d => {
                    d.board = emptyBoard();
                    build(d.board, 'A', null, [1, 2]);
                    build(d.board, 'B', 'photo', [3]);
                    d.players.A.hand = { photo: 2 };
                    d.players.B.hand = { florist: 1 };
                    d.players.A.money = 50;
                    d.players.B.money = 50;
                });
                return g;
            };

            it('executes a two-sided deal when both accept', () => {
                const g = setup();
                g.propose_trade('A', 'B', { buildings: [1], tiles: { photo: 1 }, money: 20 }, { buildings: [3], tiles: { florist: 1 }, money: 0 });
                const id = g.get_data().trades[0].id;
                assert.equal(g.get_data().trades[0].status, 'open');
                g.accept_trade('B', id);
                const d = g.get_data();
                assert.equal(d.trades[0].status, 'done');
                assert.equal(d.board[1].owner, 'B');
                assert.equal(d.board[3].owner, 'A');
                assert.equal(d.board[3].shop, 'photo', 'shop stays on the building');
                assert.deepEqual(d.players.A.hand, { photo: 1, florist: 1 });
                assert.deepEqual(d.players.B.hand, { photo: 1 });
                assert.equal(d.players.A.money, 30);
                assert.equal(d.players.B.money, 70);
            });

            it('validates what the proposer gives and what is asked', () => {
                const g = setup();
                assert.throws(() => g.propose_trade('A', 'B', { buildings: [3], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 0 }), /no longer owned/);
                assert.throws(() => g.propose_trade('A', 'B', { buildings: [], tiles: {}, money: 60 }, { buildings: [3], tiles: {}, money: 0 }), /money/);
                assert.throws(() => g.propose_trade('A', 'B', { buildings: [], tiles: {}, money: 15 }, { buildings: [3], tiles: {}, money: 0 }), /\$10k/);
                assert.throws(() => g.propose_trade('A', 'A', { buildings: [1], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 0 }));
                assert.throws(() => g.propose_trade('A', 'B', { buildings: [], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 0 }));
                assert.throws(() => g.propose_trade('A', 'B', { buildings: [], tiles: {}, money: 0 }, { buildings: [], tiles: { photo: 1 }, money: 0 }), /Photo/);
            });

            it('fails gracefully (no throw) when the payer cannot cover cash at accept time', () => {
                const g = setup();
                g.propose_trade('A', 'B', { buildings: [1], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 80 });
                const id = g.get_data().trades[0].id;
                g.accept_trade('B', id);
                const d = g.get_data();
                assert.equal(d.trades[0].status, 'invalid');
                assert.equal(d.board[1].owner, 'A', 'nothing moved');
                assert.ok(d.notices.B && /you do not have enough cash/.test(d.notices.B.text));
                assert.ok(d.notices.A && /other side/.test(d.notices.A.text));
            });

            it('invalidates other offers whose assets were traded away', () => {
                const g = setup();
                g.propose_trade('A', 'B', { buildings: [1], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 0 });
                g.propose_trade('A', 'C', { buildings: [1], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 0 });
                const [t1, t2] = g.get_data().trades;
                g.accept_trade('B', t1.id);
                assert.equal(g.get_data().trades[1].status, 'invalid');
                assert.throws(() => g.accept_trade('C', t2.id), /no longer open/);
            });

            it('supports decline, withdraw and counter-offers', () => {
                const g = setup();
                g.propose_trade('A', 'B', { buildings: [1], tiles: {}, money: 0 }, { buildings: [3], tiles: {}, money: 0 });
                let t = g.get_data().trades[0];
                g.reject_trade('B', t.id);
                assert.equal(g.get_data().trades[0].status, 'rejected');

                g.propose_trade('A', 'B', { buildings: [1], tiles: {}, money: 0 }, { buildings: [3], tiles: {}, money: 0 });
                t = g.get_data().trades[1];
                g.propose_trade('B', 'A', { buildings: [3], tiles: {}, money: 0 }, { buildings: [1, 2], tiles: {}, money: 0 }, t.id);
                assert.equal(g.get_data().trades[1].status, 'countered');
                const counter = g.get_data().trades[2];
                assert.equal(counter.proposer, 'B');
                g.reject_trade('B', counter.id);
                assert.equal(g.get_data().trades[2].status, 'cancelled');
                assert.throws(() => g.reject_trade('C', g.get_data().trades[0].id));
            });

            it('ends trading only when everyone is done; a new offer reopens the recipient', () => {
                const g = setup();
                g.set_trade_done('A', true);
                g.set_trade_done('B', true);
                g.propose_trade('C', 'B', { buildings: [], tiles: {}, money: 10 }, { buildings: [], tiles: {}, money: 0 });
                assert.equal(g.get_data().players.B.tradeDone, false);
                g.set_trade_done('B', true);
                assert.equal(g.get_data().phase, Phase.Trade);
                g.set_trade_done('C', true);
                const d = g.get_data();
                assert.equal(d.phase, Phase.Place);
                assert.ok(d.trades.every(t => t.status !== 'open'), 'open offers expire');
            });
        });

        describe('placing and income', () => {
            const atPlace = () => {
                let g = newGame();
                keepAll(g);
                g = mutate(g, d => {
                    d.board = emptyBoard();
                    build(d.board, 'A', null, [59, 60, 61]);
                    build(d.board, 'B', null, [1]);
                    d.players.A.hand = { dimsum: 3 };
                    d.players.B.hand = {};
                    d.players.C.hand = { photo: 1 };
                });
                P.forEach(pid => g.set_trade_done(pid, true));
                return g;
            };

            it('auto-confirms players with nothing to build', () => {
                const d = atPlace().get_data();
                assert.equal(d.phase, Phase.Place);
                assert.equal(d.players.B.placeDone, true, 'no tiles');
                assert.equal(d.players.C.placeDone, true, 'no buildings');
                assert.equal(d.players.A.placeDone, false);
            });

            it('places only on own vacant buildings, supports undo, then pays income', () => {
                const g = atPlace();
                assert.throws(() => g.place_tile('A', 1, 'dimsum'), /own buildings/);
                assert.throws(() => g.place_tile('A', 59, 'photo'), /tile/);
                g.place_tile('A', 59, 'dimsum');
                assert.throws(() => g.place_tile('A', 59, 'dimsum'), /already has/);
                g.place_tile('A', 60, 'dimsum');
                g.place_tile('A', 61, 'dimsum');
                g.undo_place('A', 61);
                assert.equal(g.get_data().board[61].shop, null);
                assert.equal(g.get_data().players.A.hand.dimsum, 1);

                g.set_place_done('A', true);
                const d = g.get_data();
                assert.equal(d.phase, Phase.Income);
                assert.equal(d.players.A.money, 50 + 20);
                assert.deepEqual(d.players.A.incomeHistory, [20]);
                assert.throws(() => g.undo_place('A', 60));
            });

            it('advances the year once everyone continues, then plays out six rounds', () => {
                let g = atPlace();
                g.set_place_done('A', true);
                P.forEach(pid => g.set_ready(pid));
                assert.equal(g.get_data().round, 2);
                assert.equal(g.get_data().phase, Phase.Select);
                assert.equal(g.get_data().players.A.dealt.length, 6, '3p round 2 deals 6');

                for (let r = 2; r <= 6; r++) {
                    keepAll(g);
                    P.forEach(pid => g.set_trade_done(pid, true));
                    P.forEach(pid => { if (!g.get_data().players[pid].placeDone) g.set_place_done(pid, true); });
                    if (r < 6) P.forEach(pid => g.set_ready(pid));
                }
                const d = g.get_data();
                assert.equal(d.phase, Phase.GameOver);
                assert.ok(d.winnerIds.length >= 1);
                assert.equal(d.players.A.incomeHistory.length, 6);
                assert.equal(d.players.A.money, 50 + d.players.A.incomeHistory.reduce((a, b) => a + b, 0));
            });

            it('breaks money ties by shops on the board', () => {
                let g = atPlace();
                g = mutate(g, d => {
                    d.round = 6;
                    d.players.A.money = 100; d.players.B.money = 120; d.players.C.money = 110;
                    build(d.board, 'C', 'photo', [40]);
                    d.players.A.hand = {};
                });
                g.set_place_done('A', true);
                // C's 1-tile photo earns +10 → B and C tie on $120k; C has more shops on the board.
                const d = g.get_data();
                assert.equal(d.phase, Phase.GameOver);
                assert.deepEqual(d.winnerIds, ['C']);
            });

            it('host can force any phase forward', () => {
                const g = newGame();
                g.force_advance();
                assert.equal(g.get_data().phase, Phase.Trade);
                g.force_advance();
                assert.equal(g.get_data().phase, Phase.Place);
                g.force_advance();
                assert.equal(g.get_data().phase, Phase.Income);
                g.force_advance();
                assert.equal(g.get_data().round, 2);
            });
        });
    });

    // ======================================================================
    describe('Type B: integration (GameRuleTest)', () => {
        const readState = (raw: any): GameStateData => (typeof raw.get_data === 'function' ? raw.get_data() : raw.data);

        it('refuses to start with only 2 players', () => {
            const test = new GameRuleTest('chinatown', 1);
            assert.throws(() => test.invokeHostMethod('startGame'));
        });

        it('plays a round through remote methods and keeps money private', () => {
            const test = new GameRuleTest('chinatown', 2); // host + 2 clients
            test.invokeHostMethod('startGame');
            assert.equal(test.getHostData('lobby_started'), true);

            let d = readState(test.getHostData('gameState'));
            const [host, c0, c1] = d.playerIds;
            assert.equal(d.playerIds.length, 3);
            const keep = (pid: string) => d.players[pid].dealt.slice(0, 5);

            test.invokeHostMethod('chooseBuildings', keep(host));
            test.invokeClientMethod(0, 'chooseBuildings', keep(c0));
            test.invokeClientMethod(1, 'chooseBuildings', keep(c1));
            d = readState(test.getHostData('gameState'));
            assert.equal(d.phase, Phase.Trade);

            // client 0 gives a building to client 1 for $10k
            const b = d.board.findIndex((c, i) => i > 0 && c.owner === c0);
            test.invokeClientMethod(0, 'proposeTrade', c1,
                { buildings: [b], tiles: {}, money: 0 }, { buildings: [], tiles: {}, money: 10 }, null);
            d = readState(test.getHostData('gameState'));
            const tradeId = d.trades[0].id;
            test.invokeClientMethod(1, 'acceptTrade', tradeId);
            d = readState(test.getHostData('gameState'));
            assert.equal(d.board[b].owner, c1);
            assert.equal(d.players[c0].money, 60);
            assert.equal(d.players[c1].money, 40);

            // Each client only receives its own balance; public players carry no money mid-game.
            const props = (pid: string) => (test as any).hostGameObject.reactProps[pid];
            assert.equal(props(c0).myMoney, 60);
            assert.equal(props(c1).myMoney, 40);
            assert.ok(props(c0).players.every((p: any) => p.money === null), 'no balances leaked');
            assert.deepEqual(props(c1).myDealt, []);

            test.invokeHostMethod('setTradeDone', true);
            test.invokeClientMethod(0, 'setTradeDone', true);
            test.invokeClientMethod(1, 'setTradeDone', true);
            d = readState(test.getHostData('gameState'));
            assert.equal(d.phase, Phase.Place);

            test.invokeHostMethod('forceAdvance');
            d = readState(test.getHostData('gameState'));
            assert.equal(d.phase, Phase.Income);
        });

        it('only lets the host force the game forward', () => {
            const test = new GameRuleTest('chinatown', 2);
            test.invokeHostMethod('startGame');
            assert.throws(() => test.invokeClientMethod(0, 'forceAdvance'));
            test.invokeHostMethod('forceAdvance');
            assert.equal(readState(test.getHostData('gameState')).phase, Phase.Trade);
        });
    });
});

