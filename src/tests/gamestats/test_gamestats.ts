/**
 * test_gamestats.ts
 *
 * Type A (unit) tests for ranking, storage, export/import, and analytics aggregation.
 * Type B (integration) tests for automatic match timing, DXC end-game propagation to
 * host & all clients, rematches, undo-from-gameover, reconnection replay, and real game rules.
 */

import { describe, it } from 'mocha';
import { strict as assert } from 'assert';
import {
    buildCompetitiveReport,
    GameStatsStore,
    getGameDisplayName,
    localizeRecord,
    MemoryStatsBackend,
    rankPlayersByScore
} from '../../client/lib/gamestats';
import {
    computeStatsSummary,
    createStatsExport,
    formatDuration,
    ordinal,
    parseStatsExport,
    STATS_FILE_FORMAT,
    STATS_FILE_VERSION
} from '../../client/lib/gamestats.analytics';
import { GameObject } from '../../client/lib/gameobject';
import { LocalClientTransport } from '../../client/lib/local.transport';
import { checkReturnMessage } from '../../common/messages';
import {
    CreateRoomReturnPacketType,
    GameRecord,
    GameRuleInterface,
    GetRuleReturnPacketType,
    MPType
} from '../../common/interfaces';
import Lobby from '../../rules/lobby/lobby';
import { GameRuleTest } from '../GameRuleTest';
import { CoupAction, CoupCard, CoupCardState } from '../../rules/coup/CoupTypes';
import { CoupEngine } from '../../rules/coup/CoupGameState';
import { AvalonCharacter, AvalonGameOutcome, AvalonGameState } from '../../rules/avalon/AvalonTypes';
import { HanabiGameState, Phase as HanabiPhase } from '../../rules/hanabi/HanabiGameState';
import { WhitehallGameState, Phase as WhitehallPhase } from '../../rules/whitehall/WhitehallGameState';

// ---------------------------------------------------------------------------
// Synthetic test rule for exercising GameObject match timing & DXC propagation
// ---------------------------------------------------------------------------

function makeSyntheticRule(hostAsPlayer: boolean): GameRuleInterface {
    return {
        name: 'synth',
        hostAsPlayer,
        plugins: { lobby: Lobby },
        globalData: {
            phase: 'playing',
            scores: () => ({}),
            matchNum: 0
        },
        playerData: {},
        onDataChange: (mp: MPType) => {
            mp.setView(mp.hostId, 'v');
            mp.playersForEach((cid: string) => mp.setView(cid, 'v'));
            return true;
        },
        getGameResult: (mp: MPType) => {
            if (!mp.getData('lobby_started') || mp.getData('phase') !== 'gameover') {
                return null;
            }
            const scores: Record<string, number> = mp.getData('scores') || {};
            const ids = Object.keys(scores);
            return buildCompetitiveReport(
                ids.map((clientId) => ({ clientId, score: scores[clientId] })),
                { scoreUnit: 'pts', matchKey: mp.getData('matchNum') }
            );
        },
        methods: {
            startMatch: (mp: MPType) => {
                mp.setData('matchNum', (mp.getData('matchNum') || 0) + 1);
                mp.setData('phase', 'playing');
                mp.setData('scores', {});
                mp.setData('lobby_started', true);
            },
            finishMatch: (mp: MPType, _cid: string, scores: Record<string, number>) => {
                mp.setData('scores', { ...scores });
                mp.setData('phase', 'gameover');
            },
            restartMatch: (mp: MPType) => {
                mp.setData('matchNum', (mp.getData('matchNum') || 0) + 1);
                mp.setData('phase', 'playing');
                mp.setData('scores', {});
            },
            backToLobby: (mp: MPType) => {
                mp.setData('lobby_started', false);
                mp.setData('phase', 'playing');
            }
        },
        views: {
            v: () => null
        }
    };
}

function setupRoom(rule: GameRuleInterface, clientCount: number) {
    const hostStore = new GameStatsStore(new MemoryStatsBackend());
    const host = new GameObject(new LocalClientTransport(), null);
    host.setStatsStore(hostStore);

    let roomId = '';
    const clients: GameObject[] = [];
    const clientStores: GameStatsStore[] = [];

    host.host('synth', rule, (res: CreateRoomReturnPacketType) => {
        checkReturnMessage(res, 'roomId');
        roomId = res.roomId;

        for (let i = 0; i < clientCount; i++) {
            const cStore = new GameStatsStore(new MemoryStatsBackend());
            const client = new GameObject(new LocalClientTransport(), null);
            client.setStatsStore(cStore);
            client.join(roomId, (jres: GetRuleReturnPacketType) => {
                checkReturnMessage(jres, 'rule');
                client.setupRule(rule);
            });
            clients.push(client);
            clientStores.push(cStore);
        }
    });

    return { host, hostStore, clients, clientStores, roomId };
}

function makeRecord(overrides: Partial<GameRecord>): GameRecord {
    const base: GameRecord = {
        matchId: 'm-' + Math.random().toString(36).slice(2, 8),
        ruleName: 'splendor',
        gameName: 'Splendor',
        roomId: 'mp-111111',
        startedAt: 1700000000000,
        endedAt: 1700000900000,
        durationMs: 900000,
        mode: 'competitive',
        players: [
            { clientId: 'p1', name: 'Alice', icon: 2, accent: '#0074D9', position: 1, score: 17, scoreLabel: '17 pts', won: true },
            { clientId: 'p2', name: 'Bob', icon: 5, accent: '#FF4136', position: 2, score: 14, scoreLabel: '14 pts', won: false },
            { clientId: 'p3', name: 'Cara', icon: 8, accent: '#2ECC40', position: 3, score: 11, scoreLabel: '11 pts', won: false }
        ],
        resultSummary: 'Alice wins (17 pts)',
        recordedAt: 1700000900100,
        selfClientId: 'p1',
        wasHost: true
    };
    return { ...base, ...overrides };
}

// ---------------------------------------------------------------------------
// Type A: Unit tests
// ---------------------------------------------------------------------------

describe('Game stats (Type A: unit)', () => {

    describe('ranking & formatting helpers', () => {
        it('assigns standard competition ranks (1, 1, 3) on ties and respects tiebreakers', () => {
            const ranked = rankPlayersByScore([
                { clientId: 'a', score: 20, tiebreakers: [2] },
                { clientId: 'b', score: 20, tiebreakers: [5] },
                { clientId: 'c', score: 20, tiebreakers: [5] },
                { clientId: 'd', score: 12, tiebreakers: [9] }
            ], { scoreUnit: 'pts' });

            assert.deepEqual(ranked.map((r) => [r.clientId, r.position, r.won]), [
                ['b', 1, true],
                ['c', 1, true],
                ['a', 3, false],
                ['d', 4, false]
            ]);
            assert.equal(ranked[0].scoreLabel, '20 pts');
        });

        it('supports lowerIsBetter scoring (e.g. speed race)', () => {
            const ranked = rankPlayersByScore([
                { clientId: 'slow', score: 140 },
                { clientId: 'fast', score: 85 },
                { clientId: 'mid', score: 110 }
            ], { lowerIsBetter: true });

            assert.deepEqual(ranked.map((r) => [r.clientId, r.position, r.won]), [
                ['fast', 1, true],
                ['mid', 2, false],
                ['slow', 3, false]
            ]);
        });

        it('respects explicit rankTier (instant-win overrides score)', () => {
            const ranked = rankPlayersByScore([
                { clientId: 'morePts', score: 19, rankTier: 1 },
                { clientId: 'crownsWin', score: 11, rankTier: 0 }
            ]);
            assert.equal(ranked[0].clientId, 'crownsWin');
            assert.equal(ranked[0].position, 1);
            assert.equal(ranked[0].won, true);
            assert.equal(ranked[1].position, 2);
            assert.equal(ranked[1].won, false);
        });

        it('formats durations, ordinals, and display names cleanly', () => {
            assert.equal(formatDuration(0), '< 1m');
            assert.equal(formatDuration(45000), '45s');
            assert.equal(formatDuration(5 * 60000 + 12000), '5m 12s');
            assert.equal(formatDuration(22 * 60000 + 30000), '22m');
            assert.equal(formatDuration(75 * 60000), '1h 15m');
            assert.equal(ordinal(1), '1st');
            assert.equal(ordinal(2), '2nd');
            assert.equal(ordinal(3), '3rd');
            assert.equal(ordinal(4), '4th');
            assert.equal(ordinal(11), '11th');
            assert.equal(getGameDisplayName('splendorduel'), 'Splendor Duel');
            assert.equal(getGameDisplayName('schadenfreude-debug'), 'Seconds, Please!');
        });
    });

    describe('GameStatsStore & export/import', () => {
        it('stores records newest-first and upserts idempotently by matchId', async () => {
            const store = new GameStatsStore(new MemoryStatsBackend());
            await store.record(makeRecord({ matchId: 'm1', endedAt: 1000 }));
            await store.record(makeRecord({ matchId: 'm2', endedAt: 3000 }));
            await store.record(makeRecord({ matchId: 'm3', endedAt: 2000 }));

            assert.deepEqual((await store.list()).map((r) => r.matchId), ['m2', 'm3', 'm1']);

            // Updating m1 preserves selfClientId even if incoming update omits it
            await store.record(makeRecord({ matchId: 'm1', endedAt: 1500, selfClientId: null, resultSummary: 'Updated' }));
            const m1 = await store.get('m1');
            assert.equal(m1.resultSummary, 'Updated');
            assert.equal(m1.selfClientId, 'p1');
        });

        it('round-trips through .mpstats.json export and deduplicates on import', async () => {
            const store = new GameStatsStore(new MemoryStatsBackend());
            const r1 = makeRecord({ matchId: 'a', endedAt: 1000 });
            const r2 = makeRecord({ matchId: 'b', endedAt: 2000 });
            await store.record(r1);
            await store.record(r2);

            const exported = createStatsExport(await store.list(), 5000);
            assert.equal(exported.format, STATS_FILE_FORMAT);
            assert.equal(exported.version, STATS_FILE_VERSION);

            const parsed = parseStatsExport(JSON.stringify(exported));
            assert.equal(parsed.length, 2);

            const targetStore = new GameStatsStore(new MemoryStatsBackend());
            await targetStore.record(r1);
            const stats = await targetStore.importRecords(parsed);
            assert.equal(stats.added, 1);
            assert.equal(stats.skipped, 1);
            assert.equal((await targetStore.list()).length, 2);
        });

        it('rejects invalid export files', () => {
            assert.throws(() => parseStatsExport('not json'), /invalid JSON/);
            assert.throws(() => parseStatsExport('{"format":"other"}'), /not a Multiplayr stats export/);
            assert.throws(() => parseStatsExport(JSON.stringify({ format: STATS_FILE_FORMAT, version: 99, records: [] })), /newer version/);
        });
    });

    describe('computeStatsSummary analytics', () => {
        it('computes 1st/2nd/3rd placements, win rates, streaks, byDay, byGame, and player leaderboard', () => {
            const day1 = new Date(2026, 10, 10, 20, 0, 0).getTime();
            const day2 = new Date(2026, 10, 12, 21, 30, 0).getTime();

            const records: GameRecord[] = [
                // Match 1 (Day 1): Alice (self) 1st in Splendor
                makeRecord({
                    matchId: 'g1',
                    ruleName: 'splendor',
                    gameName: 'Splendor',
                    startedAt: day1 - 1200000,
                    endedAt: day1,
                    durationMs: 1200000,
                    selfClientId: 'a1',
                    players: [
                        { clientId: 'a1', name: 'Alice', position: 1, score: 16, won: true },
                        { clientId: 'b1', name: 'Bob', position: 2, score: 14, won: false },
                        { clientId: 'c1', name: 'Cara', position: 3, score: 10, won: false }
                    ]
                }),
                // Match 2 (Day 1, 40m later -> same session): Alice (self) 2nd in Jaipur
                makeRecord({
                    matchId: 'g2',
                    ruleName: 'jaipur',
                    gameName: 'Jaipur',
                    startedAt: day1 + 600000,
                    endedAt: day1 + 1800000,
                    durationMs: 1200000,
                    selfClientId: 'a2',
                    players: [
                        { clientId: 'b2', name: 'Bob', position: 1, score: 2, won: true },
                        { clientId: 'a2', name: 'Alice', position: 2, score: 1, won: false }
                    ]
                }),
                // Match 3 (Day 2): Alice (self) 3rd in Splendor
                makeRecord({
                    matchId: 'g3',
                    ruleName: 'splendor',
                    gameName: 'Splendor',
                    startedAt: day2 - 900000,
                    endedAt: day2,
                    durationMs: 900000,
                    selfClientId: 'a3',
                    players: [
                        { clientId: 'c3', name: 'Cara', position: 1, score: 18, won: true },
                        { clientId: 'b3', name: 'Bob', position: 2, score: 15, won: false },
                        { clientId: 'a3', name: 'Alice', position: 3, score: 12, won: false }
                    ]
                }),
                // Match 4 (Day 2, 20m later): Cooperative Hanabi win (Alice + Bob)
                makeRecord({
                    matchId: 'g4',
                    ruleName: 'hanabi',
                    gameName: 'Hanabi',
                    mode: 'cooperative',
                    outcome: 'win',
                    teamScore: 23,
                    teamScoreMax: 25,
                    startedAt: day2 + 600000,
                    endedAt: day2 + 1500000,
                    durationMs: 900000,
                    selfClientId: 'a4',
                    players: [
                        { clientId: 'a4', name: 'Alice', score: 23, won: true },
                        { clientId: 'b4', name: 'Bob', score: 23, won: true }
                    ]
                })
            ];

            const meStats = computeStatsSummary(records, { perspective: 'me' });
            assert.equal(meStats.overview.totalGames, 4);
            assert.equal(meStats.overview.uniqueGames, 3);
            assert.equal(meStats.overview.activeDays, 2);
            assert.equal(meStats.overview.totalDurationMs, 4200000);
            assert.equal(meStats.placements.first, 1);
            assert.equal(meStats.placements.second, 1);
            assert.equal(meStats.placements.third, 1);
            assert.equal(meStats.placements.fourthPlus, 0);
            assert.equal(meStats.placements.totalRanked, 3);
            assert.equal(meStats.placements.avgPosition, 2);
            assert.equal(meStats.outcomes.coopWins, 1);
            assert.equal(meStats.outcomes.totalWins, 2);
            assert.equal(meStats.outcomes.totalLosses, 2);
            assert.equal(meStats.outcomes.currentWinStreak, 1);
            assert.equal(meStats.sessions.length, 2, 'Two separate game-night sessions');
            assert.equal(meStats.byDay.length, 2);

            // Inspecting Bob by player name perspective
            const bobStats = computeStatsSummary(records, { perspective: { playerName: 'bob' } });
            assert.equal(bobStats.overview.totalGames, 4);
            assert.equal(bobStats.placements.first, 1);
            assert.equal(bobStats.placements.second, 2);
            assert.equal(bobStats.placements.third, 0);
            assert.equal(bobStats.outcomes.totalWins, 2);

            // Game breakdown filtered to Splendor
            const splendorOnly = computeStatsSummary(records, { perspective: 'me', ruleName: 'splendor' });
            assert.equal(splendorOnly.overview.totalGames, 2);
            assert.equal(splendorOnly.placements.first, 1);
            assert.equal(splendorOnly.placements.third, 1);
        });
    });
});

// ---------------------------------------------------------------------------
// Type B: Integration tests (GameObject + DXC propagation)
// ---------------------------------------------------------------------------

describe('Game stats propagation (Type B: integration)', () => {

    it('propagates end-game stats from host to all connected clients with device-local selfClientId', async () => {
        const rule = makeSyntheticRule(true);
        const { host, hostStore, clients, clientStores } = setupRoom(rule, 2);

        const hostId = host.getClientId();
        const c0Id = clients[0].getClientId();
        const c1Id = clients[1].getClientId();

        // Set lobby names
        (host as any).plugins['lobby'].getMPObject().setName('Alice');
        (clients[0] as any).plugins['lobby'].getMPObject().setName('Bob');
        (clients[1] as any).plugins['lobby'].getMPObject().setName('Cara');

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [hostId]: 42, [c0Id]: 55, [c1Id]: 30 });

        const hostRecords = await hostStore.list();
        const c0Records = await clientStores[0].list();
        const c1Records = await clientStores[1].list();

        assert.equal(hostRecords.length, 1);
        assert.equal(c0Records.length, 1);
        assert.equal(c1Records.length, 1);

        // All three devices recorded the exact same matchId
        assert.equal(c0Records[0].matchId, hostRecords[0].matchId);
        assert.equal(c1Records[0].matchId, hostRecords[0].matchId);

        // Device-local ownership metadata is accurate on every device
        assert.equal(hostRecords[0].wasHost, true);
        assert.equal(hostRecords[0].selfClientId, hostId);
        assert.equal(c0Records[0].wasHost, false);
        assert.equal(c0Records[0].selfClientId, c0Id);
        assert.equal(c1Records[0].wasHost, false);
        assert.equal(c1Records[0].selfClientId, c1Id);

        // Rankings & lobby names enriched properly
        const players = hostRecords[0].players;
        assert.deepEqual(players.map((p) => [p.name, p.position, p.score, p.won]), [
            ['Bob', 1, 55, true],
            ['Alice', 2, 42, false],
            ['Cara', 3, 30, false]
        ]);
        assert.ok(hostRecords[0].endedAt >= hostRecords[0].startedAt);
        assert.ok(hostRecords[0].durationMs >= 0);
    });

    it('sets selfClientId to null on a non-playing table host (hostAsPlayer: false)', async () => {
        const rule = makeSyntheticRule(false);
        const { host, hostStore, clients, clientStores } = setupRoom(rule, 2);

        const c0Id = clients[0].getClientId();
        const c1Id = clients[1].getClientId();

        (clients[0] as any).plugins['lobby'].getMPObject().setName('Bob');
        (clients[1] as any).plugins['lobby'].getMPObject().setName('Cara');

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [c0Id]: 10, [c1Id]: 25 });

        const hostRec = (await hostStore.list())[0];
        const c0Rec = (await clientStores[0].list())[0];
        const c1Rec = (await clientStores[1].list())[0];

        assert.equal(hostRec.wasHost, true);
        assert.equal(hostRec.selfClientId, null);
        assert.equal(c0Rec.selfClientId, c0Id);
        assert.equal(c1Rec.selfClientId, c1Id);
    });

    it('records separate matches on Play Again / rematch without double-recording', async () => {
        const rule = makeSyntheticRule(true);
        const { host, hostStore, clients, clientStores } = setupRoom(rule, 1);

        const hostId = host.getClientId();
        const c0Id = clients[0].getClientId();

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [hostId]: 20, [c0Id]: 10 });
        // Trigger an extra tick while still on game over (e.g. player renames) -> must NOT duplicate
        (host as any).plugins['lobby'].getMPObject().setName('Alice');
        assert.equal((await hostStore.list()).length, 1);

        // Rematch
        host.getMPObject().restartMatch();
        host.getMPObject().finishMatch({ [hostId]: 5, [c0Id]: 30 });

        const hostRecs = await hostStore.list();
        const c0Recs = await clientStores[0].list();
        assert.equal(hostRecs.length, 2);
        assert.equal(c0Recs.length, 2);
        assert.notEqual(hostRecs[0].matchId, hostRecs[1].matchId);
    });

    it('updates the same matchId when undoing from Game Over instead of creating a duplicate', async () => {
        const rule = makeSyntheticRule(true);
        const { host, hostStore, clients, clientStores } = setupRoom(rule, 1);

        const hostId = host.getClientId();
        const c0Id = clients[0].getClientId();

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [hostId]: 50, [c0Id]: 10 });

        const first = (await hostStore.list())[0];
        assert.equal(first.players[0].clientId, hostId);

        // Host undoes the final move and finishes with client winning instead
        assert.equal(host.undo(1), true);
        host.getMPObject().finishMatch({ [hostId]: 10, [c0Id]: 60 });

        const hostRecs = await hostStore.list();
        const c0Recs = await clientStores[0].list();
        assert.equal(hostRecs.length, 1, 'Should update in place, not create a duplicate');
        assert.equal(c0Recs.length, 1);
        assert.equal(hostRecs[0].matchId, first.matchId);
        assert.equal(hostRecs[0].players[0].clientId, c0Id);
        assert.equal(c0Recs[0].players[0].clientId, c0Id);
    });

    it('replays completed match results to a client that becomes ready after Game Over', async () => {
        const rule = makeSyntheticRule(true);
        const { host, clients, clientStores, roomId } = setupRoom(rule, 1);

        const hostId = host.getClientId();
        const c0Id = clients[0].getClientId();

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [hostId]: 15, [c0Id]: 25 });

        // Simulate a client that joins/reconnects after the game has already ended
        const lateStore = new GameStatsStore(new MemoryStatsBackend());
        const lateClient = new GameObject(new LocalClientTransport(), null);
        lateClient.setStatsStore(lateStore);
        lateClient.join(roomId, (jres: GetRuleReturnPacketType) => {
            checkReturnMessage(jres, 'rule');
            lateClient.setupRule(rule);
        });

        const lateRecs = await lateStore.list();
        const c0Recs = await clientStores[0].list();
        assert.equal(lateRecs.length, 1);
        assert.equal(lateRecs[0].matchId, c0Recs[0].matchId);
    });

    it('preserves match metadata across save/restore and does not double-record an already-finished game', async () => {
        const rule = makeSyntheticRule(true);
        const { host, hostStore, clients } = setupRoom(rule, 1);

        const hostId = host.getClientId();
        const c0Id = clients[0].getClientId();

        host.getMPObject().startMatch();
        host.getMPObject().finishMatch({ [hostId]: 25, [c0Id]: 15 });

        const saveFile = host.getSaveData();
        const originalRec = (await hostStore.list())[0];
        assert.equal(originalRec.players[0].clientId, hostId);

        // Restoring the finished save into a fresh host must NOT emit a duplicate match
        const { host: restoredHost, hostStore: restoredStore } = setupRoom(rule, 1);
        restoredHost.setState(JSON.stringify(saveFile.gameState), true);

        assert.equal((await restoredStore.list()).length, 0, 'Already-ended restored save should not re-record');
        assert.equal(restoredHost.getRecordedResults().length, 1, 'Session recordedResults are preserved for reconnecting clients');
        assert.equal(restoredHost.getRecordedResults()[0].matchId, originalRec.matchId);
    });

    it('extracts and propagates real results from Coup, Avalon, Hanabi, and Whitehall', async () => {
        // 1. Coup (competitive, hostAsPlayer: true)
        {
            const test = new GameRuleTest('coup', 1); // host + 1 client = 2 players
            const hostGo: GameObject = (test as any).hostGameObject;
            const c0Go: GameObject = (test as any).clientsGameObjects[0];
            const hStore = new GameStatsStore(new MemoryStatsBackend());
            const cStore = new GameStatsStore(new MemoryStatsBackend());
            hostGo.setStatsStore(hStore);
            c0Go.setStatsStore(cStore);

            const hostId = hostGo.getClientId();
            const p0 = test.getPlayerClientId(0);
            test.invokeHostMethod('startGame');
            const mp = hostGo.getMPObject();
            const engine = new CoupEngine([hostId, p0]);
            engine.start_game(0);
            const raw = engine.get_data();
            raw.players[hostId].coins = 7;
            raw.players[p0].cards = [
                { card: CoupCard.Duke, state: CoupCardState.Active },
                { card: CoupCard.Captain, state: CoupCardState.Challenged }
            ];
            const seeded = CoupEngine.from_data(raw);
            mp.setData('engine', seeded);
            test.invokeHostMethod('takeAction', CoupAction.Coup, p0);

            const hRec = (await hStore.list())[0];
            const cRec = (await cStore.list())[0];
            assert.ok(hRec && cRec);
            assert.equal(hRec.ruleName, 'coup');
            assert.equal(hRec.gameName, 'Coup');
            assert.equal(hRec.mode, 'competitive');
            assert.equal(hRec.selfClientId, hostId);
            assert.equal(cRec.selfClientId, p0);
            assert.equal(hRec.players.find((p) => p.clientId === hostId).position, 1);
            assert.equal(hRec.players.find((p) => p.clientId === p0).position, 2);
        }

        // 2. Avalon (team, hostAsPlayer: false)
        {
            const test = new GameRuleTest('avalon', 5);
            const hostGo: GameObject = (test as any).hostGameObject;
            const c0Go: GameObject = (test as any).clientsGameObjects[0];
            const hStore = new GameStatsStore(new MemoryStatsBackend());
            const cStore = new GameStatsStore(new MemoryStatsBackend());
            hostGo.setStatsStore(hStore);
            c0Go.setStatsStore(cStore);

            test.invokeHostMethod('startGame', { merlin: false, percival: false, morgana: false, mordred: false });
            const mp = hostGo.getMPObject();
            const p0 = test.getPlayerClientId(0);
            const p1 = test.getPlayerClientId(1);
            mp.setPlayerData(p0, 'character', AvalonCharacter.Merlin);
            mp.setPlayerData(p1, 'character', AvalonCharacter.Minion);
            for (let i = 2; i < 5; i++) {
                mp.setPlayerData(test.getPlayerClientId(i), 'character', AvalonCharacter.LoyalServant);
            }
            mp.setData('gameOutcome', AvalonGameOutcome.ArthurWin);
            mp.setData('state', AvalonGameState.GameOver);
            (hostGo as any).tick();

            const hRec = (await hStore.list())[0];
            const cRec = (await cStore.list())[0];
            assert.ok(hRec && cRec);
            assert.equal(hRec.mode, 'team');
            assert.equal(hRec.winningTeam, 'Good');
            assert.equal(hRec.players.find((p) => p.clientId === p0).won, true);
            assert.equal(hRec.players.find((p) => p.clientId === p1).won, false);
        }

        // 3. Hanabi (cooperative, hostAsPlayer: true)
        {
            const test = new GameRuleTest('hanabi', 1);
            const hostGo: GameObject = (test as any).hostGameObject;
            const c0Go: GameObject = (test as any).clientsGameObjects[0];
            const hStore = new GameStatsStore(new MemoryStatsBackend());
            const cStore = new GameStatsStore(new MemoryStatsBackend());
            hostGo.setStatsStore(hStore);
            c0Go.setStatsStore(cStore);

            const ids = [hostGo.getClientId(), c0Go.getClientId()];
            const gs = new HanabiGameState(ids);
            gs.start_game();
            const data = gs.get_data();
            data.phase = HanabiPhase.Over;
            data.result = 'deck';
            data.fireworks = { red: 5, yellow: 4, green: 5, blue: 4, white: 4 };
            const ended = HanabiGameState.from_data(data, ids);

            const mp = hostGo.getMPObject();
            mp.setData('lobby_started', true);
            mp.setData('gameState', ended);
            (hostGo as any).tick();

            const hRec = (await hStore.list())[0];
            const cRec = (await cStore.list())[0];
            assert.ok(hRec && cRec);
            assert.equal(hRec.mode, 'cooperative');
            assert.equal(hRec.outcome, 'win');
            assert.equal(hRec.teamScore, 22);
            assert.equal(hRec.teamScoreMax, 25);
            assert.equal(hRec.selfClientId, hostGo.getClientId());
            assert.equal(cRec.selfClientId, c0Go.getClientId());
        }

        // 4. Whitehall (asymmetric team, hostAsPlayer: true)
        {
            const test = new GameRuleTest('whitehall', 2);
            const hostGo: GameObject = (test as any).hostGameObject;
            const c0Go: GameObject = (test as any).clientsGameObjects[0];
            const hStore = new GameStatsStore(new MemoryStatsBackend());
            const cStore = new GameStatsStore(new MemoryStatsBackend());
            hostGo.setStatsStore(hStore);
            c0Go.setStatsStore(cStore);

            const ids = [hostGo.getClientId(), c0Go.getClientId(), test.getPlayerClientId(1)];
            const gs = new WhitehallGameState(ids, undefined, ids[0]);
            const data = gs.get_data();
            data.phase = WhitehallPhase.GameOver;
            data.winner = 'investigators';
            data.winReason = 'arrested';
            const ended = WhitehallGameState.from_data(data, ids);

            const mp = hostGo.getMPObject();
            mp.setData('lobby_started', true);
            mp.setData('gameState', ended);
            (hostGo as any).tick();

            const hRec = (await hStore.list())[0];
            const cRec = (await cStore.list())[0];
            assert.ok(hRec && cRec);
            assert.equal(hRec.mode, 'team');
            assert.equal(hRec.winningTeam, 'Investigators');
            assert.equal(hRec.players.find((p) => p.clientId === ids[0]).won, false);
            assert.equal(hRec.players.find((p) => p.clientId === ids[1]).won, true);
        }
    });
});
