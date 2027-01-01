import * as assert from 'assert';
import * as React from 'react';
import * as ReactDOMServer from 'react-dom/server';
import { GameRuleTest } from '../GameRuleTest';
import {
    BoardEl,
    BoardPreset,
    MinesweeperBoard,
    MinesweeperFlagsGameState,
    MinesweeperFlagsGameStatus
} from '../../rules/minesweeperflags/minesweeper';
import { MinesweeperFlagsRule } from '../../rules/minesweeperflags/minesweeperflags';
import {
    MinesweeperClientLobby,
    MinesweeperHostLobby,
    MinesweeperMainPage
} from '../../rules/minesweeperflags/views/MinesweeperViews';

describe('Minesweeper Flags Integration (Type B)', () => {
    const viewProps = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid];
    const currentView = (test: GameRuleTest, pid: string) => (test as any).hostGameObject.reactProps[pid].__view;
    const hostIdOf = (test: GameRuleTest) => (test as any).hostGameObject.getClientId() as string;
    const hostMpOf = (test: GameRuleTest) => (test as any).hostGameObject.getMPObject();

    it('refuses to start without 2 players', () => {
        const solo = new GameRuleTest('minesweeperflags', 0);
        assert.throws(() => solo.invokeHostMethod('startGame'));
    });

    it('runs lobby configuration, match play, privacy checks, post-game stats report, rematch, and backToLobby', () => {
        // 1 non-host client + hostAsPlayer: true => 2 players total
        const test = new GameRuleTest('minesweeperflags', 1);
        const hostId = hostIdOf(test);
        const clientId = test.getPlayerClientId(0);

        // Starts in lobby
        assert.strictEqual(currentView(test, hostId), 'host-lobby');
        assert.strictEqual(currentView(test, clientId), 'client-lobby');

        // Host can select Compact preset and enable 5x5 bomb
        test.invokeHostMethod('setPreset', BoardPreset.Compact);
        test.invokeHostMethod('setBombEnabled', true);
        assert.strictEqual(test.getHostData('preset'), BoardPreset.Compact);
        assert.strictEqual(test.getHostData('bombEnabled'), true);

        // Non-host cannot change preset or start game
        assert.throws(() => test.invokeClientMethod(0, 'setPreset', BoardPreset.Grand));
        assert.throws(() => test.invokeClientMethod(0, 'startGame'));

        // Host starts the game
        test.invokeHostMethod('startGame');
        assert.strictEqual(currentView(test, hostId), 'mainpage');
        assert.strictEqual(currentView(test, clientId), 'mainpage');

        const hostProps = viewProps(test, hostId);
        const clientProps = viewProps(test, clientId);
        assert.strictEqual(hostProps.game.width, 10);
        assert.strictEqual(hostProps.game.height, 10);
        assert.strictEqual(hostProps.game.mines, 21);
        assert.strictEqual(hostProps.game.targetScore, 11);
        assert.strictEqual(hostProps.game.bombEnabled, true);
        assert.strictEqual(hostProps.game.unfoundMines.length, 0);
        assert.strictEqual(clientProps.game.unfoundMines.length, 0);
        assert.ok(hostProps.people[hostId]);
        assert.ok(hostProps.people[clientId]);

        const firstGameId = hostProps.game.gameId;

        // Inject a deterministic small 4x4 board (3 mines, target = 2) to test full match to Gameover + getGameResult
        const detBoard = MinesweeperBoard.from_mines_board([
            [true,  false, false, false],
            [false, false, false, false],
            [false, true,  false, false],
            [false, false, false, true]
        ]);
        const detState = new MinesweeperFlagsGameState(detBoard, {
            playerIds: [hostId, clientId],
            preset: BoardPreset.Compact,
            bombEnabled: true,
            startingTurn: 0,
            gameId: 'mf-det-1'
        });
        const mp = hostMpOf(test);
        mp.setData('gamestate', detState);

        // Wrong player cannot move
        assert.throws(() => test.invokeClientMethod(0, 'make_move', 0, 0));

        // Host opens safe tile (0,1) -> turn passes to client
        test.invokeHostMethod('make_move', 0, 1);
        assert.strictEqual(viewProps(test, hostId).game.turn, 1);

        // Client chains 2 mines: (0,0) and (2,1) -> wins 2-0!
        test.invokeClientMethod(0, 'make_move', 0, 0);
        assert.strictEqual(viewProps(test, clientId).game.scores[1], 1);
        assert.strictEqual(viewProps(test, clientId).game.status, MinesweeperFlagsGameStatus.Playing);

        test.invokeClientMethod(0, 'make_move', 2, 1);
        const endHostProps = viewProps(test, hostId);
        assert.strictEqual(endHostProps.game.status, MinesweeperFlagsGameStatus.Gameover);
        assert.strictEqual(endHostProps.game.winnerId, clientId);
        assert.deepStrictEqual(endHostProps.game.unfoundMines, [[3, 3]]);
        assert.strictEqual(endHostProps.game.stats[1].bestStreak, 2);

        // Verify getGameResult produces a valid competitive stats report
        const report = MinesweeperFlagsRule.getGameResult!(mp);
        assert.ok(report, 'getGameResult should return report on Gameover');
        assert.strictEqual(report!.mode, 'competitive');
        assert.strictEqual(report!.matchKey, 'mf-det-1');
        assert.strictEqual(report!.players[0].clientId, clientId);
        assert.strictEqual(report!.players[0].position, 1);
        assert.strictEqual(report!.players[0].score, 2);
        assert.strictEqual(report!.players[0].scoreLabel, '2 flags');
        assert.strictEqual(report!.players[1].clientId, hostId);
        assert.strictEqual(report!.players[1].position, 2);

        // Host restarts game -> new gameId, fresh scores, no unfoundMines leaked
        test.invokeHostMethod('restartGame');
        const rematchProps = viewProps(test, hostId);
        assert.notStrictEqual(rematchProps.game.gameId, 'mf-det-1');
        assert.notStrictEqual(rematchProps.game.gameId, firstGameId);
        assert.strictEqual(rematchProps.game.status, MinesweeperFlagsGameStatus.Playing);
        assert.deepStrictEqual(rematchProps.game.scores, [0, 0]);
        assert.strictEqual(rematchProps.game.board[0][0].el, BoardEl.Unknown);
        assert.strictEqual(MinesweeperFlagsRule.getGameResult!(mp), null);

        // Back to lobby
        test.invokeHostMethod('backToLobby');
        assert.strictEqual(currentView(test, hostId), 'host-lobby');
        assert.strictEqual(currentView(test, clientId), 'client-lobby');
    });

    it('renders lobby, active minefield, rules, log, settings, and post-game stats cleanly', () => {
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
            p1: { id: 'p1', name: 'Bob', accent: '#FF4136', icon: 2 }
        };
        const board = MinesweeperBoard.from_mines_board([
            [true,  false, false, false],
            [false, false, false, false],
            [false, true,  false, false],
            [false, false, false, true]
        ]);
        const state = new MinesweeperFlagsGameState(board, {
            playerIds: ['p0', 'p1'],
            preset: BoardPreset.Compact,
            bombEnabled: true,
            startingTurn: 0
        });

        const hostLobbyHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(MinesweeperHostLobby, { MP: fakeMP, preset: BoardPreset.Classic, bombEnabled: false, playerCount: 2 })
        );
        const clientLobbyHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(MinesweeperClientLobby, { MP: fakeMP, preset: BoardPreset.Compact, bombEnabled: true, playerCount: 2 })
        );
        const playingHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(MinesweeperMainPage, { MP: fakeMP, game: state.view_for('p0'), people, myId: 'p0', isHost: true })
        );

        assert.ok(hostLobbyHtml.includes('mf-hero-grid'));
        assert.ok(clientLobbyHtml.includes('Board size'));
        assert.ok(playingHtml.includes('mf-grid'));
        assert.ok(!playingHtml.includes('mf-cell is-mine'), 'Unfound mines must not render during play');

        // Play to Game Over
        state.move(0, 1);
        state.move(0, 0);
        state.move(2, 1);
        const overHtml = ReactDOMServer.renderToStaticMarkup(
            React.createElement(MinesweeperMainPage, { MP: fakeMP, game: state.view_for('p0'), people, myId: 'p0', isHost: true })
        );
        assert.ok(overHtml.includes('mf-victory-banner'));
        assert.ok(overHtml.includes('mf-sparkline'));
        assert.ok(overHtml.includes('mf-stats-table'));
        assert.ok(overHtml.includes('mf-cell is-flag'));
        assert.ok(overHtml.includes('mf-cell is-mine'), 'Unfound mines should render on post-game reveal');
    });
});
