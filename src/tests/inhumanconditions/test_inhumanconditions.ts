/**
 * test_inhumanconditions.ts — Inhuman Conditions test suite.
 *   Type A: data integrity, pure helpers, and InhumanGameState state machine.
 *   Type B: end-to-end Multiplayr integration via GameRuleTest (remote RPCs,
 *           per-client secret stripping, role-swap rematch, and getGameResult).
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';
import * as React from 'react';
import { renderToString } from 'react-dom/server';

import {
    BACKGROUNDS,
    MODULES,
    MODULE_BY_ID,
    PENALTIES,
    SuspectIdentity,
} from '../../rules/inhumanconditions/InhumanData';
import {
    GameStateData,
    InhumanGameState,
    Phase,
    ViewState,
    buildInducerDeck,
    canKillInvestigator,
    canStartInterview,
    computeRemainingMs,
    formatClock,
    isPlayerAttention,
    resolveOutcome,
} from '../../rules/inhumanconditions/InhumanGameState';
import { InhumanConditionsRule } from '../../rules/inhumanconditions/inhumanconditions';
import { InhumanGameOverView, InhumanTable } from '../../rules/inhumanconditions/views/InhumanViews';
import { InhumanRulesView } from '../../rules/inhumanconditions/views/InhumanRules';
import { People } from '../../rules/lobby/players';
import { GameRuleTest } from '../GameRuleTest';

const PLAYERS = ['alice', 'bob'];

function startCase(
    seed = 42,
    moduleId = 'small_talk',
    preferredInvestigator: string | null = 'alice',
    durationSeconds = 300
): InhumanGameState {
    const g = new InhumanGameState(PLAYERS, { moduleId, durationSeconds });
    g.start_game(preferredInvestigator, seed);
    return g;
}

function mutate(g: InhumanGameState, fn: (d: GameStateData) => void): InhumanGameState {
    const d: GameStateData = JSON.parse(JSON.stringify(g.get_data()));
    fn(d);
    return InhumanGameState.from_data(d, d.playerIds);
}

/** Walk a game through Penalty draft + full Form VK-82S Intake into Interview. */
function advanceToInterview(g: InhumanGameState, startMs = 1_000_000): InhumanGameState {
    const d0 = g.get_data();
    const inv = d0.investigatorId;
    const sus = d0.suspectId;

    g.discard_penalty(inv, d0.penaltyOfferIds[0]);
    const d1 = g.get_data();
    g.choose_penalty(sus, d1.penaltyOfferIds[0]);
    const d2 = g.get_data();
    g.choose_background(sus, d2.backgroundOfferIds[0], 'Chet Vance');
    g.toggle_calibration(inv, 0);
    g.toggle_calibration(inv, 1);
    g.toggle_calibration(inv, 2);
    g.draw_inducer(sus);
    g.set_interference_done(inv, true);
    g.start_interview(inv, startMs);
    return g;
}

describe('Inhuman Conditions', () => {
    // ======================================================================
    // Type A: Static Data & Pure Helpers
    // ======================================================================
    describe('Starter data & Inducer deck', () => {
        it('provides valid starter modules, prompts, mazes, penalties, and backgrounds', () => {
            assert.ok(MODULES.length >= 5, 'at least 5 starter modules');
            assert.ok(PENALTIES.length >= 16, 'at least 16 starter penalties');
            assert.ok(BACKGROUNDS.length >= 20, 'at least 20 starter backgrounds');

            for (const mod of MODULES) {
                assert.equal(MODULE_BY_ID[mod.id], mod);
                const primary = mod.prompts.filter(p => p.tier === 'primary');
                const secondary = mod.prompts.filter(p => p.tier === 'secondary');
                assert.equal(primary.length, 3, `${mod.id} has 3 primary prompts`);
                assert.equal(secondary.length, 3, `${mod.id} has 3 secondary prompts`);
                assert.equal(mod.patientRobots.length, 3, `${mod.id} has 3 patient robots`);
                assert.equal(mod.violentRobots.length, 3, `${mod.id} has 3 violent robots`);
                assert.equal(mod.maze.answerCycle.length, 6, `${mod.id} maze has 6 letters`);
                assert.equal(mod.maze.nodes.length, 6);
                assert.equal(mod.maze.edges.length, 6);
                assert.equal(new Set(mod.maze.answerCycle).size, 6, `${mod.id} maze letters are unique`);
                for (const vr of mod.violentRobots) {
                    assert.equal(vr.tasks.length, 3, `${vr.id} has 3 drives`);
                }
            }
        });

        it('builds the official 12-card Inducer deck (6 Human, 3 Patient, 3 Violent)', () => {
            const deck = buildInducerDeck('small_talk');
            assert.equal(deck.length, 12);
            assert.equal(deck.filter(c => c.identity === 'human').length, 6);
            assert.equal(deck.filter(c => c.identity === 'patient_robot').length, 3);
            assert.equal(deck.filter(c => c.identity === 'violent_robot').length, 3);
        });

        it('formats clock strings cleanly', () => {
            assert.equal(formatClock(300_000), '5:00');
            assert.equal(formatClock(61_000), '1:01');
            assert.equal(formatClock(9_100), '0:10');
            assert.equal(formatClock(0), '0:00');
        });
    });

    // ======================================================================
    // Type A: State Machine Logic
    // ======================================================================
    describe('Setup & Intake Procedure (Form VK-82S)', () => {
        it('rejects invalid player counts and duplicate player IDs', () => {
            assert.throws(() => new InhumanGameState(['alice']));
            assert.throws(() => new InhumanGameState(['alice', 'bob', 'carol']));
            assert.throws(() => new InhumanGameState(['alice', 'alice']));
        });

        it('enforces the 3 -> 2 -> 1 Penalty draft and role ownership', () => {
            const g = startCase(10);
            const d0 = g.get_data();
            assert.equal(d0.phase, Phase.PenaltyInvestigator);
            assert.equal(d0.investigatorId, 'alice');
            assert.equal(d0.suspectId, 'bob');
            assert.equal(d0.penaltyOfferIds.length, 3);

            // Suspect cannot discard in step 1a
            assert.throws(() => g.discard_penalty('bob', d0.penaltyOfferIds[0]));
            // Investigator cannot discard an unoffered penalty
            assert.throws(() => g.discard_penalty('alice', 'not_a_penalty'));

            const discarded = d0.penaltyOfferIds[1];
            g.discard_penalty('alice', discarded);
            const d1 = g.get_data();
            assert.equal(d1.phase, Phase.PenaltySuspect);
            assert.equal(d1.discardedPenaltyId, discarded);
            assert.equal(d1.penaltyOfferIds.length, 2);
            assert.ok(d1.penaltyOfferIds.indexOf(discarded) === -1);

            // Investigator cannot pick in step 1b; Suspect cannot pick the discarded slip
            assert.throws(() => g.choose_penalty('alice', d1.penaltyOfferIds[0]));
            assert.throws(() => g.choose_penalty('bob', discarded));

            const chosen = d1.penaltyOfferIds[0];
            g.choose_penalty('bob', chosen);
            const d2 = g.get_data();
            assert.equal(d2.phase, Phase.Intake);
            assert.equal(d2.activePenaltyId, chosen);
        });

        it('agrees between canStartInterview and start_interview on every Form VK-82S requirement', () => {
            const g = startCase(12);
            const d0 = g.get_data();
            g.discard_penalty('alice', d0.penaltyOfferIds[0]);
            g.choose_penalty('bob', g.get_data().penaltyOfferIds[0]);

            // Missing Background
            assert.equal(canStartInterview(g.get_data()).ok, false);
            assert.throws(() => g.start_interview('alice', 1000));

            // Pick Background -> still missing 3 calibrations
            g.choose_background('bob', g.get_data().backgroundOfferIds[0], 'Vance');
            assert.equal(g.get_data().suspectAlias, 'Vance');
            assert.equal(canStartInterview(g.get_data()).ok, false);
            assert.throws(() => g.start_interview('alice', 1000));

            // Calibrate 2 of 3 -> still blocked
            g.toggle_calibration('alice', 0);
            g.toggle_calibration('alice', 1);
            assert.equal(canStartInterview(g.get_data()).ok, false);
            assert.throws(() => g.start_interview('alice', 1000));

            // Calibrate 3rd -> still needs Suspect Inducer draw
            g.toggle_calibration('alice', 2);
            assert.equal(canStartInterview(g.get_data()).ok, false);
            assert.throws(() => g.start_interview('alice', 1000));

            // Draw Inducer -> still needs Interference check
            g.draw_inducer('bob');
            assert.equal(canStartInterview(g.get_data()).ok, false);
            assert.throws(() => g.start_interview('alice', 1000));

            // Complete Interference check -> ready!
            g.set_interference_done('alice', true);
            assert.equal(canStartInterview(g.get_data()).ok, true);
            assert.throws(() => g.start_interview('bob', 1000), /Investigator/);
            g.start_interview('alice', 1000);
            assert.equal(g.get_data().phase, Phase.Interview);
        });
    });

    describe('Timer, Private Trackers & Outcomes', () => {
        it('tracks pause, resume, and authoritative expiration accurately', () => {
            const g = advanceToInterview(startCase(5, 'imagination', 'alice', 180), 10_000);
            assert.equal(computeRemainingMs(g.get_data().timer, 10_000), 180_000);
            assert.equal(computeRemainingMs(g.get_data().timer, 70_000), 120_000);

            // Pause at +60s -> 120s left
            g.toggle_pause('alice', 70_000);
            assert.equal(g.get_data().timer.paused, true);
            assert.equal(computeRemainingMs(g.get_data().timer, 200_000), 120_000);
            // Cannot expire while paused
            assert.equal(g.expire_timer(500_000), false);

            // Resume at t=200_000 -> expires at t=320_000
            g.toggle_pause('alice', 200_000);
            assert.equal(g.get_data().timer.paused, false);
            assert.equal(g.expire_timer(250_000), false, 'refuses premature expiration');
            assert.equal(g.expire_timer(320_000), true);
            assert.equal(g.get_data().phase, Phase.Verdict);
            assert.equal(g.get_data().timer.expired, true);
        });

        it('keeps private tracker and notes mutations out of publicSeq and out of the other role view', () => {
            let g = advanceToInterview(startCase(7), 10_000);
            g = mutate(g, d => {
                d.secretInducer = {
                    serial: 'VK-07',
                    identity: 'violent_robot',
                    robotCardId: MODULE_BY_ID.small_talk.violentRobots[0].id,
                };
            });

            const pubBefore = g.get_data().publicSeq;
            g.toggle_prompt_asked('alice', 'st_p1');
            g.update_notes('alice', 'Avoided naming friends');
            g.adjust_violation('bob', 1);
            g.adjust_violation('bob', -1);
            g.toggle_task('bob', 0, 15_000);
            g.toggle_task('bob', 1, 20_000);

            assert.equal(g.get_data().publicSeq, pubBefore, 'private actions never advance publicSeq');
            assert.equal(g.get_data().suspectTracker.killArmedAtMs, 20_000);

            // Strict secret isolation check!
            const invView = g.view_for('alice', 25_000);
            const susView = g.view_for('bob', 25_000);

            assert.equal(invView.suspectInducer, null);
            assert.equal(invView.suspectTracker, null);
            assert.equal(invView.reveal, null);
            assert.deepEqual(invView.investigatorProgress?.askedPromptIds, ['st_p1']);
            assert.equal(invView.investigatorProgress?.notes, 'Avoided naming friends');

            assert.equal(susView.investigatorProgress, null);
            assert.equal(susView.reveal, null);
            assert.equal(susView.suspectInducer?.identity, 'violent_robot');
            assert.equal(susView.suspectTracker?.penaltiesPerformed, 1);
            assert.deepEqual(susView.suspectTracker?.completedTasks, [true, true, false]);
        });

        it('enforces Violent Robot 2-of-3 drive requirement and time limit for elimination', () => {
            let g = advanceToInterview(startCase(9), 10_000);
            g = mutate(g, d => {
                d.secretInducer = {
                    serial: 'VK-09',
                    identity: 'violent_robot',
                    robotCardId: MODULE_BY_ID.small_talk.violentRobots[1].id,
                };
            });

            // 0 drives -> blocked
            assert.equal(canKillInvestigator({ phase: Phase.Interview, identity: 'violent_robot', completedTasks: [false, false, false] }).ok, false);
            assert.throws(() => g.trigger_kill('bob', 20_000));

            // 1 drive -> blocked
            g.toggle_task('bob', 0, 15_000);
            assert.throws(() => g.trigger_kill('bob', 20_000));

            // 2 drives -> allowed before timer expires
            g.toggle_task('bob', 2, 18_000);
            assert.equal(canKillInvestigator({ phase: Phase.Interview, identity: 'violent_robot', completedTasks: [true, false, true] }).ok, true);

            // Blocked if timer has already elapsed
            assert.throws(() => g.trigger_kill('bob', 400_000));

            // Succeeds before timer expires
            g.trigger_kill('bob', 30_000);
            assert.equal(g.get_data().phase, Phase.GameOver);
            assert.equal(g.get_data().outcome, 'investigator_killed');
            assert.equal(g.get_data().killedByViolentRobot, true);

            // Both players now get full reveal
            const invEnd = g.view_for('alice', 31_000);
            assert.equal(invEnd.reveal?.inducer.identity, 'violent_robot');
            assert.deepEqual(invEnd.reveal?.tracker.completedTasks, [true, false, true]);
        });

        it('resolves all 5 official Inhuman Conditions outcomes accurately', () => {
            const cases: Array<[SuspectIdentity, 'human' | 'robot' | null, boolean, string, boolean, boolean]> = [
                ['human', 'human', false, 'certified_human', true, true],
                ['human', 'robot', false, 'wrongful_termination', false, false],
                ['patient_robot', 'robot', false, 'robot_caught', true, false],
                ['patient_robot', 'human', false, 'robot_escaped', false, true],
                ['violent_robot', 'robot', false, 'robot_caught', true, false],
                ['violent_robot', 'human', false, 'robot_escaped', false, true],
                ['violent_robot', null, true, 'investigator_killed', false, true],
            ];
            for (const [id, verdict, killed, expectedOutcome, invWon, susWon] of cases) {
                const res = resolveOutcome(id, verdict, killed);
                assert.equal(res.outcome, expectedOutcome);
                assert.equal(res.investigatorWon, invWon);
                assert.equal(res.suspectWon, susWon);
            }
        });

        it('rehydrates safely from serialized JSON even when optional fields are omitted', () => {
            const g = advanceToInterview(startCase(3), 50_000);
            const raw = JSON.parse(JSON.stringify(g.get_data()));
            delete raw.investigatorProgress;
            delete raw.suspectAlias;
            const restored = InhumanGameState.from_data(raw, PLAYERS);
            assert.equal(restored.get_data().phase, Phase.Interview);
            assert.deepEqual(restored.get_data().investigatorProgress.askedPromptIds, []);
            assert.equal(restored.get_data().suspectAlias, '');
        });

        it('highlights attention for the acting player across intake and verdict', () => {
            const g = startCase(14);
            assert.equal(isPlayerAttention(g.view_for('alice'), 'alice'), true);
            assert.equal(isPlayerAttention(g.view_for('bob'), 'bob'), false);

            g.discard_penalty('alice', g.get_data().penaltyOfferIds[0]);
            assert.equal(isPlayerAttention(g.view_for('alice'), 'alice'), false);
            assert.equal(isPlayerAttention(g.view_for('bob'), 'bob'), true);
        });
    });

    // ======================================================================
    // Type B: Multiplayr Integration Tests via GameRuleTest
    // ======================================================================
    describe('Multiplayr integration (GameRuleTest)', () => {
        const readState = (raw: any): GameStateData => (typeof raw.get_data === 'function' ? raw.get_data() : raw.data);
        const viewProps = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid];

        it('refuses non-2-player starts and restricts host-only lobby actions', () => {
            const solo = new GameRuleTest('inhumanconditions', 0);
            assert.throws(() => solo.invokeHostMethod('startGame'));

            const three = new GameRuleTest('inhumanconditions', 2);
            assert.throws(() => three.invokeHostMethod('startGame'));

            const test = new GameRuleTest('inhumanconditions', 1); // host + 1 client = 2 players
            assert.throws(() => test.invokeClientMethod(0, 'setModule', 'grief'));
            assert.throws(() => test.invokeClientMethod(0, 'setDuration', 180));

            test.invokeHostMethod('setModule', 'grief');
            test.invokeHostMethod('setDuration', 180);
            test.invokeHostMethod('startGame');
            assert.throws(() => test.invokeClientMethod(0, 'restartGame', true));
            assert.throws(() => test.invokeClientMethod(0, 'backToLobby'));

            const d = readState(test.getHostData('gameState'));
            assert.equal(d.moduleId, 'grief');
            assert.equal(d.timer.durationMs, 180_000);
        });

        it('runs a full 2-player audit from lobby through stamp verdict, stats report, and role-swap rematch', () => {
            const test = new GameRuleTest('inhumanconditions', 1);
            const hostId = (test as any).hostGameObject.getClientId() as string;

            test.invokeHostMethod('setModule', 'small_talk');
            test.invokeHostMethod('setInvestigator', hostId);
            test.invokeHostMethod('startGame');
            assert.equal(test.getHostData('lobby_started'), true);

            const d0 = readState(test.getHostData('gameState'));
            const invId = d0.investigatorId;
            const susId = d0.suspectId;
            assert.equal(invId, hostId);
            assert.notEqual(susId, hostId);

            // Step 1a: Investigator discards 1 of 3 penalties; Suspect sees []
            const invView0 = viewProps(test, invId).game as ViewState;
            const susView0 = viewProps(test, susId).game as ViewState;
            assert.equal(invView0.penaltyOfferIds.length, 3);
            assert.equal(susView0.penaltyOfferIds.length, 0);

            test.invokeHostMethod('discardPenalty', invView0.penaltyOfferIds[0]);

            // Step 1b: Suspect chooses 1 of 2 remaining penalties
            const susView1 = viewProps(test, susId).game as ViewState;
            assert.equal(susView1.phase, Phase.PenaltySuspect);
            assert.equal(susView1.penaltyOfferIds.length, 2);
            test.invokeClientMethod(0, 'choosePenalty', susView1.penaltyOfferIds[1]);

            // Step 2-4: Form VK-82S Intake
            const susView2 = viewProps(test, susId).game as ViewState;
            assert.equal(susView2.phase, Phase.Intake);
            assert.equal(susView2.suspectInducer, null, 'Inducer not revealed until drawn');

            test.invokeClientMethod(0, 'chooseBackground', susView2.backgroundOfferIds[0], 'Agent K');
            test.invokeHostMethod('toggleCalibration', 0);
            test.invokeHostMethod('toggleCalibration', 1);
            test.invokeHostMethod('toggleCalibration', 2);
            test.invokeClientMethod(0, 'drawInducer');
            test.invokeHostMethod('setInterferenceDone', true);

            // Verify secret Inducer visible to Suspect, completely hidden from Investigator!
            const invIntake = viewProps(test, invId).game as ViewState;
            const susIntake = viewProps(test, susId).game as ViewState;
            assert.equal(invIntake.suspectInducer, null);
            assert.ok(susIntake.suspectInducer !== null);

            // Start 5:00 Interview
            test.invokeHostMethod('startInterview');
            assert.equal((viewProps(test, invId).game as ViewState).phase, Phase.Interview);

            // Investigator marks a prompt asked & takes notes; Suspect never sees them
            test.invokeHostMethod('togglePromptAsked', 'st_p1');
            test.invokeHostMethod('updateNotes', 'Very calm demeanor');
            assert.equal((viewProps(test, susId).game as ViewState).investigatorProgress, null);

            // Pause & resume timer
            test.invokeHostMethod('togglePause');
            assert.equal((viewProps(test, susId).game as ViewState).timer.paused, true);
            test.invokeHostMethod('togglePause');
            assert.equal((viewProps(test, susId).game as ViewState).timer.paused, false);

            // Stamp verdict HUMAN -> Game Over
            test.invokeHostMethod('stampVerdict', 'human');
            const invOver = viewProps(test, invId).game as ViewState;
            const susOver = viewProps(test, susId).game as ViewState;
            assert.equal(invOver.phase, Phase.GameOver);
            assert.equal(susOver.phase, Phase.GameOver);
            assert.ok(invOver.reveal !== null);
            assert.equal(invOver.reveal!.investigatorNotes, 'Very calm demeanor');

            // Verify automatic stats reporting hook
            const report = InhumanConditionsRule.getGameResult!((test as any).hostGameObject);
            assert.ok(report !== null);
            assert.equal(report!.mode, 'team');
            assert.equal(report!.players.length, 2);

            // Swap roles & play again!
            test.invokeHostMethod('restartGame', true);
            const nextState = readState(test.getHostData('gameState'));
            assert.equal(nextState.phase, Phase.PenaltyInvestigator);
            assert.equal(nextState.investigatorId, susId, 'previous Suspect is now Investigator');
            assert.equal(nextState.suspectId, invId, 'previous Investigator is now Suspect');
        });
    });

    // ======================================================================
    // View Rendering Smoke Tests (every phase, role, and identity)
    // ======================================================================
    describe('View rendering smoke tests', () => {
        const people: People = {
            alice: { id: 'alice', name: 'Alice', accent: '#0074D9', icon: 0 },
            bob: { id: 'bob', name: 'Bob', accent: '#2ECC40', icon: 1 },
        };
        const fakeMP: any = {};

        it('renders Rules view cleanly', () => {
            const html = renderToString(React.createElement(InhumanRulesView));
            assert.ok(html.includes('Form VK-82S'));
            assert.ok(html.includes('Patient Robot'));
            assert.ok(html.includes('Violent Robot'));
        });

        it('renders every phase and identity without crashing or leaking secret text to Investigator', () => {
            const g0 = startCase(42, 'small_talk', 'alice');
            // PenaltyInvestigator
            assert.ok(
                renderToString(
                    React.createElement(InhumanTable, {
                        MP: fakeMP,
                        game: g0.view_for('alice'),
                        people,
                        myId: 'alice',
                        isHost: true,
                    })
                ).includes('Discard 1 Penalty slip')
            );
            assert.ok(
                renderToString(
                    React.createElement(InhumanTable, {
                        MP: fakeMP,
                        game: g0.view_for('bob'),
                        people,
                        myId: 'bob',
                        isHost: false,
                    })
                ).includes('Waiting for the Investigator')
            );

            // Advance into Interview for each Suspect identity
            for (const identity of ['human', 'patient_robot', 'violent_robot'] as SuspectIdentity[]) {
                let g = advanceToInterview(startCase(42, 'small_talk', 'alice'), 10_000);
                g = mutate(g, d => {
                    d.secretInducer = {
                        serial: 'VK-05',
                        identity,
                        robotCardId:
                            identity === 'patient_robot'
                                ? MODULE_BY_ID.small_talk.patientRobots[0].id
                                : identity === 'violent_robot'
                                ? MODULE_BY_ID.small_talk.violentRobots[0].id
                                : null,
                    };
                });

                const invHtml = renderToString(
                    React.createElement(InhumanTable, {
                        MP: fakeMP,
                        game: g.view_for('alice', 20_000),
                        people,
                        myId: 'alice',
                        isHost: true,
                    })
                );
                const susHtml = renderToString(
                    React.createElement(InhumanTable, {
                        MP: fakeMP,
                        game: g.view_for('bob', 20_000),
                        people,
                        myId: 'bob',
                        isHost: false,
                    })
                );

                assert.ok(invHtml.includes('Investigator packet'));
                assert.ok(invHtml.includes('Stamp HUMAN'));
                assert.ok(invHtml.includes('Stamp ROBOT'));

                if (identity === 'human') {
                    assert.ok(susHtml.includes('Interference Task'));
                    assert.ok(susHtml.includes('ic-maze-svg'));
                } else if (identity === 'patient_robot') {
                    const fault = MODULE_BY_ID.small_talk.patientRobots[0].fault;
                    assert.ok(susHtml.includes(fault));
                    assert.ok(!invHtml.includes(fault), 'Investigator HTML never includes Patient Robot fault');
                } else {
                    const faultHtml = MODULE_BY_ID.small_talk.violentRobots[0].fault.replace(/"/g, '&quot;');
                    assert.ok(susHtml.includes(faultHtml));
                    assert.ok(susHtml.includes('Violent Drives'));
                    assert.ok(!invHtml.includes(faultHtml), 'Investigator HTML never includes Violent Robot fault');
                }

                // End game and confirm GameOver debrief renders reveal for both
                g.stamp_verdict('alice', 'robot', 30_000);
                const overHtml = renderToString(
                    React.createElement(InhumanGameOverView, {
                        MP: fakeMP,
                        game: g.view_for('alice', 31_000),
                        people,
                        myId: 'alice',
                        isHost: true,
                    })
                );
                assert.ok(overHtml.includes('Swap roles'));
                assert.ok(overHtml.includes('Case participants'));
            }
        });
    });
});
