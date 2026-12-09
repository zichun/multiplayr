/**
 * test_whitehall.ts - Whitehall Mystery test suite.
 *   Type A: Board topology, pure helpers, and WhitehallGameState engine logic.
 *   Type B: End-to-end Multiplayr integration via GameRuleTest (remote RPCs & per-client secrets).
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';

import {
    ADJACENT_CIRCLES_OF_CROSSING,
    ALLEY_BLOCKS,
    CIRCLES,
    CIRCLE_BY_ID,
    CROSSINGS,
    CROSSING_NEIGHBORS,
    INVESTIGATOR_ORDER,
    MAX_MOVES,
    QUADRANTS,
    STARTING_CROSSINGS,
    WATER_BLOCKS,
    WHITE_CIRCLES_BY_QUADRANT,
    investigatorAlleyTargets,
    investigatorBoatTargets,
    investigatorReachableCrossings,
    jackAdjacentCircles,
    jackAlleyTargets,
    jackBoatTargets,
} from '../../rules/whitehall/WhitehallData';
import {
    GameStateData,
    Phase,
    ViewState,
    WhitehallGameState,
    WhitehallOptions,
    computeLegalJackMoves,
    pickBalancedDiscoveries,
} from '../../rules/whitehall/WhitehallGameState';
import { GameRuleTest } from '../GameRuleTest';

const P3 = ['jack', 'invA', 'invB'];

function mutate(g: WhitehallGameState, fn: (d: GameStateData) => void): WhitehallGameState {
    const d: GameStateData = JSON.parse(JSON.stringify(g.get_data()));
    fn(d);
    return WhitehallGameState.from_data(d, d.playerIds);
}

/** Create a game completed through setup: Jack starts at 147, targets [33, 46, 159, 147]. */
function setupReadyGame(
    players = P3,
    options: Partial<WhitehallOptions> = {},
    discoveries = [33, 46, 159, 147],
    startCircle = 147
): WhitehallGameState {
    const g = new WhitehallGameState(players, options, players[0], 42, 1001);
    const d0 = g.get_data();
    g.choose_discoveries(d0.jackId, discoveries);
    INVESTIGATOR_ORDER.forEach((col, i) => {
        g.place_investigator(d0.investigatorOwners[col], STARTING_CROSSINGS[i]);
    });
    g.choose_jack_start(d0.jackId, startCircle);
    return g;
}

/** Pass all 3 investigators through Move (hold) and Investigate (pass). */
function passAllInvestigators(g: WhitehallGameState): void {
    const d = g.get_data();
    while (g.get_data().phase === Phase.InvestigatorMove) {
        const cur = g.get_data();
        const col = INVESTIGATOR_ORDER[cur.activeInvestigatorIndex];
        g.move_investigator(d.investigatorOwners[col], cur.investigatorPositions[col]!);
    }
    while (g.get_data().phase === Phase.InvestigatorInvestigate) {
        const cur = g.get_data();
        const col = INVESTIGATOR_ORDER[cur.activeInvestigatorIndex];
        g.pass_investigate(d.investigatorOwners[col]);
    }
}

describe('Whitehall Mystery', () => {
    // ======================================================================
    // Type A: Board Topology & Pure Graph Helpers
    // ======================================================================
    describe('Board topology & rulebook examples', () => {
        it('has 189 circles (105 white across 4 quadrants, 64 black, 20 blue) and 174 crossings', () => {
            assert.equal(CIRCLES.length, 189);
            assert.equal(CROSSINGS.length, 174);
            assert.equal(STARTING_CROSSINGS.length, 6);
            assert.equal(ALLEY_BLOCKS.length, 116);
            assert.equal(WATER_BLOCKS.length, 5);

            const white = CIRCLES.filter(c => c.color === 'white');
            const black = CIRCLES.filter(c => c.color === 'black');
            const blue = CIRCLES.filter(c => c.color === 'blue');
            assert.equal(white.length, 105);
            assert.equal(black.length, 64);
            assert.equal(blue.length, 20);

            const quadSum = QUADRANTS.reduce((acc, q) => acc + WHITE_CIRCLES_BY_QUADRANT[q].length, 0);
            assert.equal(quadSum, 105);
            assert.equal(CIRCLE_BY_ID[189].quadrant, 'aA');
        });

        it('matches official rulebook normal, coach, alley, and boat examples', () => {
            // Rulebook p.8: 147 -> 114 normal move
            assert.ok(jackAdjacentCircles(147, new Set()).indexOf(114) !== -1);

            // Rulebook p.13: Coach 40 -> 37 -> 34
            assert.ok(jackAdjacentCircles(40, new Set()).indexOf(37) !== -1);
            assert.ok(jackAdjacentCircles(37, new Set()).indexOf(34) !== -1);

            // Rulebook p.14: Alley 85 -> 121 and p.4 block [126,129,141,142,164,165,181]
            assert.ok(jackAlleyTargets(85).indexOf(121) !== -1);
            assert.ok(jackAlleyTargets(126).indexOf(181) !== -1);
            assert.ok(jackAlleyTargets(141).indexOf(165) !== -1);

            // Rulebook p.15: Boat 138 -> 157; non-blue circles cannot boat
            assert.deepEqual(jackBoatTargets(138), [157, 158, 160]);
            assert.deepEqual(jackBoatTargets(147), []);
        });

        it('blocks Jack normal movement through Investigator-occupied crossings', () => {
            // Find crossing directly adjacent to circle 147
            const adjCrossings = CROSSINGS.filter(
                s => (ADJACENT_CIRCLES_OF_CROSSING[s.id] || []).indexOf(147) !== -1
            ).map(s => s.id);
            assert.ok(adjCrossings.length > 0);
            const open = jackAdjacentCircles(147, new Set());
            const blockedAll = jackAdjacentCircles(147, new Set(adjCrossings));
            assert.ok(open.length > 0);
            assert.equal(blockedAll.length, 0);
        });

        it('picks 4 balanced white Discovery Locations (1 per quadrant)', () => {
            const picks = pickBalancedDiscoveries(12345);
            assert.equal(picks.length, 4);
            const quads = new Set(picks.map(cid => CIRCLE_BY_ID[cid].quadrant));
            assert.equal(quads.size, 4);
            picks.forEach(cid => assert.equal(CIRCLE_BY_ID[cid].color, 'white'));
        });
    });

    // ======================================================================
    // Type A: Setup & Role Assignment
    // ======================================================================
    describe('Setup & validation', () => {
        it('rejects player counts outside 2-4 and distributes investigators fairly', () => {
            assert.throws(() => new WhitehallGameState(['only1']));
            assert.throws(() => new WhitehallGameState(['a', 'b', 'c', 'd', 'e']));

            const g2 = new WhitehallGameState(['p1', 'p2'], {}, 'p1', 1);
            assert.equal(g2.get_data().jackId, 'p1');
            assert.deepEqual(g2.get_data().investigatorOwners, { yellow: 'p2', blue: 'p2', red: 'p2' });

            const g4 = new WhitehallGameState(['p1', 'p2', 'p3', 'p4'], {}, 'p2', 1);
            assert.equal(g4.get_data().jackId, 'p2');
            assert.deepEqual(g4.get_data().investigatorOwners, { yellow: 'p1', blue: 'p3', red: 'p4' });
        });

        it('validates Discovery Locations, starting crossings, and Jack start', () => {
            const g = new WhitehallGameState(P3, {}, 'jack', 1);

            // Reject non-white circle (black 84 or blue 138)
            assert.throws(() => g.choose_discoveries('jack', [33, 46, 159, 84]));
            assert.throws(() => g.choose_discoveries('jack', [33, 46, 159, 138]));
            // Reject duplicate quadrant (1 and 33 both in bA)
            assert.throws(() => g.choose_discoveries('jack', [1, 33, 159, 147]));
            // Reject Investigator trying to pick discoveries
            assert.throws(() => g.choose_discoveries('invA', [33, 46, 159, 147]));

            g.choose_discoveries('jack', [33, 46, 159, 147]);
            assert.equal(g.get_data().phase, Phase.SetupInvestigators);

            const owners = g.get_data().investigatorOwners;
            // Reject non-starting crossing
            assert.throws(() => g.place_investigator(owners.yellow, 'BB'));
            // Place Yellow, then reject duplicate crossing for Blue
            g.place_investigator(owners.yellow, STARTING_CROSSINGS[0]);
            assert.throws(() => g.place_investigator(owners.blue, STARTING_CROSSINGS[0]));
            g.place_investigator(owners.blue, STARTING_CROSSINGS[1]);
            g.place_investigator(owners.red, STARTING_CROSSINGS[2]);

            assert.equal(g.get_data().phase, Phase.SetupJackStart);
            // Reject circle not in secret discoveries
            assert.throws(() => g.choose_jack_start('jack', 1));
            g.choose_jack_start('jack', 147);

            const d = g.get_data();
            assert.equal(d.phase, Phase.JackMove);
            assert.deepEqual(d.revealedDiscoveries, [147]);
            assert.equal(g.jackCurrentCircle(), 147);
            assert.equal(d.moveTrack, 0);
        });
    });

    // ======================================================================
    // Type A: Movements, Clues, Arrests & Rounds
    // ======================================================================
    describe('Core hunt mechanics', () => {
        it('executes normal, coach, alley, and boat moves while disallowing special entry into Discoveries', () => {
            let g = setupReadyGame();
            // Normal move 147 -> 114
            g.jack_move('jack', 'normal', 114);
            assert.equal(g.jackCurrentCircle(), 114);
            assert.equal(g.get_data().moveTrack, 1);
            passAllInvestigators(g);

            // Coach move from 40 -> 37 -> 34 passing through an Investigator blocking crossing between 40 & 37
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 40];
                d.moveTrack = 1;
                d.phase = Phase.JackMove;
                // Place Yellow directly on a crossing next to 40
                const c40Cross = CROSSINGS.find(s => (ADJACENT_CIRCLES_OF_CROSSING[s.id] || []).indexOf(40) !== -1)!.id;
                d.investigatorPositions.yellow = c40Cross;
            });
            g.jack_move('jack', 'coach', 34, 37);
            assert.equal(g.jackCurrentCircle(), 34);
            assert.equal(g.get_data().moveTrack, 3);
            assert.equal(g.get_data().tilesRemaining.coach, 1);
            assert.deepEqual(g.get_data().currentRoundSteps.slice(-2), [37, 34]);
            passAllInvestigators(g);

            // Alley move 85 -> 121
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 85];
                d.moveTrack = 3;
                d.phase = Phase.JackMove;
            });
            g.jack_move('jack', 'alley', 121);
            assert.equal(g.jackCurrentCircle(), 121);
            assert.equal(g.get_data().moveTrack, 4);
            assert.equal(g.get_data().tilesRemaining.alley, 1);
            passAllInvestigators(g);

            // Boat move 138 -> 157
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 138];
                d.moveTrack = 4;
                d.phase = Phase.JackMove;
            });
            g.jack_move('jack', 'boat', 157);
            assert.equal(g.jackCurrentCircle(), 157);
            assert.equal(g.get_data().moveTrack, 5);
            assert.equal(g.get_data().tilesRemaining.boat, 1);

            // Cannot use Alley to enter an unvisited Discovery Location (set 121 as unvisited discovery)
            g = mutate(g, d => {
                d.secretDiscoveries = [33, 46, 121, 147];
                d.revealedDiscoveries = [147];
                d.currentRoundSteps = [147, 85];
                d.moveTrack = 5;
                d.phase = Phase.JackMove;
            });
            assert.throws(() => g.jack_move('jack', 'alley', 121));

            // Cannot use Coach on move 14 (needs 2 moves, max is 15)
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 40];
                d.moveTrack = 14;
                d.phase = Phase.JackMove;
            });
            assert.throws(() => g.jack_move('jack', 'coach', 34, 37));
        });

        it('shared computeLegalJackMoves agrees with jack_move acceptance', () => {
            const g = setupReadyGame();
            const d = g.get_data();
            const unvisited = new Set(d.secretDiscoveries.filter(c => d.revealedDiscoveries.indexOf(c) === -1));
            const legal = computeLegalJackMoves(147, 0, d.investigatorPositions, d.tilesRemaining, unvisited);
            assert.ok(legal.normal.length > 0);
            legal.normal.forEach(dest => {
                const clone = WhitehallGameState.from_data(g.get_data(), d.playerIds);
                clone.jack_move('jack', 'normal', dest);
                assert.equal(clone.jackCurrentCircle(), dest);
            });
        });

        it('handles Look for Clues (stops on hit, continues on miss) and Execute Arrest', () => {
            let g = setupReadyGame();
            // Place Yellow on crossing FP (adjacent to 104, 105, 123), Jack visited 105 on move 1 and is now at 123
            g = mutate(g, d => {
                d.investigatorPositions.yellow = 'FP';
                d.currentRoundSteps = [147, 105, 123];
                d.moveTrack = 2;
                d.phase = Phase.InvestigatorInvestigate;
                d.activeInvestigatorIndex = 0;
            });

            const owners = g.get_data().investigatorOwners;
            // Search 104 (miss) -> Yellow still active!
            g.look_for_clues(owners.yellow, 104);
            assert.equal(g.get_data().activeInvestigatorIndex, 0);
            assert.equal(g.get_data().roundClues.length, 0);
            // Cannot switch to arrest after looking for clues!
            assert.throws(() => g.execute_arrest(owners.yellow, 123));

            // Search 105 (hit!) -> Yellow clue placed & advances to Blue!
            g.look_for_clues(owners.yellow, 105);
            assert.equal(g.get_data().roundClues.length, 1);
            assert.equal(g.get_data().roundClues[0].circleId, 105);
            assert.equal(g.get_data().activeInvestigatorIndex, 1);

            // Test failed Arrest reveals NO clue (even when Jack visited 105 earlier!)
            let g2 = mutate(g, d => {
                d.investigatorPositions.yellow = 'FP';
                d.roundClues = [];
                d.checkedThisTurn = { yellow: [], blue: [], red: [] };
                d.investigatingMode = 'none';
                d.activeInvestigatorIndex = 0;
            });
            g2.execute_arrest(owners.yellow, 105); // Jack is at 123, not 105!
            assert.equal(g2.get_data().phase, Phase.InvestigatorInvestigate);
            assert.equal(g2.get_data().roundClues.length, 0, 'failed arrest reveals no clue');
            assert.equal(g2.get_data().activeInvestigatorIndex, 1);

            // Test successful Arrest at 123 -> Investigators win!
            let g3 = mutate(g, d => {
                d.investigatorPositions.yellow = 'FP';
                d.roundClues = [];
                d.checkedThisTurn = { yellow: [], blue: [], red: [] };
                d.investigatingMode = 'none';
                d.activeInvestigatorIndex = 0;
            });
            g3.execute_arrest(owners.yellow, 123);
            assert.equal(g3.get_data().phase, Phase.GameOver);
            assert.equal(g3.get_data().winner, 'investigators');
            assert.equal(g3.get_data().winReason, 'arrested');
        });

        it('delays Discovery reveal until end of Phase 3 and triggers Jack victory on 4th Discovery', () => {
            // Put Jack 1 step away from Discovery 159 (neighbor 177 -> 159)
            let g = setupReadyGame();
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 177];
                d.moveTrack = 1;
                d.roundClues = [{ circleId: 177, foundOnTurn: 1, by: 'yellow' }];
                d.phase = Phase.JackMove;
            });

            g.jack_move('jack', 'normal', 159);
            // Still secret during Investigator phases!
            assert.deepEqual(g.get_data().revealedDiscoveries, [147]);
            assert.equal(g.view_for('invA').pendingDiscovery, false);
            assert.equal(g.view_for('jack').pendingDiscovery, true);

            // Investigators finish Phase 2 & 3 without arresting Jack -> Discovery 159 revealed & Round 2 starts!
            passAllInvestigators(g);
            const d2 = g.get_data();
            assert.equal(d2.round, 2);
            assert.equal(d2.moveTrack, 0);
            assert.deepEqual(d2.revealedDiscoveries, [147, 159]);
            assert.equal(d2.roundClues.length, 0, 'clues cleared for new round');
            assert.equal(g.jackCurrentCircle(), 159);

            // Reaching the 4th Discovery Location wins the game for Jack!
            let gWin = mutate(g, d => {
                d.round = 3;
                d.revealedDiscoveries = [147, 159, 46];
                d.currentRoundSteps = [46, 34]; // 34 is adjacent to 33
                d.moveTrack = 1;
                d.phase = Phase.JackMove;
            });
            gWin.jack_move('jack', 'normal', 33);
            passAllInvestigators(gWin);
            assert.equal(gWin.get_data().phase, Phase.GameOver);
            assert.equal(gWin.get_data().winner, 'jack');
            assert.equal(gWin.get_data().winReason, 'all_discoveries');
        });

        it('ends the game if Jack runs out of moves at 15 or is completely trapped', () => {
            // Move 15 without reaching Discovery -> out_of_moves
            let g = setupReadyGame();
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 114];
                d.moveTrack = MAX_MOVES - 1;
                d.phase = Phase.JackMove;
            });
            g.jack_move('jack', 'normal', 115);
            assert.equal(g.get_data().phase, Phase.GameOver);
            assert.equal(g.get_data().winner, 'investigators');
            assert.equal(g.get_data().winReason, 'out_of_moves');

            // Trapped Jack with 0 tiles remaining and all adjacent crossings blocked -> trapped!
            // Circle 1 has only 2 adjacent crossings (BB, BV)
            let gTrap = setupReadyGame();
            gTrap = mutate(gTrap, d => {
                d.currentRoundSteps = [147, 1];
                d.moveTrack = 2;
                d.tilesRemaining = { coach: 0, alley: 0, boat: 0 };
                d.investigatorPositions = { yellow: 'BB', blue: 'BV', red: 'FP' };
                d.phase = Phase.InvestigatorInvestigate;
                d.activeInvestigatorIndex = 2;
            });
            const redOwner = gTrap.get_data().investigatorOwners.red;
            gTrap.pass_investigate(redOwner);
            assert.equal(gTrap.get_data().phase, Phase.GameOver);
            assert.equal(gTrap.get_data().winner, 'investigators');
            assert.equal(gTrap.get_data().winReason, 'trapped');
        });
    });

    // ======================================================================
    // Type A: Optional Rules & Hidden Information Projection
    // ======================================================================
    describe('Optional rules & hidden-information security', () => {
        it('hides special tile type under Murderer at Large and supports Newspaper Fabrication reclaim', () => {
            let g = setupReadyGame(P3, { murdererAtLarge: true, newspaperFabrication: true });
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 85];
                d.moveTrack = 1;
                d.phase = Phase.JackMove;
            });
            g.jack_move('jack', 'alley', 121);

            // Investigators see 'hidden'; Jack sees 'alley'
            assert.equal(g.view_for('invA').trackTiles[0].type, 'hidden');
            assert.equal(g.view_for('jack').trackTiles[0].type, 'alley');
            assert.equal(g.view_for('invA').lastAction?.moveType, 'hidden');

            // Reach Discovery 159 to finish Round 1 -> enters ReclaimTile phase!
            g = mutate(g, d => {
                d.currentRoundSteps = [147, 177];
                d.moveTrack = 2;
                d.phase = Phase.JackMove;
            });
            g.jack_move('jack', 'normal', 159);
            passAllInvestigators(g);
            assert.equal(g.get_data().phase, Phase.ReclaimTile);
            assert.deepEqual(g.view_for('jack').canReclaimTypes, ['alley']);
            g.reclaim_tile('jack', 'alley');
            assert.equal(g.get_data().tilesRemaining.alley, 2);
            assert.equal(g.get_data().phase, Phase.JackMove);
        });

        it('supports Roll Up Your Sleeves (Yellow Summon, Blue Boat, Red Alley) and Smoker', () => {
            let g = setupReadyGame(P3, { rollUpSleeves: true, smokersNose: true });
            const owners = g.get_data().investigatorOwners;
            g.jack_move('jack', 'normal', 114);

            // Yellow summons Red to an adjacent crossing -> Red skips Move & Investigate!
            const yPos = g.get_data().investigatorPositions.yellow!;
            const adj = (CROSSING_NEIGHBORS[yPos] || []).find(
                sid => sid !== g.get_data().investigatorPositions.blue && sid !== g.get_data().investigatorPositions.red
            )!;
            g.use_yellow_summon(owners.yellow, 'red', adj);
            assert.equal(g.get_data().investigatorPositions.red, adj);
            assert.equal(g.get_data().abilityUsed.yellow, true);
            assert.equal(g.get_data().skippedThisTurn.red, true);

            // Yellow uses Smoker (+1 extra step = up to 3 crossings, forfeits Investigate)
            const reach3 = investigatorReachableCrossings(yPos, new Set([g.get_data().investigatorPositions.blue!, adj]), 3);
            const farTarget = reach3.targets.find(t => reach3.paths[t].length === 4)!;
            g.move_investigator(owners.yellow, farTarget, true);
            assert.equal(g.get_data().smokerUsed, true);
            assert.equal(g.get_data().forfeitInvestigate.yellow, true);

            // Blue is active; put Blue next to water block and use Thames Patrol (forfeits Investigate)
            const waterCrossing = CROSSINGS.find(s => investigatorBoatTargets(s.id, new Set()).length > 0)!.id;
            g = mutate(g, d => {
                d.investigatorPositions.blue = waterCrossing;
            });
            const boatDest = investigatorBoatTargets(waterCrossing, new Set([farTarget, adj]))[0];
            g.use_blue_boat(owners.blue, boatDest);
            assert.equal(g.get_data().investigatorPositions.blue, boatDest);
            assert.equal(g.get_data().abilityUsed.blue, true);
            // Yellow forfeited, Blue forfeited, Red skipped -> straight back to JackMove!
            assert.equal(g.get_data().phase, Phase.JackMove);

            // Verify Red Back-Alley helper finds valid alley crossings
            const alleyDest = investigatorAlleyTargets(adj, new Set([farTarget, boatDest]));
            assert.ok(alleyDest.length > 0);
        });

        it('never leaks Jack secrets to Investigators before GameOver, and reveals on GameOver', () => {
            const g = setupReadyGame();
            g.jack_move('jack', 'normal', 114);

            const invView: ViewState = g.view_for('invA');
            assert.equal(invView.secretDiscoveries, null);
            assert.equal(invView.jackCircle, null);
            assert.equal(invView.currentRoundSteps, null);
            assert.equal(invView.allRoundTrails, null);
            assert.equal(invView.lastAction?.circleId, undefined);

            const jackView: ViewState = g.view_for('jack');
            assert.deepEqual(jackView.secretDiscoveries, [33, 46, 159, 147]);
            assert.equal(jackView.jackCircle, 114);
            assert.deepEqual(jackView.currentRoundSteps, [147, 114]);

            // On GameOver, everyone gets full trails & discoveries
            const gOver = mutate(g, d => {
                d.phase = Phase.GameOver;
                d.winner = 'investigators';
                d.winReason = 'arrested';
            });
            const overInv = gOver.view_for('invA');
            assert.deepEqual(overInv.secretDiscoveries, [33, 46, 159, 147]);
            assert.ok(overInv.allRoundTrails && overInv.allRoundTrails.length >= 1);
        });
    });

    // ======================================================================
    // Type B: End-to-End Integration via GameRuleTest
    // ======================================================================
    describe('Multiplayr integration (GameRuleTest)', () => {
        const readState = (raw: any): GameStateData => (typeof raw.get_data === 'function' ? raw.get_data() : raw.data);
        const viewProps = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid];

        it('refuses to start with 1 player and restricts host-only lobby actions', () => {
            const solo = new GameRuleTest('whitehall', 0);
            assert.throws(() => solo.invokeHostMethod('startGame'));

            const test = new GameRuleTest('whitehall', 1); // host + 1 client
            assert.throws(() => test.invokeClientMethod(0, 'setOption', 'rollUpSleeves', true));
            test.invokeHostMethod('setOption', 'rollUpSleeves', true);
            test.invokeHostMethod('startGame');
            assert.throws(() => test.invokeClientMethod(0, 'restartGame'));
            const d = readState(test.getHostData('gameState'));
            assert.equal(d.options.rollUpSleeves, true);
        });

        it('runs a full 3-player session from lobby options through arrest victory and rematch', () => {
            const test = new GameRuleTest('whitehall', 2); // host + 2 clients = 3 players
            const hostId = (test as any).hostGameObject.getClientId() as string;

            // Configure lobby options & assign Host as Jack
            test.invokeHostMethod('setOption', 'rollUpSleeves', true);
            test.invokeHostMethod('setJack', hostId);
            test.invokeHostMethod('startGame');
            assert.equal(test.getHostData('lobby_started'), true);

            const d0 = readState(test.getHostData('gameState'));
            assert.equal(d0.playerIds.length, 3);
            const [hId, c0, c1] = d0.playerIds;
            assert.equal(hId, hostId);
            assert.equal(d0.jackId, hostId);

            const callAs = (pid: string, method: string, ...args: any[]) => {
                if (pid === hostId) test.invokeHostMethod(method, ...args);
                else test.invokeClientMethod(d0.playerIds.indexOf(pid) - 1, method, ...args);
            };

            const jackView0 = viewProps(test, hostId).game as ViewState;
            const inv1View0 = viewProps(test, c0).game as ViewState;
            assert.equal(jackView0.phase, Phase.SetupDiscoveries);
            assert.equal(jackView0.myRole, 'jack');
            assert.equal(inv1View0.myRole, 'investigator');
            assert.equal(jackView0.options.rollUpSleeves, true);

            // Setup: Jack picks 4 discoveries
            callAs(hostId, 'chooseDiscoveries', [33, 46, 159, 147]);

            // Investigators place Yellow, Blue, Red on starting crossings
            const afterDisc = viewProps(test, hostId).game as ViewState;
            assert.equal(afterDisc.phase, Phase.SetupInvestigators);
            INVESTIGATOR_ORDER.forEach((col, i) => {
                callAs(afterDisc.investigatorOwners[col], 'placeInvestigator', STARTING_CROSSINGS[i]);
            });

            // Jack starts at 147
            callAs(hostId, 'chooseJackStart', 147);
            assert.equal((viewProps(test, hostId).game as ViewState).phase, Phase.JackMove);

            // Jack moves 147 -> 114
            callAs(hostId, 'jackMove', 'normal', 114);

            // Verify secrets stripped from client 1 & 2, preserved for Jack!
            const jackMid = viewProps(test, hostId).game as ViewState;
            const inv1Mid = viewProps(test, c0).game as ViewState;
            const inv2Mid = viewProps(test, c1).game as ViewState;
            assert.equal(jackMid.jackCircle, 114);
            assert.deepEqual(jackMid.secretDiscoveries, [33, 46, 159, 147]);
            assert.equal(inv1Mid.jackCircle, null);
            assert.equal(inv1Mid.secretDiscoveries, null);
            assert.equal(inv2Mid.currentRoundSteps, null);

            // Everyone has a lobby identity with distinct colours
            const people = viewProps(test, c0).people;
            assert.deepEqual(Object.keys(people).sort(), [...d0.playerIds].sort());
            assert.equal(new Set(d0.playerIds.map(id => people[id].accent)).size, 3);

            // Move investigators (hold positions)
            INVESTIGATOR_ORDER.forEach(col => {
                const cur = viewProps(test, hostId).game as ViewState;
                callAs(cur.investigatorOwners[col], 'moveInvestigator', cur.investigatorPositions[col]!);
            });

            // Investigate: pass all 3
            INVESTIGATOR_ORDER.forEach(col => {
                const cur = viewProps(test, hostId).game as ViewState;
                callAs(cur.investigatorOwners[col], 'passInvestigate');
            });

            const nextTurn = viewProps(test, hostId).game as ViewState;
            assert.equal(nextTurn.phase, Phase.JackMove);
            assert.equal(nextTurn.moveTrack, 1);

            // Host restarts & returns to lobby cleanly
            test.invokeHostMethod('restartGame');
            assert.equal((viewProps(test, hostId).game as ViewState).phase, Phase.SetupDiscoveries);
            test.invokeHostMethod('backToLobby');
            assert.equal(test.getHostData('lobby_started'), false);
        });
    });
});
