/**
 * minesweeperflags.tsx — Minesweeper Flags game rule definition (2-player duel).
 *
 * Composes the `lobby` and `gameshell` plugins, resolves player identities with
 * `lobbyPeople`, and pushes freshly copied per-viewer projections on each tick.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './minesweeperflags.scss';

import {
    GameRuleInterface,
    MPType
} from '../../common/interfaces';
import { buildCompetitiveReport } from '../../client/lib/gamestats';

import {
    BOARD_PRESETS,
    BoardPreset,
    MinesweeperFlagsGameStatus
} from './minesweeper';
import {
    getGameState,
    MinesweeperBackToLobby,
    MinesweeperMakeMove,
    MinesweeperRestartGame,
    MinesweeperSetBombEnabled,
    MinesweeperSetPreset,
    MinesweeperStartGame,
    MinesweeperUseBomb
} from './MinesweeperMethods';
import {
    MinesweeperClientLobby,
    MinesweeperHostLobby,
    MinesweeperMainPage
} from './views/MinesweeperViews';

export const MinesweeperFlagsRule: GameRuleInterface = {
    name: 'minesweeperflags',
    hostAsPlayer: true,
    plugins: {
        'lobby': Lobby,
        'gameshell': Shell
    },
    globalData: {
        gamestate: null,
        preset: BoardPreset.Classic,
        bombEnabled: false
    },
    playerData: {},

    onDataChange: (mp: MPType) => {
        const preset = (mp.getData('preset') as BoardPreset) || BoardPreset.Classic;
        const bombEnabled = !!mp.getData('bombEnabled');

        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach((cid: string) => ids.push(cid));
            ids.forEach((cid) => {
                mp.setViewProps(cid, 'preset', preset);
                mp.setViewProps(cid, 'bombEnabled', bombEnabled);
                mp.setViewProps(cid, 'playerCount', ids.length);
            });
            mp.setView(mp.hostId, 'host-lobby');
            mp.playersForEach((cid: string) => mp.setView(cid, 'client-lobby'));
            return true;
        };

        const state = getGameState(mp);
        const started = !!mp.getData('lobby_started');

        // Support legacy injected states (e.g. test_minesweeper_ai) where gamestate is present even if lobby_started wasn't set
        if (!started && !state) {
            return showLobby();
        }
        if (!state) {
            return showLobby();
        }

        // Backfill real clientIds for legacy serialized states with placeholder ['p0', 'p1']
        let playerIds = state.get_player_ids();
        if (playerIds[0] === 'p0' && playerIds[1] === 'p1') {
            let otherId: string | null = null;
            mp.playersForEach((cid: string) => {
                if (!otherId) otherId = cid;
            });
            if (otherId) {
                playerIds = [mp.hostId, otherId];
            }
        }

        const people = lobbyPeople(mp, playerIds);

        const pushTo = (clientId: string) => {
            const view = state.view_for(clientId);
            if (view.playerIds[0] === 'p0' && playerIds[0] !== 'p0') {
                view.playerIds = [playerIds[0], playerIds[1]];
                view.myIndex = playerIds.indexOf(clientId);
                view.currentPlayerId = view.turn >= 0 ? playerIds[view.turn] : null;
                view.winnerId = view.winner >= 0 ? playerIds[view.winner] : null;
            }
            const peopleCopy: typeof people = {};
            Object.keys(people).forEach((k) => { peopleCopy[k] = { ...people[k] }; });

            mp.setViewProps(clientId, 'game', view);
            mp.setViewProps(clientId, 'people', peopleCopy);
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);

            // Compact legacy-compatible top-level props for AI clients (MinesweeperflagsAI / AIBasic)
            mp.setViewProps(clientId, 'player', view.myIndex);
            mp.setViewProps(clientId, 'turn', view.turn);
            mp.setViewProps(clientId, 'winner', view.winner);
            mp.setViewProps(clientId, 'scores', [...view.scores]);
            mp.setViewProps(clientId, 'mines', view.mines);
            mp.setViewProps(clientId, 'board', view.board);
        };

        pushTo(mp.hostId);
        mp.playersForEach(pushTo);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((cid: string) => mp.setView(cid, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        const state = getGameState(mp);
        if (!state || state.get_status() !== MinesweeperFlagsGameStatus.Gameover) {
            return null;
        }
        let playerIds = state.get_player_ids();
        if (playerIds[0] === 'p0' && playerIds[1] === 'p1') {
            let otherId: string | null = null;
            mp.playersForEach((cid: string) => {
                if (!otherId) otherId = cid;
            });
            if (!otherId) return null;
            playerIds = [mp.hostId, otherId];
        }

        const winner = state.get_winner_index();
        const stats = state.get_stats();
        const spec = BOARD_PRESETS[state.get_preset()] || BOARD_PRESETS[BoardPreset.Classic];
        const s0 = state.get_score(0);
        const s1 = state.get_score(1);
        const high = Math.max(s0, s1);
        const low = Math.min(s0, s1);
        const bestStreak = Math.max(stats[0].bestStreak, stats[1].bestStreak);
        const totalTurns = stats[0].turnsTaken + stats[1].turnsTaken;

        return buildCompetitiveReport(
            playerIds.map((cid, idx) => ({
                clientId: cid,
                score: state.get_score(idx),
                tiebreakers: [stats[idx].bestStreak, stats[idx].blindHits],
                rankTier: idx === winner ? 0 : 1,
                won: idx === winner
            })),
            {
                scoreUnit: 'flags',
                matchKey: state.get_game_id(),
                resultSummary: `${high}–${low} flags (${spec.name} ${spec.width}×${spec.height})`,
                details: `${state.get_mines()} mines · ${totalTurns} turns · Best streak ${bestStreak}×`
            }
        );
    },

    methods: {
        'startGame': MinesweeperStartGame,
        'setPreset': MinesweeperSetPreset,
        'setBombEnabled': MinesweeperSetBombEnabled,
        'make_move': MinesweeperMakeMove,
        'makeMove': MinesweeperMakeMove,
        'useBomb': MinesweeperUseBomb,
        'new_game': MinesweeperRestartGame,
        'restartGame': MinesweeperRestartGame,
        'backToLobby': MinesweeperBackToLobby
    },

    views: {
        'host-lobby': MinesweeperHostLobby,
        'client-lobby': MinesweeperClientLobby,
        'mainpage': MinesweeperMainPage
    }
};

export default MinesweeperFlagsRule;
