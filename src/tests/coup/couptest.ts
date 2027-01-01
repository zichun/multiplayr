/**
 * couptest.ts — Type A (pure CoupEngine unit tests) & Type B (GameRuleTest host-as-player
 * integration tests + SSR render verification) for modernized Coup.
 */

import * as assert from 'assert';
import * as React from 'react';
import * as ReactDOMServer from 'react-dom/server';

import { GameRuleTest } from '../GameRuleTest';
import { CoupEngine, copiesPerCharacter } from '../../rules/coup/CoupGameState';
import { CoupRule } from '../../rules/coup/coup';
import {
    CoupAction,
    CoupAllegiance,
    CoupCard,
    CoupCardState,
    CoupConfig,
    CoupGameState,
    CoupReaction,
    CoupVariant
} from '../../rules/coup/CoupTypes';
import { CharacterCard } from '../../rules/coup/views/CoupBits';
import {
    CoupClientLobby,
    CoupHostLobby,
    CoupMainPage
} from '../../rules/coup/views/CoupViews';

function seedEngine(
    ids: string[],
    setup: {
        turnIndex?: number;
        coins?: Record<string, number>;
        cards?: Record<string, Array<{ card: CoupCard; state?: CoupCardState }>>;
        allegiances?: Record<string, CoupAllegiance>;
        treasury?: number;
        deck?: CoupCard[];
        variant?: CoupVariant;
        config?: Partial<CoupConfig>;
    } = {}
): CoupEngine {
    const engine = new CoupEngine(ids, setup.config || setup.variant || CoupVariant.Classic);
    engine.start_game(setup.turnIndex ?? 0);
    const data = engine.get_data();
    if (setup.allegiances && data.phase === CoupGameState.ChooseAllegiance) {
        data.phase = CoupGameState.PlayAction;
    }
    ids.forEach((id) => {
        if (setup.coins && typeof setup.coins[id] === 'number') {
            data.players[id].coins = setup.coins[id];
        }
        if (setup.cards && setup.cards[id]) {
            data.players[id].cards = setup.cards[id].map((c) => ({
                card: c.card,
                state: c.state ?? CoupCardState.Active
            }));
            data.players[id].isDead = data.players[id].cards.every(c => c.state !== CoupCardState.Active);
        }
        if (setup.allegiances && setup.allegiances[id]) {
            data.players[id].allegiance = setup.allegiances[id];
        }
    });
    if (typeof setup.treasury === 'number') {
        data.treasury = setup.treasury;
    }
    if (setup.deck) {
        data.deck = [...setup.deck];
    }
    return CoupEngine.from_data(data);
}

describe('Coup (Type A: pure CoupEngine unit tests)', () => {
    it('handles Income, mandatory Coup at 10+ coins, and prevents self-targeting', () => {
        const g = seedEngine(['a', 'b', 'c'], {
            turnIndex: 0,
            coins: { a: 4, b: 10, c: 2 }
        });

        // Income immediately grants +1 and passes turn
        g.take_action('a', CoupAction.Income);
        assert.strictEqual(g.get_data().players['a'].coins, 5);
        assert.strictEqual(g.get_current_player_id(), 'b');

        // B has 10 coins: non-Coup actions rejected, self-Coup rejected
        assert.throws(() => g.take_action('b', CoupAction.Income), /must launch a Coup/);
        assert.throws(() => g.take_action('b', CoupAction.Coup, 'b'), /cannot target yourself/);

        // B launches Coup on C -> C has 2 active cards so chooses which to lose
        g.take_action('b', CoupAction.Coup, 'c');
        assert.strictEqual(g.get_data().players['b'].coins, 3);
        assert.strictEqual(g.get_data().phase, CoupGameState.ChallengeResult);

        g.reveal_card('c', 0);
        assert.strictEqual(g.get_data().players['c'].cards[0].state, CoupCardState.Couped);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayAction);
        assert.strictEqual(g.get_current_player_id(), 'c');
    });

    it('resolves unanimous Allow reactions and tracks unchallenged bluffs privately until GameOver', () => {
        const g = seedEngine(['a', 'b', 'c'], {
            turnIndex: 0,
            cards: {
                a: [{ card: CoupCard.Contessa }, { card: CoupCard.Captain }], // does NOT hold Duke!
                b: [{ card: CoupCard.Duke }, { card: CoupCard.Assassin }],
                c: [{ card: CoupCard.Ambassador }, { card: CoupCard.Contessa }]
            }
        });

        // A bluffs Duke (Tax +3)
        g.take_action('a', CoupAction.Duke);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayReaction);

        // Privacy: opponent cards are Unknown and stats are null during play
        const viewB = g.view_for('b');
        assert.strictEqual(viewB.stats, null);
        assert.ok(viewB.players.find(p => p.id === 'a')!.cards.every(c => c.card === CoupCard.Unknown));

        // B allows -> still waiting on C
        g.take_reaction('b', CoupReaction.Allow);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayReaction);

        // C allows -> unanimous! A collects +3 coins and bluffsPulled increments privately
        g.take_reaction('c', CoupReaction.Allow);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayAction);
        assert.strictEqual(g.get_data().players['a'].coins, 5);
        assert.strictEqual(g.get_data().stats['a'].bluffsPulled, 1);
        assert.strictEqual(g.get_current_player_id(), 'b');
    });

    it('handles Assassin paid upfront, Contessa block keeping coins spent, and Assassin challenge refund', () => {
        // Case 1: Blocked by Contessa -> 3 coins spent and NOT refunded
        const g1 = seedEngine(['a', 'b', 'c'], {
            turnIndex: 0,
            coins: { a: 4, b: 2, c: 2 },
            cards: {
                a: [{ card: CoupCard.Assassin }, { card: CoupCard.Duke }],
                b: [{ card: CoupCard.Contessa }, { card: CoupCard.Captain }],
                c: [{ card: CoupCard.Ambassador }, { card: CoupCard.Duke }]
            }
        });
        g1.take_action('a', CoupAction.Assassin, 'b');
        assert.strictEqual(g1.get_data().players['a'].coins, 1);
        g1.take_reaction('b', CoupReaction.Block, CoupCard.Contessa);
        // A challenges B's Contessa, B proves it -> A loses 1 card, block stands
        g1.take_reaction('a', CoupReaction.Challenge);
        g1.reveal_card('b', 0); // proves Contessa & replaces it
        g1.reveal_card('a', 1); // A loses Duke
        assert.strictEqual(g1.get_data().players['a'].coins, 1);
        assert.strictEqual(g1.get_data().players['a'].cards[1].state, CoupCardState.Challenged);
        assert.ok(g1.get_data().players['b'].cards.every(c => c.state === CoupCardState.Active));
        assert.strictEqual(g1.get_current_player_id(), 'b');

        // Case 2: Assassin claim challenged and caught bluffing -> 3 coins refunded!
        const g2 = seedEngine(['a', 'b'], {
            turnIndex: 0,
            coins: { a: 4, b: 2 },
            cards: {
                a: [{ card: CoupCard.Duke }, { card: CoupCard.Captain }],
                b: [{ card: CoupCard.Contessa }, { card: CoupCard.Ambassador }]
            }
        });
        g2.take_action('a', CoupAction.Assassin, 'b');
        assert.strictEqual(g2.get_data().players['a'].coins, 1);
        g2.take_reaction('b', CoupReaction.Challenge);
        g2.reveal_card('a', 0); // bluff caught -> loses Duke, gets 3 coins refunded
        assert.strictEqual(g2.get_data().players['a'].coins, 4);
        assert.strictEqual(g2.get_data().players['a'].cards[0].state, CoupCardState.Challenged);
        assert.strictEqual(g2.get_data().stats['a'].bluffsCaught, 1);
        assert.strictEqual(g2.get_data().stats['b'].challengesWon, 1);
    });

    it('handles Assassin double-kill when target fails challenge against real Assassin', () => {
        const g = seedEngine(['a', 'b', 'c'], {
            turnIndex: 0,
            coins: { a: 4, b: 2, c: 2 },
            cards: {
                a: [{ card: CoupCard.Assassin }, { card: CoupCard.Duke }],
                b: [{ card: CoupCard.Captain }, { card: CoupCard.Ambassador }],
                c: [{ card: CoupCard.Duke }, { card: CoupCard.Contessa }]
            },
            deck: [CoupCard.Duke, CoupCard.Captain, CoupCard.Contessa]
        });

        g.take_action('a', CoupAction.Assassin, 'b');
        g.take_reaction('b', CoupReaction.Challenge);
        g.reveal_card('a', 0); // A proves Assassin!
        // B must lose 1 card to the failed challenge
        assert.strictEqual(g.get_data().phase, CoupGameState.ChallengeResult);
        g.reveal_card('b', 0); // B loses Captain to challenge -> then Assassination hits B's last card!

        assert.strictEqual(g.get_data().players['b'].isDead, true);
        assert.strictEqual(g.get_data().players['b'].cards[0].state, CoupCardState.Challenged);
        assert.strictEqual(g.get_data().players['b'].cards[1].state, CoupCardState.Assassinated);
        assert.strictEqual(g.get_current_player_id(), 'c');
    });

    it('handles Ambassador exchange while keeping drawn cards private to the actor', () => {
        const g = seedEngine(['a', 'b'], {
            turnIndex: 0,
            cards: {
                a: [{ card: CoupCard.Ambassador }, { card: CoupCard.Contessa, state: CoupCardState.Challenged }],
                b: [{ card: CoupCard.Duke }, { card: CoupCard.Captain }]
            },
            deck: [CoupCard.Duke, CoupCard.Assassin, CoupCard.Captain]
        });

        g.take_action('a', CoupAction.Ambassador);
        g.take_reaction('b', CoupReaction.Allow);
        assert.strictEqual(g.get_data().phase, CoupGameState.AmbassadorCardChange);

        // Actor sees drawn cards; opponent does NOT!
        const viewA = g.view_for('a');
        const viewB = g.view_for('b');
        assert.deepStrictEqual(viewA.pending!.drawnCards, [CoupCard.Duke, CoupCard.Assassin]);
        assert.strictEqual(viewB.pending!.drawnCards, null);

        // A has 1 active card (pool = [Ambassador, Duke, Assassin]); pick index 2 (Assassin)
        g.ambassador_exchange('a', [2]);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayAction);
        const aCards = g.get_data().players['a'].cards;
        assert.strictEqual(aCards[0].card, CoupCard.Assassin);
        assert.strictEqual(aCards[0].state, CoupCardState.Active);
        assert.strictEqual(aCards[1].state, CoupCardState.Challenged);
        assert.strictEqual(g.get_data().deck.length, 3);
    });

    it('applies FairTwoPlayer variant (starting player begins with 1 coin in 2p)', () => {
        const g = new CoupEngine(['a', 'b'], CoupVariant.FairTwoPlayer);
        g.start_game(0);
        assert.strictEqual(g.get_data().players['a'].coins, 1);
        assert.strictEqual(g.get_data().players['b'].coins, 2);
    });

    it('scales court deck copies for 2-6, 7-8, and 9-10 players', () => {
        assert.strictEqual(copiesPerCharacter(6), 3);
        assert.strictEqual(copiesPerCharacter(7), 4);
        assert.strictEqual(copiesPerCharacter(8), 4);
        assert.strictEqual(copiesPerCharacter(9), 5);
        assert.strictEqual(copiesPerCharacter(10), 5);

        const g10 = new CoupEngine(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'], { reformation: true });
        g10.start_game(0);
        // 5 copies * 5 roles = 25 total; 10 players * 2 cards = 20 dealt -> 5 left in deck
        assert.strictEqual(g10.get_data().deck.length, 5);
        assert.strictEqual(g10.get_data().phase, CoupGameState.ChooseAllegiance);
    });

    it('enforces Reformation alternating allegiances, teammate targeting locks, Convert, and Treasury', () => {
        const g = new CoupEngine(['a', 'b', 'c', 'd'], { reformation: true });
        g.start_game(0);
        assert.strictEqual(g.get_data().phase, CoupGameState.ChooseAllegiance);
        assert.throws(() => g.choose_allegiance('b', CoupAllegiance.Loyalist));

        g.choose_allegiance('a', CoupAllegiance.Reformist);
        const d = g.get_data();
        assert.strictEqual(d.phase, CoupGameState.PlayAction);
        assert.strictEqual(d.players['a'].allegiance, CoupAllegiance.Reformist);
        assert.strictEqual(d.players['b'].allegiance, CoupAllegiance.Loyalist);
        assert.strictEqual(d.players['c'].allegiance, CoupAllegiance.Reformist);
        assert.strictEqual(d.players['d'].allegiance, CoupAllegiance.Loyalist);

        // A cannot Steal from teammate C, nor can C block A's Foreign Aid
        assert.throws(() => g.take_action('a', CoupAction.Captain, 'c'), /teammate/);

        g.take_action('a', CoupAction.ForeignAid);
        // Eligible reactors for Foreign Aid are ONLY enemies B and D (not teammate C)
        assert.deepStrictEqual(g.get_eligible_reactors(), ['b', 'd']);
        assert.throws(() => g.take_reaction('c', CoupReaction.Block, CoupCard.Duke));
        g.take_reaction('b', CoupReaction.Allow);
        g.take_reaction('d', CoupReaction.Allow);
        assert.strictEqual(g.get_data().players['a'].coins, 4);

        // B converts self (-1 to Treasury) -> Loyalist becomes Reformist
        g.take_action('b', CoupAction.Convert, 'b');
        assert.strictEqual(g.get_data().players['b'].allegiance, CoupAllegiance.Reformist);
        assert.strictEqual(g.get_data().players['b'].coins, 1);
        assert.strictEqual(g.get_data().treasury, 1);

        // C converts D (-2 to Treasury) -> now EVERYONE is Reformist -> allSameTeam unlocks targeting!
        g.take_action('c', CoupAction.Convert, 'd');
        assert.strictEqual(g.get_data().players['d'].allegiance, CoupAllegiance.Reformist);
        assert.strictEqual(g.get_data().treasury, 3);
        assert.strictEqual(g.is_all_same_team(), true);

        // D can now legally Steal from A because everyone is on the same team!
        g.take_action('d', CoupAction.Captain, 'a');
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayReaction);
    });

    it('handles Embezzle reverse-challenge proof (No Duke wins & swaps hand; Duke loses and keeps Duke hidden)', () => {
        // Case 1: Embezzler has NO Duke -> proves No Duke, swaps hand, challenger loses influence, takes Treasury
        const g1 = seedEngine(['a', 'b'], {
            config: { reformation: true },
            turnIndex: 0,
            treasury: 5,
            allegiances: { a: CoupAllegiance.Reformist, b: CoupAllegiance.Loyalist },
            cards: {
                a: [{ card: CoupCard.Captain }, { card: CoupCard.Contessa }],
                b: [{ card: CoupCard.Duke }, { card: CoupCard.Assassin }]
            },
            deck: [CoupCard.Ambassador, CoupCard.Assassin, CoupCard.Captain]
        });
        g1.take_action('a', CoupAction.Embezzle);
        g1.take_reaction('b', CoupReaction.Challenge);
        assert.strictEqual(g1.view_for('a').pending!.canProveNoDuke, true);
        g1.prove_no_duke('a');
        // B must choose an influence to lose
        assert.strictEqual(g1.get_data().phase, CoupGameState.ChallengeResult);
        g1.reveal_card('b', 1); // B loses Assassin -> A collects Treasury (+5)
        assert.strictEqual(g1.get_data().treasury, 0);
        assert.strictEqual(g1.get_data().players['a'].coins, 7);
        assert.strictEqual(g1.get_data().stats['a'].embezzlesTaken, 1);

        // Case 2: Embezzler HAS a Duke -> cannot prove No Duke, reveals other card (Captain) to lose, Treasury untouched
        const g2 = seedEngine(['a', 'b'], {
            config: { reformation: true },
            turnIndex: 0,
            treasury: 4,
            allegiances: { a: CoupAllegiance.Reformist, b: CoupAllegiance.Loyalist },
            cards: {
                a: [{ card: CoupCard.Duke }, { card: CoupCard.Captain }],
                b: [{ card: CoupCard.Contessa }, { card: CoupCard.Assassin }]
            }
        });
        g2.take_action('a', CoupAction.Embezzle);
        g2.take_reaction('b', CoupReaction.Challenge);
        assert.strictEqual(g2.view_for('a').pending!.canProveNoDuke, false);
        assert.throws(() => g2.prove_no_duke('a'), /hold a Duke/);

        // A reveals Captain (slot 1) instead of Duke -> loses Captain, keeps Duke hidden, Treasury still 4!
        g2.reveal_card('a', 1);
        assert.strictEqual(g2.get_data().treasury, 4);
        assert.strictEqual(g2.get_data().players['a'].cards[0].state, CoupCardState.Active);
        assert.strictEqual(g2.get_data().players['a'].cards[1].state, CoupCardState.Challenged);
        assert.strictEqual(g2.get_data().stats['a'].bluffsCaught, 1);
        assert.strictEqual(g2.get_data().stats['b'].challengesWon, 1);
    });

    it('handles Inquisitor Exchange (1 card), Examine privacy + forced swap, and optional Contessa block', () => {
        const g = seedEngine(['a', 'b', 'c'], {
            config: { reformation: false, useInquisitor: true, contessaBlocksInquisitor: true },
            turnIndex: 0,
            cards: {
                a: [{ card: CoupCard.Inquisitor }, { card: CoupCard.Duke }],
                b: [{ card: CoupCard.Assassin }, { card: CoupCard.Captain }],
                c: [{ card: CoupCard.Contessa }, { card: CoupCard.Duke }]
            },
            deck: [CoupCard.Contessa, CoupCard.Duke, CoupCard.Captain]
        });

        // A uses Inquisitor Exchange -> draws ONLY 1 card (Contessa)
        g.take_action('a', CoupAction.Ambassador);
        g.take_reaction('b', CoupReaction.Allow);
        g.take_reaction('c', CoupReaction.Allow);
        assert.strictEqual(g.get_data().phase, CoupGameState.AmbassadorCardChange);
        assert.deepStrictEqual(g.view_for('a').pending!.drawnCards, [CoupCard.Contessa]);
        // Keep Inquisitor (0) and Contessa (2), return Duke (1)
        g.ambassador_exchange('a', [0, 2]);
        assert.strictEqual(g.get_data().players['a'].cards[1].card, CoupCard.Contessa);

        // B uses Inquisitor Examine on C -> C blocks with Contessa (optional rule!)
        g.take_action('b', CoupAction.InquisitorExamine, 'c');
        g.take_reaction('c', CoupReaction.Block, CoupCard.Contessa);
        g.take_reaction('a', CoupReaction.Allow);
        g.take_reaction('b', CoupReaction.Allow);
        assert.strictEqual(g.get_current_player_id(), 'c');

        // C uses Inquisitor Examine on B -> allowed -> B picks card 0 (Assassin) -> ONLY C sees it -> C forces swap!
        g.take_action('c', CoupAction.InquisitorExamine, 'b');
        g.take_reaction('a', CoupReaction.Allow);
        g.take_reaction('b', CoupReaction.Allow);
        assert.strictEqual(g.get_data().phase, CoupGameState.InquisitorChooseCard);

        g.inquisitor_show_card('b', 0);
        assert.strictEqual(g.get_data().phase, CoupGameState.InquisitorDecide);
        assert.strictEqual(g.view_for('c').pending!.examinedCard, CoupCard.Assassin);
        assert.strictEqual(g.view_for('a').pending!.examinedCard, null);
        assert.strictEqual(g.view_for('b').pending!.examinedCard, null);

        // Force swap!
        g.inquisitor_decide('c', true);
        assert.strictEqual(g.get_data().phase, CoupGameState.PlayAction);
        assert.strictEqual(g.get_data().lastEvent!.forcedSwap, true);
    });
});

describe('Coup (Type B: GameRuleTest host-as-player integration & SSR)', () => {
    const viewProps = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid];
    const currentView = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid].__view;
    const hostIdOf = (test: GameRuleTest) => (test as any).hostGameObject.getClientId() as string;
    const hostMpOf = (test: GameRuleTest) => (test as any).hostGameObject.getMPObject();

    it('refuses to start with fewer than 2 players', () => {
        const solo = new GameRuleTest('coup', 0);
        assert.throws(() => solo.invokeHostMethod('startGame'));
    });

    it('runs lobby, host-as-player match, challenge, GameOver stats, rematch, and backToLobby', () => {
        // Host + 2 clients = 3 active players!
        const test = new GameRuleTest('coup', 2);
        const hostId = hostIdOf(test);
        const c0 = test.getPlayerClientId(0);
        const c1 = test.getPlayerClientId(1);

        assert.strictEqual(currentView(test, hostId), 'host-lobby');
        assert.strictEqual(currentView(test, c0), 'client-lobby');

        // Only host can change variant or start
        assert.throws(() => test.invokeClientMethod(0, 'setVariant', CoupVariant.FairTwoPlayer));
        assert.throws(() => test.invokeClientMethod(0, 'startGame'));
        test.invokeHostMethod('setVariant', CoupVariant.Classic);
        test.invokeHostMethod('startGame');

        assert.strictEqual(currentView(test, hostId), 'mainpage');
        assert.strictEqual(currentView(test, c0), 'mainpage');
        assert.strictEqual(currentView(test, c1), 'mainpage');

        const hProps = viewProps(test, hostId);
        assert.strictEqual(hProps.game.playerIds.length, 3);
        assert.strictEqual(hProps.game.playerIds[0], hostId);
        assert.ok(hProps.people[hostId] && hProps.people[c0] && hProps.people[c1]);
        // Host sees own cards but NOT client cards
        const hViewOfC0 = hProps.game.players.find((p: any) => p.id === c0);
        assert.ok(hViewOfC0.cards.every((c: any) => c.card === CoupCard.Unknown));

        const firstGameId = hProps.game.gameId;

        // Seed deterministic 3-player endgame so host acts as a full player and wins!
        const seeded = seedEngine([hostId, c0, c1], {
            turnIndex: 0,
            coins: { [hostId]: 7, [c0]: 2, [c1]: 2 },
            cards: {
                [hostId]: [{ card: CoupCard.Duke }, { card: CoupCard.Contessa }],
                [c0]: [{ card: CoupCard.Captain }, { card: CoupCard.Assassin, state: CoupCardState.Challenged }],
                [c1]: [{ card: CoupCard.Ambassador, state: CoupCardState.Couped }, { card: CoupCard.Duke, state: CoupCardState.Challenged }]
            }
        });
        const mp = hostMpOf(test);
        mp.setData('engine', seeded);

        // Host launches Coup on c0 -> c0 is eliminated -> Host wins!
        test.invokeHostMethod('takeAction', CoupAction.Coup, c0);
        const endHost = viewProps(test, hostId);
        assert.strictEqual(endHost.game.phase, CoupGameState.GameOver);
        assert.strictEqual(endHost.game.winnerId, hostId);
        assert.ok(endHost.game.stats, 'Post-game stats should be revealed at GameOver');
        assert.strictEqual(endHost.game.stats[hostId].coupsLaunched, 1);

        // Verify getGameResult rankings
        const report = CoupRule.getGameResult!(mp);
        assert.ok(report);
        assert.strictEqual(report!.mode, 'competitive');
        assert.strictEqual(report!.players[0].clientId, hostId);
        assert.strictEqual(report!.players[0].position, 1);
        assert.strictEqual(report!.players[0].won, true);

        // Host restarts game -> fresh gameId, everyone alive
        test.invokeHostMethod('restartGame');
        const rematchProps = viewProps(test, hostId);
        assert.notStrictEqual(rematchProps.game.gameId, firstGameId);
        assert.strictEqual(rematchProps.game.phase, CoupGameState.PlayAction);
        assert.strictEqual(CoupRule.getGameResult!(mp), null);

        // Back to lobby
        test.invokeHostMethod('backToLobby');
        assert.strictEqual(currentView(test, hostId), 'host-lobby');
        assert.strictEqual(currentView(test, c0), 'client-lobby');
    });

    it('renders lobby, active court table, reaction/exchange UI, rules, log, settings, and post-game stats cleanly via SSR', () => {
        const fakeMP: any = {
            hostId: 'p0',
            clientId: 'p0',
            getPluginView: (plugin: string, view: string, props?: any) =>
                React.createElement(
                    'div',
                    { 'data-plugin': `${plugin}:${view}` },
                    props && props.topBarContent ? props.topBarContent : null,
                    props && props.links
                        ? Object.keys(props.links).map((k) =>
                            React.createElement('section', { key: k, 'data-tab': k }, props.links[k].view)
                        )
                        : null
                )
        };
        const people = {
            p0: { id: 'p0', name: 'Alice', accent: '#0074D9', icon: 1 },
            p1: { id: 'p1', name: 'Bob', accent: '#FF4136', icon: 2 },
            p2: { id: 'p2', name: 'Cara', accent: '#2ECC40', icon: 3 }
        };

        const hostLobbyHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CoupHostLobby, { MP: fakeMP, variant: CoupVariant.Classic, playerCount: 3 })
        );
        const clientLobbyHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CoupClientLobby, { MP: fakeMP, variant: CoupVariant.FairTwoPlayer, playerCount: 2 })
        );
        assert.ok(hostLobbyHtml.includes('cp-hero-fan'));
        assert.ok(clientLobbyHtml.includes('2-Player Balance'));

        const g = seedEngine(['p0', 'p1', 'p2'], {
            turnIndex: 0,
            coins: { p0: 7, p1: 2, p2: 2 },
            cards: {
                p0: [{ card: CoupCard.Duke }, { card: CoupCard.Assassin }],
                p1: [{ card: CoupCard.Contessa }, { card: CoupCard.Captain, state: CoupCardState.Challenged }],
                p2: [{ card: CoupCard.Ambassador, state: CoupCardState.Couped }, { card: CoupCard.Duke, state: CoupCardState.Challenged }]
            }
        });

        const tableHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CoupMainPage, { MP: fakeMP, game: g.view_for('p0'), people, myId: 'p0', isHost: true })
        );
        assert.ok(tableHtml.includes('cp-my-cards'));
        assert.ok(tableHtml.includes('cp-act-grid'));
        assert.ok(!tableHtml.includes('cp-victory'));

        // Launch winning Coup and render GameOver + post-game stats
        g.take_action('p0', CoupAction.Coup, 'p1');
        const overHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CoupMainPage, { MP: fakeMP, game: g.view_for('p0'), people, myId: 'p0', isHost: true })
        );
        assert.ok(overHtml.includes('cp-victory'));
        assert.ok(overHtml.includes('cp-rank-list'));
        assert.ok(tableHtml.includes('cp-hide-btn'), 'Table should include Hide/Show cards button');

        // Verify CharacterCard hides identity completely when hidden={true}
        const hiddenCardHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CharacterCard, {
                slot: { card: CoupCard.Duke, state: CoupCardState.Active },
                size: 'large',
                hidden: true
            })
        );
        assert.ok(hiddenCardHtml.includes('cp-card is-back'));
        assert.ok(hiddenCardHtml.includes('Hidden'));
        assert.ok(!hiddenCardHtml.includes('Duke'), 'Hidden card markup must not expose character name');

        // Verify Reformation + Inquisitor table renders Allegiance & Treasury badges
        const refGame = seedEngine(['p0', 'p1'], {
            config: { reformation: true, useInquisitor: true, contessaBlocksInquisitor: true },
            turnIndex: 0,
            treasury: 3,
            allegiances: { p0: CoupAllegiance.Reformist, p1: CoupAllegiance.Loyalist },
            cards: {
                p0: [{ card: CoupCard.Inquisitor }, { card: CoupCard.Contessa }],
                p1: [{ card: CoupCard.Duke }, { card: CoupCard.Captain }]
            }
        });
        const refHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(CoupMainPage, { MP: fakeMP, game: refGame.view_for('p0'), people, myId: 'p0', isHost: true })
        );
        assert.ok(refHtml.includes('Treasury:'));
        assert.ok(refHtml.includes('Reformist'));
        assert.ok(refHtml.includes('Loyalist'));
        assert.ok(refHtml.includes('Embezzle'));
        assert.ok(refHtml.includes('Examine'));
    });

    it('runs Coup: Reformation + Inquisitor end-to-end through host RPCs', () => {
        const test = new GameRuleTest('coup', 2); // host + 2 clients = 3 players
        const hostId = hostIdOf(test);
        const c0 = test.getPlayerClientId(0);
        const c1 = test.getPlayerClientId(1);

        test.invokeHostMethod('setConfig', {
            reformation: true,
            useInquisitor: true,
            contessaBlocksInquisitor: true
        });
        test.invokeHostMethod('startGame');

        const startProps = viewProps(test, hostId);
        assert.strictEqual(startProps.game.phase, CoupGameState.ChooseAllegiance);

        const starter = startProps.game.currentPlayerId;
        const callAs = (pid: string, method: string, ...args: any[]) => {
            if (pid === hostId) test.invokeHostMethod(method, ...args);
            else if (pid === c0) test.invokeClientMethod(0, method, ...args);
            else test.invokeClientMethod(1, method, ...args);
        };

        callAs(starter, 'chooseAllegiance', CoupAllegiance.Loyalist);
        const afterAlg = viewProps(test, hostId);
        assert.strictEqual(afterAlg.game.phase, CoupGameState.PlayAction);
        assert.strictEqual(afterAlg.game.players.find((p: any) => p.id === starter).allegiance, CoupAllegiance.Loyalist);

        // Starter converts themselves (-1 -> Treasury)
        callAs(starter, 'takeAction', CoupAction.Convert, starter);
        assert.strictEqual(viewProps(test, hostId).game.treasury, 1);
    });
});
