import {
    BoardEl,
    BoardPreset,
    cellCoord,
    computeSafeAssist,
    MinesweeperBoard,
    MinesweeperFlagsGameState,
    MinesweeperFlagsGameStatus
} from '../../rules/minesweeperflags/minesweeper';
import * as assert from 'assert';

describe('minesweeper_gamestate', () => {
    describe('minesweeper_board basic', () => {
        const state = new MinesweeperFlagsGameState(
            MinesweeperBoard.from_mines_board(
                [[false, false],
                 [false, false],
                 [true, false]]));

        const turn = state.get_turn();

        it('score is initially zero', () => {
            assert.strictEqual(state.get_score(0), 0);
            assert.strictEqual(state.get_score(1), 0);
        });

        it('open non-mine - turn changes', () => {
            assert.strictEqual(state.move(0, 0), false);
            assert.strictEqual(turn, 1 - state.get_turn());
        });

        it('non-mine tile reveal', () => {
            assert.strictEqual(state.is_revealed(0, 0), turn + 1);
            assert.strictEqual(state.is_revealed(0, 1), turn + 1);
            assert.strictEqual(state.is_revealed(1, 0), turn + 1);
            assert.strictEqual(state.is_revealed(1, 1), turn + 1);
            assert.strictEqual(state.is_revealed(2, 1), 0);
            assert.strictEqual(state.is_revealed(2, 0), 0);
        });
    });

    describe('minesweeper_board basic 2', () => {
        const state = new MinesweeperFlagsGameState(
            MinesweeperBoard.from_mines_board(
                [[false, false],
                 [false, false],
                 [true, false]]));

        const turn = state.get_turn();

        it('open mine adjacent', () => {
            assert.strictEqual(state.move(1, 1), false);
            assert.strictEqual(turn, 1 - state.get_turn());
        });

        it('non-mine tile reveal', () => {
            assert.strictEqual(state.is_revealed(0, 0), 0);
            assert.strictEqual(state.is_revealed(0, 1), 0);
            assert.strictEqual(state.is_revealed(1, 0), 0);
            assert.strictEqual(state.is_revealed(1, 1), turn + 1);
            assert.strictEqual(state.is_revealed(2, 1), 0);
            assert.strictEqual(state.is_revealed(2, 0), 0);
        });
    });

    describe('minesweeper_board basic 3 - open mine', () => {
        const state = new MinesweeperFlagsGameState(
            MinesweeperBoard.from_mines_board(
                [[false, false],
                 [false, false],
                 [true, false]]));
        const turn = state.get_turn();
        it('open mine - turn doesn\'t change', () => {
            assert.strictEqual(state.move(2, 0), true);
            assert.strictEqual(turn, state.get_turn());
        });

        it('game is over', () => {
            assert.strictEqual(state.get_score(turn), 1);
            assert.strictEqual(state.get_score(1 - turn), 0);
            assert.strictEqual(state.get_status(), MinesweeperFlagsGameStatus.Gameover);
        });

        it('mine tile reveal', () => {
            assert.strictEqual(state.is_revealed(0, 0), 0);
            assert.strictEqual(state.is_revealed(0, 1), 0);
            assert.strictEqual(state.is_revealed(1, 0), 0);
            assert.strictEqual(state.is_revealed(1, 1), 0);
            assert.strictEqual(state.is_revealed(2, 0), turn + 1);
            assert.strictEqual(state.is_revealed(2, 1), 0);
        });
    });

    describe('stats, streaks, lead changes, and view projection', () => {
        it('tracks streaks, blind hits, cascades, lead changes, and reveals unfound mines only at gameover', () => {
            // 4x4 board with 5 mines (target = 3)
            const board = MinesweeperBoard.from_mines_board([
                [false, false, false, true],
                [false, false, false, true],
                [true,  false, false, false],
                [true,  false, false, true]
            ]);
            const state = new MinesweeperFlagsGameState(board, {
                playerIds: ['alice', 'bob'],
                preset: BoardPreset.Compact,
                startingTurn: 0
            });

            // Before any reveal, view_for hides all mines
            const v0 = state.view_for('alice');
            assert.strictEqual(v0.unfoundMines.length, 0);
            assert.strictEqual(v0.board[0][3].el, BoardEl.Unknown);
            assert.strictEqual(v0.targetScore, 3);
            assert.strictEqual(cellCoord(0, 3), 'D1');

            // Alice hits a blind mine at (0,3) -> 1-0, keeps turn
            assert.strictEqual(state.move(0, 3), true);
            assert.strictEqual(state.get_turn(), 0);
            assert.strictEqual(state.get_stats()[0].blindHits, 1);
            assert.strictEqual(state.get_stats()[0].bestStreak, 1);

            // Alice opens safe zero tile at (0,0) -> cascade, turn passes to Bob
            assert.strictEqual(state.move(0, 0), false);
            assert.strictEqual(state.get_turn(), 1);
            assert.strictEqual(state.get_stats()[0].cascades, 1);
            assert.strictEqual(state.get_stats()[0].currentStreak, 0);
            assert.ok(state.get_stats()[0].cellsOpened >= 2);

            // Bob chains 2 mines: (2,0) adjacent to revealed clue -> not blind, then (3,0) -> 1-2 (lead change!)
            assert.strictEqual(state.move(2, 0), true);
            assert.strictEqual(state.move(3, 0), true);
            assert.strictEqual(state.get_lead_changes(), 1);
            assert.strictEqual(state.get_stats()[1].bestStreak, 2);

            // Still playing: unfound mines not leaked
            const midView = state.view_for('bob');
            assert.strictEqual(midView.unfoundMines.length, 0);
            // Mutating view does not mutate engine
            midView.scores[1] = 999;
            assert.strictEqual(state.get_score(1), 2);

            // Bob finds 3rd mine at (3,3) -> Game Over!
            assert.strictEqual(state.move(3, 3), true);
            assert.strictEqual(state.get_status(), MinesweeperFlagsGameStatus.Gameover);
            assert.strictEqual(state.get_winner_index(), 1);
            assert.strictEqual(state.get_winner_id(), 'bob');
            assert.strictEqual(state.get_stats()[1].bestStreak, 3);

            // At Game Over, remaining unfound mine (1,3) is exposed in unfoundMines
            const endView = state.view_for('alice');
            assert.deepStrictEqual(endView.unfoundMines, [[1, 3]]);
            assert.strictEqual(endView.scoreHistory.length, 6);
            assert.ok(endView.endedAt !== null);
        });

        it('rehydrates cleanly via from_object including legacy saves', () => {
            const board = MinesweeperBoard.from_mines_board([
                [false, false, false, true],
                [false, false, false, false],
                [false, true,  false, false],
                [false, false, false, true]
            ]);
            const state = new MinesweeperFlagsGameState(board, {
                playerIds: ['pA', 'pB'],
                bombEnabled: true,
                startingTurn: 0
            });
            state.move(0, 3);
            const json = JSON.parse(JSON.stringify(state));
            const restored = MinesweeperFlagsGameState.from_object(json);
            assert.strictEqual(restored.get_score(0), 1);
            assert.strictEqual(restored.get_game_id(), state.get_game_id());
            assert.strictEqual(restored.is_bomb_enabled(), true);
            assert.deepStrictEqual(restored.get_player_ids(), ['pA', 'pB']);
            assert.strictEqual(restored.get_last_move()!.row, 0);

            // Legacy snapshot missing new fields
            delete json.stats;
            delete json.scoreHistory;
            delete json.playerIds;
            delete json.gameId;
            const legacy = MinesweeperFlagsGameState.from_object(json);
            assert.strictEqual(legacy.get_score(0), 1);
            assert.strictEqual(legacy.get_stats()[0].flagsFound, 1);
        });
    });

    describe('5x5 trailing bomb rules & edge clamping', () => {
        it('rejects bomb when disabled or when not trailing, and works near corners when trailing', () => {
            const board = MinesweeperBoard.from_mines_board([
                [true,  false, false, false, false],
                [false, false, false, false, false],
                [false, false, false, false, false],
                [false, false, false, true,  false],
                [false, false, false, false, true]
            ]);

            const disabled = new MinesweeperFlagsGameState(board, { startingTurn: 0, bombEnabled: false });
            assert.throws(() => disabled.bomb(0, 0), /not enabled/);

            const state = new MinesweeperFlagsGameState(board, {
                playerIds: ['alice', 'bob'],
                startingTurn: 0,
                bombEnabled: true
            });

            // Tied 0-0 -> cannot use bomb
            assert.strictEqual(state.can_use_bomb(0), false);
            assert.throws(() => state.bomb(0, 0), /Cannot use bomb now/);

            // Alice scores 1 at (0,0), then opens safe (0,1) to pass turn to Bob (now trailing 0-1)
            state.move(0, 0);
            state.move(0, 1);
            assert.strictEqual(state.get_turn(), 1);
            assert.strictEqual(state.can_use_bomb(1), true);

            // Bob drops 5x5 bomb on corner (4,4) -> hits (3,3) and (4,4) -> 2 flags = majority of 3 -> Bob wins!
            state.bomb(4, 4);
            assert.strictEqual(state.get_bombs_left(1), 0);
            assert.strictEqual(state.get_score(1), 2);
            assert.strictEqual(state.get_status(), MinesweeperFlagsGameStatus.Gameover);
            assert.strictEqual(state.get_winner_index(), 1);
            assert.strictEqual(state.get_stats()[1].bombUsed, true);
            assert.strictEqual(state.get_stats()[1].bombMinesFound, 2);
        });
    });

    describe('safe-tile assist helper', () => {
        it('marks hidden neighbors of satisfied clue numbers as known safe', () => {
            const board = MinesweeperBoard.from_mines_board([
                [true,  false, false, false],
                [false, false, false, false],
                [false, false, false, false],
                [false, false, false, false]
            ]);
            const state = new MinesweeperFlagsGameState(board, { startingTurn: 0 });
            // Reveal clue (0,1) which has value 1, then reveal mine (0,0) -> wait: 1 mine total ends game, so use 3 mines
            const board3 = MinesweeperBoard.from_mines_board([
                [true,  false, false, false],
                [false, false, false, false],
                [false, false, true,  false],
                [false, false, false, true]
            ]);
            const s3 = new MinesweeperFlagsGameState(board3, { startingTurn: 0 });
            s3.move(0, 1); // safe '1', turn -> 1
            s3.move(0, 0); // mine! now (0,1) has 1/1 mines satisfied
            const view = s3.view_for('p0');
            const safe = computeSafeAssist(view.board);
            assert.strictEqual(safe[1][0], true);
            assert.strictEqual(safe[1][1], true);
            assert.strictEqual(safe[1][2], true);
            assert.strictEqual(safe[0][2], true);
            assert.strictEqual(safe[3][3], false);
        });
    });
});
