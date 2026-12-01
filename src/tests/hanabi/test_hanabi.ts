/**
 * test_hanabi.ts - Hanabi tests.
 *   Type A: pure helpers + HanabiGameState engine logic.
 *   Type B: end-to-end via GameRuleTest (remote methods + per-client props).
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';

import {
    HanabiGameState, GameStateData, Variant, Phase, Card, Color,
    buildDeck, handSizeFor, applyClue, freshKnowledge, clueTouches, ratingFor, MAX_CLUES
} from '../../rules/hanabi/HanabiGameState';
import { GameRuleTest } from '../GameRuleTest';

const P = ['A', 'B', 'C'];

function newGame(players = P, variant = Variant.Classic, seed = 1): HanabiGameState {
    const g = new HanabiGameState(players, variant);
    g.start_game(seed, 0);
    return g;
}

/** Rehydrate with a modified copy of the raw data. */
function mutate(g: HanabiGameState, fn: (d: GameStateData) => void): HanabiGameState {
    const d: GameStateData = JSON.parse(JSON.stringify(g.get_data()));
    fn(d);
    return HanabiGameState.from_data(d, d.playerIds);
}

let fakeId = 1000;
const card = (color: Color, value: number): Card => ({ id: fakeId++, color, value });

/** Replace a player's hand with specific cards (fresh knowledge). */
function setHand(d: GameStateData, pid: string, cards: Card[]) {
    d.hands[pid] = cards.map(c => ({ card: c, know: freshKnowledge(d.variant) }));
}

describe('Hanabi', () => {
    // ======================================================================
    describe('Deck & setup', () => {
        it('builds the 50-card classic deck with the right distribution', () => {
            const deck = buildDeck(Variant.Classic);
            assert.equal(deck.length, 50);
            for (const c of ['red', 'yellow', 'green', 'blue', 'white']) {
                const counts = [1, 2, 3, 4, 5].map(v => deck.filter(x => x.color === c && x.value === v).length);
                assert.deepEqual(counts, [3, 2, 2, 2, 1], c);
            }
            assert.equal(new Set(deck.map(c => c.id)).size, 50, 'unique ids');
        });

        it('builds the multicolour variants', () => {
            assert.equal(buildDeck(Variant.Rainbow).length, 60);
            assert.equal(buildDeck(Variant.Wild).length, 60);
            const short = buildDeck(Variant.RainbowShort);
            assert.equal(short.length, 55);
            assert.equal(short.filter(c => c.color === 'rainbow').length, 5);
        });

        it('numbers cards after the shuffle, so an id says nothing about its face', () => {
            const g = newGame();
            const d = g.get_data();
            const all = [...d.deck, ...d.playerIds.reduce((h, p) => h.concat(d.hands[p].map(x => x.card)), [] as Card[])];
            assert.equal(new Set(all.map(c => c.id)).size, 50);
            const byId = [...all].sort((x, y) => x.id - y.id).map(c => `${c.color}${c.value}`);
            assert.notDeepEqual(byId, buildDeck(Variant.Classic).map(c => `${c.color}${c.value}`));
            // Ids follow the deal, whatever the cards are.
            assert.deepEqual(d.deck.map(c => c.id), d.deck.map((_c, i) => i));
        });

        it('deals 5 cards for 2-3 players and 4 for 4-5', () => {
            assert.equal(handSizeFor(2), 5);
            assert.equal(handSizeFor(3), 5);
            assert.equal(handSizeFor(4), 4);
            assert.equal(handSizeFor(5), 4);
            const g = newGame(['A', 'B', 'C', 'D']);
            const d = g.get_data();
            for (const p of d.playerIds) assert.equal(d.hands[p].length, 4);
            assert.equal(d.deck.length, 50 - 16);
            assert.equal(d.clues, 8);
            assert.equal(d.fuses, 3);
        });

        it('rejects player counts outside 2-5', () => {
            assert.throws(() => new HanabiGameState(['A']));
            assert.throws(() => new HanabiGameState(['A', 'B', 'C', 'D', 'E', 'F']));
        });
    });

    // ======================================================================
    describe('Clues', () => {
        it('points at every matching card and narrows knowledge', () => {
            let g = newGame();
            g = mutate(g, d => setHand(d, 'B', [card('red', 1), card('blue', 1), card('red', 3), card('green', 4), card('white', 5)]));
            g.give_clue('A', 'B', { kind: 'color', color: 'red' });
            const d = g.get_data();
            assert.equal(d.clues, 7);
            const know = d.hands.B.map(h => h.know);
            assert.deepEqual(know[0].colors, ['red']);
            assert.ok(know[0].clued);
            assert.deepEqual(know[2].colors, ['red']);
            assert.ok(know[1].colors.indexOf('red') === -1, 'untouched cards are known not-red');
            assert.ok(!know[1].clued);
            assert.equal(d.lastAction!.touched!.length, 2);
            assert.equal(g.current_player(), 'B');
        });

        it('value clues narrow values both ways', () => {
            let g = newGame();
            g = mutate(g, d => setHand(d, 'B', [card('red', 1), card('blue', 1), card('red', 3), card('green', 4), card('white', 5)]));
            g.give_clue('A', 'B', { kind: 'value', value: 1 });
            const know = g.get_data().hands.B.map(h => h.know);
            assert.deepEqual(know[0].values, [1]);
            assert.deepEqual(know[4].values, [2, 3, 4, 5]);
        });

        it('rejects empty clues, self clues, clues out of turn and clues with no tokens', () => {
            let g = newGame();
            g = mutate(g, d => setHand(d, 'B', [card('red', 1), card('red', 1), card('red', 2), card('red', 3), card('red', 4)]));
            assert.throws(() => g.give_clue('A', 'B', { kind: 'color', color: 'blue' }), /at least one/);
            assert.throws(() => g.give_clue('A', 'A', { kind: 'value', value: 1 }), /yourself/);
            assert.throws(() => g.give_clue('B', 'C', { kind: 'value', value: 1 }), /not your turn/);
            g = mutate(g, d => { d.clues = 0; });
            assert.throws(() => g.give_clue('A', 'B', { kind: 'value', value: 1 }), /No clue tokens/);
        });

        it('wild multicolour is touched by every colour and cannot be named', () => {
            const r = card('rainbow', 2);
            assert.ok(clueTouches(Variant.Wild, r, { kind: 'color', color: 'red' }));
            assert.ok(clueTouches(Variant.Wild, r, { kind: 'color', color: 'blue' }));
            assert.ok(!clueTouches(Variant.Rainbow, r, { kind: 'color', color: 'red' }));

            // touched by red then blue -> must be multicolour
            let k = freshKnowledge(Variant.Wild);
            k = applyClue(Variant.Wild, k, { kind: 'color', color: 'red' }, true);
            assert.deepEqual(k.colors.sort(), ['rainbow', 'red']);
            k = applyClue(Variant.Wild, k, { kind: 'color', color: 'blue' }, true);
            assert.deepEqual(k.colors, ['rainbow']);

            let g = newGame(P, Variant.Wild);
            g = mutate(g, d => setHand(d, 'B', [r, card('red', 1), card('blue', 1), card('green', 1), card('white', 1)]));
            assert.throws(() => g.give_clue('A', 'B', { kind: 'color', color: 'rainbow' }), /can't name/);
            g.give_clue('A', 'B', { kind: 'color', color: 'red' });
            assert.equal(g.get_data().lastAction!.touched!.length, 2);
        });

        it('multicolour can be named in the plain multicolour variant', () => {
            let g = newGame(P, Variant.Rainbow);
            g = mutate(g, d => setHand(d, 'B', [card('rainbow', 1), card('red', 1), card('blue', 1), card('green', 1), card('white', 1)]));
            g.give_clue('A', 'B', { kind: 'color', color: 'rainbow' });
            assert.deepEqual(g.get_data().lastAction!.touched, [g.get_data().hands.B[0].card.id]);
        });
    });

    // ======================================================================
    describe('Playing & discarding', () => {
        it('plays a card onto its firework and draws a replacement on the left', () => {
            let g = newGame();
            const r1 = card('red', 1);
            g = mutate(g, d => setHand(d, 'A', [card('blue', 2), r1, card('red', 3), card('green', 4), card('white', 5)]));
            const deckBefore = g.get_data().deck.length;
            const nextCard = g.get_data().deck[deckBefore - 1];
            g.play_card('A', r1.id);
            const d = g.get_data();
            assert.equal(d.fireworks.red, 1);
            assert.equal(d.hands.A.length, 5);
            assert.equal(d.hands.A[0].card.id, nextCard.id, 'new card goes to slot 0');
            assert.equal(d.deck.length, deckBefore - 1);
            assert.equal(g.score(), 1);
            assert.equal(d.lastAction!.success, true);
        });

        it('a misplay burns a fuse and goes to the discard pile', () => {
            let g = newGame();
            const r3 = card('red', 3);
            g = mutate(g, d => setHand(d, 'A', [r3, card('red', 1), card('red', 2), card('green', 4), card('white', 5)]));
            g.play_card('A', r3.id);
            const d = g.get_data();
            assert.equal(d.fuses, 2);
            assert.equal(d.fireworks.red, 0);
            assert.deepEqual(d.discard.map(c => c.id), [r3.id]);
            assert.equal(d.lastAction!.success, false);
        });

        it('the third fuse ends the game with a score of 0', () => {
            let g = newGame();
            const bad = card('white', 4);
            g = mutate(g, d => {
                d.fuses = 1;
                d.fireworks.red = 3;
                setHand(d, 'A', [bad, card('red', 1), card('red', 2), card('green', 4), card('white', 5)]);
            });
            g.play_card('A', bad.id);
            assert.equal(g.get_data().phase, Phase.Over);
            assert.equal(g.get_data().result, 'fuses');
            assert.equal(g.score(), 0);
        });

        it('completing a firework with a 5 returns a clue token (capped at 8)', () => {
            let g = newGame();
            const r5 = card('red', 5);
            g = mutate(g, d => {
                d.fireworks.red = 4;
                d.clues = 5;
                setHand(d, 'A', [r5, card('red', 1), card('red', 2), card('green', 4), card('white', 1)]);
            });
            g.play_card('A', r5.id);
            assert.equal(g.get_data().clues, 6);

            const b5 = card('blue', 5);
            g = mutate(g, d => {
                d.fireworks.blue = 4;
                d.clues = MAX_CLUES;
                setHand(d, 'B', [b5, card('red', 1), card('red', 2), card('green', 4), card('white', 1)]);
            });
            g.play_card('B', b5.id);
            assert.equal(g.get_data().clues, MAX_CLUES);
        });

        it('discarding regains a clue token but is not allowed at 8 tokens', () => {
            let g = newGame();
            const first = g.get_data().hands.A[0].card.id;
            assert.throws(() => g.discard_card('A', first), /can't discard/);
            g = mutate(g, d => { d.clues = 4; });
            g.discard_card('A', first);
            assert.equal(g.get_data().clues, 5);
            assert.equal(g.get_data().discard.length, 1);
        });

        it('completing every firework is a perfect game', () => {
            let g = newGame();
            const w5 = card('white', 5);
            g = mutate(g, d => {
                ['red', 'yellow', 'green', 'blue'].forEach(c => { d.fireworks[c] = 5; });
                d.fireworks.white = 4;
                setHand(d, 'A', [w5, card('red', 1), card('red', 2), card('green', 4), card('white', 1)]);
            });
            g.play_card('A', w5.id);
            assert.equal(g.get_data().result, 'perfect');
            assert.equal(g.score(), 25);
        });

        it('can only act with cards in your own hand, on your turn', () => {
            const g = newGame();
            const bCard = g.get_data().hands.B[0].card.id;
            assert.throws(() => g.play_card('A', bCard), /not in your hand/);
            assert.throws(() => g.play_card('B', bCard), /not your turn/);
        });

        it('moving a card reorders the hand without using the turn', () => {
            const g = newGame();
            const hand = g.get_data().hands.B.map(h => h.card.id);
            g.move_card('B', hand[0], 4);
            assert.deepEqual(g.get_data().hands.B.map(h => h.card.id), [...hand.slice(1), hand[0]]);
            assert.equal(g.current_player(), 'A');
        });
    });

    // ======================================================================
    describe('End of deck', () => {
        it('everyone, including the player who drew the last card, gets one more turn', () => {
            let g = newGame();
            g = mutate(g, d => {
                d.clues = 4;
                d.deck = d.deck.slice(0, 1);
            });
            const cardOf = (pid: string) => g.get_data().hands[pid][0].card.id;
            g.discard_card('A', cardOf('A'));          // A draws the last card
            assert.equal(g.get_data().deck.length, 0);
            assert.equal(g.get_data().finalTurnsLeft, 3);
            g.discard_card('B', cardOf('B'));
            g.discard_card('C', cardOf('C'));
            assert.equal(g.get_data().phase, Phase.Playing);
            assert.equal(g.current_player(), 'A');
            assert.equal(g.get_data().hands.B.length, 4, 'no draw from an empty deck');
            g.give_clue('A', 'B', { kind: 'value', value: g.get_data().hands.B[0].card.value });
            assert.equal(g.get_data().phase, Phase.Over);
            assert.equal(g.get_data().result, 'deck');
        });
    });

    // ======================================================================
    describe('Hidden information & serialization', () => {
        it('a player never sees their own card faces until the end', () => {
            const g = newGame();
            const v = g.view_for('A');
            assert.notStrictEqual(v.fireworks, g.get_data().fireworks, 'views must not share engine objects');
            assert.notStrictEqual(v.discard, g.get_data().discard);
            const mine = v.players.find(p => p.id === 'A')!;
            const theirs = v.players.find(p => p.id === 'B')!;
            assert.ok(mine.cards.every(c => c.color === null && c.value === null));
            assert.ok(theirs.cards.every(c => c.color !== null && c.value !== null));

            const over = mutate(g, d => { d.phase = Phase.Over; d.result = 'deck'; });
            assert.ok(over.view_for('A').players[0].cards.every(c => c.color !== null));
        });

        it('survives a JSON round trip', () => {
            const g = newGame();
            g.give_clue('A', 'B', { kind: 'value', value: g.get_data().hands.B[0].card.value });
            const raw = JSON.parse(JSON.stringify(g));
            const back = HanabiGameState.from_data(raw.data, raw.playerIds);
            assert.equal(back.current_player(), 'B');
            assert.equal(back.get_data().clues, 7);
        });

        it('rates scores using the rulebook bands', () => {
            assert.match(ratingFor(3, 25), /Horrible/);
            assert.match(ratingFor(18, 25), /Excellent/);
            assert.match(ratingFor(25, 25), /Legendary/);
            assert.match(ratingFor(29, 30), /Extraordinary/);
        });
    });

    // ======================================================================
    describe('Type B: integration (GameRuleTest)', () => {
        const readState = (raw: any): GameStateData => (typeof raw.get_data === 'function' ? raw.get_data() : raw.data);
        const props = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid];

        it('refuses to start with a single player', () => {
            const test = new GameRuleTest('hanabi', 0);
            assert.throws(() => test.invokeHostMethod('startGame'));
        });

        it('plays turns through remote methods and hides each player\'s own cards', () => {
            const test = new GameRuleTest('hanabi', 2); // host + 2 clients
            test.invokeHostMethod('startGame');
            assert.equal(test.getHostData('lobby_started'), true);

            let d = readState(test.getHostData('gameState'));
            assert.equal(d.playerIds.length, 3);
            const [host, c0, c1] = d.playerIds;
            assert.equal(d.hands[host].length, 5);

            // Each client's props hide only their own faces.
            const view0 = props(test, c0).game;
            assert.ok(view0.players.find((p: any) => p.id === c0).cards.every((c: any) => c.value === null));
            assert.ok(view0.players.find((p: any) => p.id === host).cards.every((c: any) => c.value !== null));
            assert.equal(typeof props(test, c0).people[host].name, 'string');

            const order = d.playerIds;
            const callAs = (pid: string, method: string, ...args: any[]) => {
                if (pid === host) test.invokeHostMethod(method, ...args);
                else test.invokeClientMethod(order.indexOf(pid) - 1, method, ...args);
            };

            // Current player gives a clue to the next player.
            const cur = order[d.turnIndex];
            const next = order[(d.turnIndex + 1) % 3];
            const value = d.hands[next][0].card.value;
            callAs(cur, 'giveClue', next, { kind: 'value', value });
            d = readState(test.getHostData('gameState'));
            assert.equal(d.clues, 7);
            assert.equal(order[d.turnIndex], next);
            const last = props(test, next).game.lastAction;
            assert.equal(last.type, 'clue');
            assert.equal(last.targetId, next);
            assert.deepEqual(last.slots, last.touched.map((id: number) => d.hands[next].findIndex((h: any) => h.card.id === id) + 1));
            assert.deepEqual(props(test, next).game.log.slice(-1)[0].action, last);
            // Everyone has a lobby identity, with distinct colours.
            const people = props(test, next).people;
            assert.deepEqual(Object.keys(people).sort(), [...order].sort());
            assert.equal(new Set(order.map((id: string) => people[id].accent)).size, order.length);

            // Out-of-turn play is rejected.
            const after = order[(d.turnIndex + 1) % 3];
            assert.throws(() => callAs(after, 'playCard', d.hands[after][0].card.id));

            // Next player discards.
            callAs(next, 'discardCard', d.hands[next][4].card.id);
            d = readState(test.getHostData('gameState'));
            assert.equal(d.clues, 8);
            assert.equal(d.discard.length, 1);
            assert.ok(c1);
        });

        it('lets the host pick a variant in the lobby, and only the host', () => {
            const test = new GameRuleTest('hanabi', 1);
            assert.throws(() => test.invokeClientMethod(0, 'setVariant', Variant.Rainbow));
            test.invokeHostMethod('setVariant', Variant.Rainbow);
            test.invokeHostMethod('startGame');
            const d = readState(test.getHostData('gameState'));
            assert.equal(d.variant, Variant.Rainbow);
            assert.equal(d.colors.length, 6);
        });

        it('only lets the host restart', () => {
            const test = new GameRuleTest('hanabi', 1);
            test.invokeHostMethod('startGame');
            assert.throws(() => test.invokeClientMethod(0, 'restartGame'));
            test.invokeHostMethod('restartGame');
            assert.equal(readState(test.getHostData('gameState')).turnCount, 0);
        });
    });
});
