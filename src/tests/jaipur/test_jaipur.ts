/**
 * test_jaipur.ts - Comprehensive tests for Jaipur
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';
import { JaipurGameState as GameState, GameStatus, GameStateData, Card } from '../../rules/jaipur/JaipurGameState';
import { planMove, previewSale, Selection } from '../../rules/jaipur/JaipurPlan';
import { GameRuleTest } from '../GameRuleTest';

describe('Jaipur Game Logic', () => {
    describe('Type A: JaipurGameState Unit Tests', () => {
        describe('Setup and Deal', () => {
            it('should deal cards and setup market and tokens correctly', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                assert.strictEqual(data.status, GameStatus.Active);
                assert.strictEqual(data.playerIds.length, 2);
                assert.strictEqual(data.currentPlayerId, 'alice');
                
                // Market has exactly 5 cards
                assert.strictEqual(data.market.length, 5);

                // Market must contain at least 3 camels (since 3 camels are placed directly during setup)
                const marketCamels = data.market.filter(c => c.type === 'camels').length;
                assert.ok(marketCamels >= 3, 'Market should have at least 3 camels');

                // Players should have total 5 cards distributed between hand and herd
                for (const pid of players) {
                    const pState = data.players[pid];
                    const totalDealt = pState.hand.length + pState.herd.length;
                    assert.strictEqual(totalDealt, 5, `${pid} should be dealt 5 cards total`);
                    
                    // Hand must not contain any camel cards (moved to herd automatically)
                    const handCamels = pState.hand.filter(c => c.type === 'camels').length;
                    assert.strictEqual(handCamels, 0, `${pid} hand must not contain camels`);
                    assert.strictEqual(pState.herd.length, pState.herd.filter(c => c.type === 'camels').length, `${pid} herd must only contain camels`);
                }

                // Check goods token stacks are populated
                assert.deepEqual(data.goodsTokens['diamonds'], [7, 7, 5, 5, 5]);
                assert.deepEqual(data.goodsTokens['gold'], [6, 6, 5, 5, 5]);
                assert.deepEqual(data.goodsTokens['silver'], [5, 5, 5, 5, 5]);
                assert.deepEqual(data.goodsTokens['cloth'], [5, 3, 3, 2, 2, 1, 1]);
                assert.deepEqual(data.goodsTokens['spice'], [5, 3, 3, 2, 2, 1, 1]);
                assert.deepEqual(data.goodsTokens['leather'], [4, 3, 2, 1, 1, 1, 1, 1, 1]);

                // Check bonus piles hold their fixed values, in some order
                const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
                assert.deepEqual(sorted(data.bonusTokens['3']), [1, 1, 2, 2, 2, 3, 3]);
                assert.deepEqual(sorted(data.bonusTokens['4']), [4, 4, 5, 5, 6, 6]);
                assert.deepEqual(sorted(data.bonusTokens['5']), [8, 8, 9, 10, 10]);
            });
        });

        describe('Action B - Take Single Good', () => {
            it('should take exactly one good and refill the market', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();

                // The dealt market can be all camels; guarantee a good to take
                data.market[4] = { id: 900, type: 'leather' };
                const targetCard = data.market[4];
                const mockedGame = GameState.from_data(data, players);

                const initialHandSize = data.players['alice'].hand.length;
                const initialDeckSize = data.deck.length;

                // Alice takes it
                mockedGame.take_single_good('alice', targetCard.id);

                const nextData = mockedGame.get_data();
                assert.strictEqual(nextData.players['alice'].hand.length, initialHandSize + 1, 'Alice hand size should increase by 1');
                assert.ok(nextData.players['alice'].hand.some(c => c.id === targetCard.id), 'Target card should be in Alice hand');
                
                // Market should be refilled to 5 cards
                assert.strictEqual(nextData.market.length, 5, 'Market should be refilled to 5 cards');
                assert.strictEqual(nextData.deck.length, initialDeckSize - 1, 'Deck size should decrease by 1');
                
                // Turn passes to Bob
                assert.strictEqual(nextData.currentPlayerId, 'bob', 'Turn should pass to Bob');
            });

            it('should prevent taking camels with take_single_good', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                const camelCard = data.market.find(c => c.type === 'camels');
                assert.ok(camelCard, 'There should be a camel in the market');

                assert.throws(() => {
                    game.take_single_good('alice', camelCard.id);
                }, /Camels cannot be taken with a single good action/);
            });

            it('should enforce hand limit of 7 cards at the end of the turn', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                
                // Mock Alice hand to have 7 cards already
                data.players['alice'].hand = [
                    { id: 101, type: 'leather' },
                    { id: 102, type: 'leather' },
                    { id: 103, type: 'leather' },
                    { id: 104, type: 'leather' },
                    { id: 105, type: 'leather' },
                    { id: 106, type: 'leather' },
                    { id: 107, type: 'leather' }
                ];
                // The dealt market can be all camels; guarantee a good to take
                data.market[4] = { id: 900, type: 'leather' };
                const targetCard = data.market[4];

                const mockedGame = GameState.from_data(data, players);
                assert.throws(() => {
                    mockedGame.take_single_good('alice', targetCard.id);
                }, /exceed hand limit of 7 cards/);
            });
        });

        describe('Action C - Take All Camels', () => {
            it('should take all camels from market and put them in the herd', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                
                // Force market to have exactly 3 camels and 2 leather
                data.market = [
                    { id: 10, type: 'camels' },
                    { id: 11, type: 'camels' },
                    { id: 12, type: 'camels' },
                    { id: 13, type: 'leather' },
                    { id: 14, type: 'leather' }
                ];
                data.players['alice'].herd = [];
                // Mock deck with non-clashing IDs to prevent drawing duplicates of 10, 11, 12
                data.deck = [
                    { id: 999, type: 'spice' },
                    { id: 998, type: 'diamonds' },
                    { id: 997, type: 'gold' }
                ];

                const mockedGame = GameState.from_data(data, players);
                mockedGame.take_all_camels('alice');

                const nextData = mockedGame.get_data();
                // Alice herd should have 3 camels
                assert.strictEqual(nextData.players['alice'].herd.length, 3);
                assert.ok(nextData.players['alice'].herd.every(c => c.type === 'camels'));

                // Market should no longer contain those camels, refilled to 5 cards
                assert.strictEqual(nextData.market.length, 5);
                assert.ok(!nextData.market.some(c => c.id === 10 || c.id === 11 || c.id === 12));
                
                // Turn passes to Bob
                assert.strictEqual(nextData.currentPlayerId, 'bob');
            });
        });

        describe('Action A - Exchange Goods', () => {
            it('should successfully execute a valid 2-for-2 exchange (hand goods for market goods)', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                
                // Force market
                data.market = [
                    { id: 10, type: 'diamonds' },
                    { id: 11, type: 'gold' },
                    { id: 12, type: 'camels' },
                    { id: 13, type: 'camels' },
                    { id: 14, type: 'camels' }
                ];
                // Force Alice hand
                data.players['alice'].hand = [
                    { id: 20, type: 'leather' },
                    { id: 21, type: 'cloth' }
                ];

                const mockedGame = GameState.from_data(data, players);

                // Alice wants to take Diamonds (10) and Gold (11), returning Leather (20) and Cloth (21)
                mockedGame.exchange_goods(
                    'alice',
                    [10, 11],
                    [
                        { id: 20, from: 'hand' },
                        { id: 21, from: 'hand' }
                    ]
                );

                const nextData = mockedGame.get_data();
                // Hand updates
                assert.strictEqual(nextData.players['alice'].hand.length, 2);
                assert.ok(nextData.players['alice'].hand.some(c => c.id === 10 && c.type === 'diamonds'));
                assert.ok(nextData.players['alice'].hand.some(c => c.id === 11 && c.type === 'gold'));

                // Market updates
                assert.strictEqual(nextData.market.length, 5);
                assert.ok(nextData.market.some(c => c.id === 20 && c.type === 'leather'));
                assert.ok(nextData.market.some(c => c.id === 21 && c.type === 'cloth'));
                
                // Turn passes to Bob
                assert.strictEqual(nextData.currentPlayerId, 'bob');
            });

            it('should successfully execute an exchange returning camels from herd', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                
                // Market
                data.market = [
                    { id: 10, type: 'diamonds' },
                    { id: 11, type: 'gold' },
                    { id: 12, type: 'silver' },
                    { id: 13, type: 'cloth' },
                    { id: 14, type: 'spice' }
                ];
                // Alice has no goods, but 2 camels in herd
                data.players['alice'].hand = [];
                data.players['alice'].herd = [
                    { id: 50, type: 'camels' },
                    { id: 51, type: 'camels' }
                ];

                const mockedGame = GameState.from_data(data, players);

                // Take Diamonds (10) and Gold (11), return Camels (50, 51)
                mockedGame.exchange_goods(
                    'alice',
                    [10, 11],
                    [
                        { id: 50, from: 'herd' },
                        { id: 51, from: 'herd' }
                    ]
                );

                const nextData = mockedGame.get_data();
                assert.strictEqual(nextData.players['alice'].hand.length, 2, 'Hand should now contain the 2 goods');
                assert.strictEqual(nextData.players['alice'].herd.length, 0, 'Herd should be empty');
                
                assert.ok(nextData.market.some(c => c.id === 50 && c.type === 'camels'));
                assert.ok(nextData.market.some(c => c.id === 51 && c.type === 'camels'));
            });

            it('should reject exchange if taking same card type as returned', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                data.market = [
                    { id: 10, type: 'cloth' },
                    { id: 11, type: 'gold' },
                    { id: 12, type: 'camels' },
                    { id: 13, type: 'camels' },
                    { id: 14, type: 'camels' }
                ];
                data.players['alice'].hand = [
                    { id: 20, type: 'cloth' },
                    { id: 21, type: 'leather' }
                ];

                const mockedGame = GameState.from_data(data, players);
                // Attempt to take Gold (11) and Cloth (10), returning Cloth (20) and Leather (21)
                // This violates: cannot take and return same card type (cloth) in the same exchange
                assert.throws(() => {
                    mockedGame.exchange_goods(
                        'alice',
                        [10, 11],
                        [
                            { id: 20, from: 'hand' },
                            { id: 21, from: 'hand' }
                        ]
                    );
                }, /taking and returning the same card type/);
            });

            it('should reject exchange if less than 2 cards are exchanged', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                assert.throws(() => {
                    game.exchange_goods('alice', [10], [{ id: 20, from: 'hand' }]);
                }, /requires taking at least 2 cards/);
            });
        });

        describe('Action D - Sell Goods', () => {
            it('should successfully sell cheap goods (Cloth) and award tokens + bonus', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                // Hand with 3 Cloth cards
                data.players['alice'].hand = [
                    { id: 30, type: 'cloth' },
                    { id: 31, type: 'cloth' },
                    { id: 32, type: 'cloth' }
                ];
                // Tokens stack values for cloth
                data.goodsTokens['cloth'] = [5, 3, 3, 2, 2, 1, 1, 1];
                // Shuffled bonus 3-card tokens
                data.bonusTokens['3'] = [2];

                const mockedGame = GameState.from_data(data, players);
                
                // Sell all 3 cloth cards
                mockedGame.sell_goods('alice', 'cloth', [30, 31, 32]);

                const nextData = mockedGame.get_data();
                // Hand should be empty
                assert.strictEqual(nextData.players['alice'].hand.length, 0);
                assert.strictEqual(nextData.discardPile.length, 3);

                // Tokens awarded: 3 cloth tokens (values 5, 3, 3) + 1 bonus3 token (value 2)
                const tokens = nextData.players['alice'].tokens;
                assert.strictEqual(tokens.length, 4);
                
                const rupees = nextData.players['alice'].rupeesThisRound;
                // 5 + 3 + 3 + 2 = 13 rupees
                assert.strictEqual(rupees, 13);
                
                // Stacks check
                assert.strictEqual(nextData.goodsTokens['cloth']?.length, 5);
                assert.strictEqual(nextData.bonusTokens['3'].length, 0);
            });

            it('should reject selling expensive goods (Gold) in single units', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                data.players['alice'].hand = [
                    { id: 40, type: 'gold' }
                ];

                const mockedGame = GameState.from_data(data, players);
                assert.throws(() => {
                    mockedGame.sell_goods('alice', 'gold', [40]);
                }, /requires selling at least 2 cards/);
            });

            it('should allow selling single cheap goods (Leather)', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                data.players['alice'].hand = [
                    { id: 40, type: 'leather' }
                ];
                data.goodsTokens['leather'] = [4, 3, 2];

                const mockedGame = GameState.from_data(data, players);
                mockedGame.sell_goods('alice', 'leather', [40]);

                const nextData = mockedGame.get_data();
                assert.strictEqual(nextData.players['alice'].hand.length, 0);
                assert.strictEqual(nextData.players['alice'].rupeesThisRound, 4);
            });
        });

        describe('Round and Game End Triggers', () => {
            it('should award Seal of Excellence at round end and check game win conditions', () => {
                const players = ['alice', 'bob'];
                const game = new GameState(players);
                game.start_game('alice');

                const data = game.get_data();
                
                // Setup scores
                data.players['alice'].rupeesThisRound = 20;
                data.players['alice'].herd = [
                    { id: 201, type: 'camels' },
                    { id: 202, type: 'camels' }
                ]; // 2 camels
                
                data.players['bob'].rupeesThisRound = 18;
                data.players['bob'].herd = [
                    { id: 203, type: 'camels' }
                ]; // 1 camel

                const mockedGame = GameState.from_data(data, players);

                // Trigger round end
                mockedGame.resolve_round_end();

                const endData = mockedGame.get_data();
                assert.strictEqual(endData.status, GameStatus.RoundEnd);
                
                // Alice gets camel token (+5 rupees) -> Total Alice: 25, Bob: 18
                assert.strictEqual(endData.camelTokenClaimedBy, 'alice');
                assert.strictEqual(endData.players['alice'].rupeesThisRound, 25);
                
                // Alice gets Seal of Excellence
                assert.strictEqual(endData.players['alice'].seals, 1);
                assert.strictEqual(endData.players['bob'].seals, 0);

                // Start next round
                mockedGame.next_round();
                
                const round2Data = mockedGame.get_data();
                assert.strictEqual(round2Data.status, GameStatus.Active);
                assert.strictEqual(round2Data.roundNumber, 2);
                
                // Mock Alice winning second seal
                round2Data.players['alice'].rupeesThisRound = 30;
                round2Data.players['bob'].rupeesThisRound = 10;
                
                const mockedRound2 = GameState.from_data(round2Data, players);
                mockedRound2.resolve_round_end();

                const finalData = mockedRound2.get_data();
                assert.strictEqual(finalData.status, GameStatus.GameOver);
                assert.strictEqual(finalData.winnerId, 'alice');
            });
        });
    });

    describe('Market places, move records and restarts', () => {
        const players = ['alice', 'bob'];
        const fixture = (patch?: (d: GameStateData) => void) => {
            const game = new GameState(players);
            game.start_game('alice');
            const data = game.get_data();
            data.market = [
                { id: 110, type: 'camels' },
                { id: 111, type: 'gold' },
                { id: 112, type: 'camels' },
                { id: 113, type: 'spice' },
                { id: 114, type: 'cloth' }
            ];
            data.deck = [{ id: 201, type: 'leather' }, { id: 202, type: 'silver' }];
            data.players['alice'].hand = [{ id: 301, type: 'leather' }, { id: 302, type: 'leather' }];
            data.players['alice'].herd = [{ id: 401, type: 'camels' }];
            if (patch) patch(data);
            return GameState.from_data(data, players);
        };
        const ids = (game: GameState) => game.get_data().market.map(c => c.id);

        it('should refill each vacated place without moving the rest of the market', () => {
            const single = fixture();
            single.take_single_good('alice', 111);
            assert.deepEqual(ids(single), [110, 201, 112, 113, 114]);

            const camels = fixture();
            camels.take_all_camels('alice');
            assert.deepEqual(ids(camels), [201, 111, 202, 113, 114]);

            const swap = fixture();
            swap.exchange_goods('alice', [114, 111], [{ id: 301, from: 'hand' }, { id: 401, from: 'herd' }]);
            assert.deepEqual(ids(swap), [110, 401, 112, 113, 301]);
        });

        it('should end the round when the deck cannot refill every place', () => {
            const game = fixture(d => { d.deck = [{ id: 201, type: 'leather' }]; });
            game.take_all_camels('alice');
            assert.deepEqual(ids(game), [201, 111, 113, 114]);
            assert.notEqual(game.get_data().status, GameStatus.Active);
        });

        it('should reject taking the same market card twice', () => {
            const game = fixture();
            assert.throws(() => game.exchange_goods('alice', [111, 111],
                [{ id: 301, from: 'hand' }, { id: 302, from: 'hand' }]), /same market card twice/);
            assert.deepEqual(ids(game), [110, 111, 112, 113, 114]);
        });

        it('should record what moved, and count every event', () => {
            const game = fixture(d => { d.goodsTokens['leather'] = [4, 3]; });
            const before = game.get_data().seq || 0;
            game.sell_goods('alice', 'leather', [301, 302]);
            const data = game.get_data();
            assert.equal(data.seq, before + 1);
            assert.deepEqual(data.lastMove!.sold, ['leather', 'leather']);
            assert.deepEqual(data.lastMove!.tokens, [{ type: 'leather', value: 4 }, { type: 'leather', value: 3 }]);

            const swap = fixture();
            swap.exchange_goods('alice', [111, 113], [{ id: 301, from: 'hand' }, { id: 401, from: 'herd' }]);
            assert.deepEqual(swap.get_data().lastMove!.taken, ['gold', 'spice']);
            assert.deepEqual(swap.get_data().lastMove!.returned, ['leather', 'camels']);
        });

        it('should clear seals and rounds for a new game, but keep them between rounds', () => {
            const game = fixture(d => { d.players['alice'].rupeesThisRound = 20; });
            game.resolve_round_end();
            game.next_round();
            assert.equal(game.get_data().players['alice'].seals, 1);
            assert.equal(game.get_data().roundNumber, 2);

            game.new_game();
            const data = game.get_data();
            assert.equal(data.status, GameStatus.Active);
            assert.equal(data.roundNumber, 1);
            assert.deepEqual(data.roundResults, []);
            assert.equal(data.players['alice'].seals, 0);
        });
    });

    describe('Move planning', () => {
        const players = ['alice', 'bob'];

        const planFor = (data: GameStateData, selection: Selection) => planMove({
            market: data.market,
            hand: data.players['alice'].hand,
            herdSize: data.players['alice'].herd.length,
            tokens: data.goodsTokens,
            bonuses: {
                '3': data.bonusTokens['3'].length,
                '4': data.bonusTokens['4'].length,
                '5': data.bonusTokens['5'].length
            },
            selection
        });

        it('should preview a sale: tokens, bonus and whether it ends the round', () => {
            const tokens = { diamonds: [], gold: [], silver: [5], cloth: [5, 3, 3, 2], spice: [1], leather: [4] };
            const bonuses = { '3': 1, '4': 0, '5': 2 };
            assert.deepEqual(previewSale('cloth', 3, tokens, bonuses),
                { type: 'cloth', count: 3, tokens: [5, 3, 3], total: 11, bonus: '3', endsRound: false });
            assert.equal(previewSale('cloth', 4, tokens, bonuses).bonus, null); // that pile is empty
            assert.equal(previewSale('cloth', 4, tokens, bonuses).endsRound, true);
            assert.deepEqual(previewSale('spice', 6, tokens, bonuses).tokens, [1]);
            assert.equal(previewSale('spice', 6, tokens, bonuses).bonus, '5');
        });

        it('should ask for more cards rather than blame the hand limit while a trade is incomplete', () => {
            const game = new GameState(players);
            game.start_game('alice');
            const data = game.get_data();
            data.market = [1, 2, 3].map(id => ({ id: 500 + id, type: 'gold' as const }));
            data.players['alice'].hand = [1, 2, 3, 4, 5, 6].map(id => ({ id: 600 + id, type: 'leather' as const }));
            data.players['alice'].herd = [1, 2].map(id => ({ id: 700 + id, type: 'camels' as const }));

            const partial = planFor(data, { market: [501, 502, 503], hand: [], camels: 0 });
            assert.ok(partial.kind === 'exchange' && !partial.ready && /Give 3 more/.test(partial.reason!));
            const tooMany = planFor(data, { market: [501, 502, 503], hand: [601], camels: 2 });
            assert.ok(tooMany.kind === 'exchange' && !tooMany.ready && /more than 7/.test(tooMany.reason!));
            const fine = planFor(data, { market: [501, 502, 503], hand: [601, 602], camels: 1 });
            assert.ok(fine.kind === 'exchange' && fine.ready);
        });

        it('should agree with the engine on what is legal', () => {
            let seed = 7;
            const rnd = (n: number) => {
                seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                return (seed >> 8) % n;
            };
            const types: Card['type'][] = ['diamonds', 'gold', 'silver', 'cloth', 'spice', 'leather'];
            const seen: { [k: string]: number } = {};
            for (let i = 0; i < 1500; i++) {
                const base = new GameState(players);
                base.start_game('alice');
                const data = base.get_data();
                let id = 1000;
                const card = (pool: Card['type'][]): Card => ({ id: id++, type: pool[rnd(pool.length)] });
                const few = types.slice(rnd(4), 6);
                data.market = Array.from({ length: 5 }, () => card([...types, 'camels']));
                data.players['alice'].hand = Array.from({ length: rnd(8) }, () => card(few));
                data.players['alice'].herd = Array.from({ length: rnd(5) }, () => card(['camels']));
                if (rnd(4) === 0) data.goodsTokens['leather'] = [];

                const p = data.players['alice'];
                const saleType = p.hand.length && rnd(2) ? p.hand[0].type : null;
                const marketPick = rnd(3) === 0 ? 1 : 2;
                const selection: Selection = saleType
                    ? {
                        market: [],
                        hand: p.hand.filter(c => c.type === saleType && rnd(4) > 0).map(c => c.id),
                        camels: 0
                    }
                    : {
                        market: data.market.filter(c => c.type !== 'camels').slice(0, marketPick).map(c => c.id),
                        hand: rnd(3) ? p.hand.slice(0, rnd(3)).map(c => c.id) : [],
                        camels: rnd(2) * rnd(p.herd.length + 1)
                    };
                const plan = planFor(data, selection);
                if (plan.kind === 'idle' || plan.kind === 'camels') continue;

                const game = GameState.from_data(data, players);
                const attempt = () => {
                    if (plan.kind === 'take') {
                        game.take_single_good('alice', selection.market[0]);
                    } else if (plan.kind === 'exchange') {
                        game.exchange_goods('alice', selection.market, [
                            ...selection.hand.map(x => ({ id: x, from: 'hand' as const })),
                            ...p.herd.slice(0, selection.camels).map(c => ({ id: c.id, from: 'herd' as const }))
                        ]);
                    } else {
                        const first = p.hand.find(c => c.id === selection.hand[0]);
                        if (!first || selection.camels) throw new Error('camels cannot be sold');
                        game.sell_goods('alice', first.type, selection.hand);
                    }
                };
                const key = `${plan.kind}:${plan.ready}`;
                seen[key] = (seen[key] || 0) + 1;
                const context = JSON.stringify({ plan, selection, hand: p.hand, market: data.market });
                let error: Error | null = null;
                try { attempt(); } catch (e) { error = e as Error; }
                assert.equal(error === null, plan.ready, `${error && error.message} ${context}`);
                if (plan.kind === 'sell' && plan.ready && !plan.sale!.bonus) {
                    assert.equal(game.get_data().players['alice'].rupeesThisRound, plan.sale!.total, context);
                }
            }
            for (const k of ['take:true', 'take:false', 'exchange:true', 'exchange:false', 'sell:true', 'sell:false']) {
                assert.ok(seen[k] > 5, `expected to exercise ${k}, saw ${JSON.stringify(seen)}`);
            }
        });
    });

    describe('Type B: Jaipur Multiplayr Integration Tests', () => {
        const mockLobbyState = JSON.stringify({
            hostStore: {
                lobby_started: false,
                gameState: null
            },
            clientsStore: {
                'mp-client-p2': { lobby_name: 'Bob', lobby_accent: '#C25A3F' }
            },
            pluginsStore: {
                lobby: JSON.stringify({
                    hostStore: { started: false },
                    clientsStore: {
                        'mp-client-p2': { name: 'Bob', accent: '#C25A3F' }
                    },
                    pluginsStore: {}
                }),
                gameshell: JSON.stringify({
                    hostStore: {},
                    clientsStore: {
                        'mp-client-p2': {}
                    },
                    pluginsStore: {}
                })
            }
        });

        it('should initialize game, synchronize lobby names, and make moves', () => {
            const ruleTest = new GameRuleTest('jaipur', 1);
            ruleTest.setState(mockLobbyState);

            assert.strictEqual(ruleTest.getHostData('lobby_started'), false);

            // Host starts the game
            ruleTest.invokeHostMethod('startGame');

            assert.strictEqual(ruleTest.getHostData('lobby_started'), true);
            const gameState = ruleTest.getHostData('gameState').data;
            assert.strictEqual(gameState.status, GameStatus.Active);
            assert.strictEqual(gameState.playerIds.length, 2);

            const hostClientId = gameState.playerIds[0];
            const clientClientId = ruleTest.getPlayerClientId(0); // Client at index 0

            // Verify both names in states
            const names = ruleTest.getHostData('gameState').playerIds;
            assert.ok(names.includes(hostClientId));
            assert.ok(names.includes(clientClientId));
        });

        it('should start from scratch when the host restarts the game', () => {
            const ruleTest = new GameRuleTest('jaipur', 1);
            ruleTest.setState(mockLobbyState);
            ruleTest.invokeHostMethod('startGame');
            const live = ruleTest.getHostData('gameState');
            live.data.players[live.playerIds[0]].seals = 2;
            live.data.status = GameStatus.GameOver;
            live.data.roundNumber = 3;

            ruleTest.invokeHostMethod('restartGame');
            const data = ruleTest.getHostData('gameState').data;
            assert.strictEqual(data.status, GameStatus.Active);
            assert.strictEqual(data.roundNumber, 1);
            assert.strictEqual(data.players[live.playerIds[0]].seals, 0);
        });
    });
});
