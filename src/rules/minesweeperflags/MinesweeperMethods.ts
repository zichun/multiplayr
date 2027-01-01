/**
 * MinesweeperMethods.ts — Host-executed RPC methods for Minesweeper Flags.
 */

import { MPType } from '../../common/interfaces';
import {
    BOARD_PRESETS,
    BoardPreset,
    MinesweeperBoard,
    MinesweeperFlagsGameState
} from './minesweeper';

export function getGameState(mp: MPType): MinesweeperFlagsGameState | null {
    let state = mp.getData('gamestate');
    if (!state) return null;
    if (typeof state.view_for !== 'function') {
        state = MinesweeperFlagsGameState.from_object(state);
        mp.setData('gamestate', state);
    }
    return state as MinesweeperFlagsGameState;
}

function collectPlayers(mp: MPType): string[] {
    if (mp.getPlayers) {
        return mp.getPlayers();
    }
    const ids = [mp.hostId];
    mp.playersForEach((cid: string) => ids.push(cid));
    return ids;
}

function requireHost(mp: MPType, clientId: string, action: string) {
    if (clientId !== mp.hostId) {
        throw new Error(`Only the host can ${action}`);
    }
}

function createFreshMatch(mp: MPType) {
    const players = collectPlayers(mp);
    if (players.length !== 2) {
        throw new Error('Minesweeper Flags requires exactly 2 players.');
    }
    const presetKey = (mp.getData('preset') as BoardPreset) || BoardPreset.Classic;
    const spec = BOARD_PRESETS[presetKey] || BOARD_PRESETS[BoardPreset.Classic];
    const bombEnabled = !!mp.getData('bombEnabled');

    const board = MinesweeperBoard.from_parameters(spec.width, spec.height, spec.mines);
    const state = new MinesweeperFlagsGameState(board, {
        playerIds: [players[0], players[1]],
        preset: spec.id,
        bombEnabled
    });
    mp.setData('gamestate', state);
}

export function MinesweeperStartGame(mp: MPType, clientId: string) {
    requireHost(mp, clientId, 'start the game');
    createFreshMatch(mp);
    mp.setData('lobby_started', true);
}

export function MinesweeperSetPreset(mp: MPType, clientId: string, preset: BoardPreset) {
    requireHost(mp, clientId, 'change the board size');
    if (!BOARD_PRESETS[preset]) {
        throw new Error('Unknown board preset');
    }
    mp.setData('preset', preset);
}

export function MinesweeperSetBombEnabled(mp: MPType, clientId: string, enabled: boolean) {
    requireHost(mp, clientId, 'change bomb rules');
    mp.setData('bombEnabled', !!enabled);
}

export function MinesweeperMakeMove(mp: MPType, clientId: string, row: number, col: number) {
    const state = getGameState(mp);
    if (!state) {
        throw new Error('Game has not started');
    }
    const turn = state.get_turn();
    const playerIds = state.get_player_ids();
    // Support legacy saved states where playerIds defaulted to ['p0', 'p1']
    const expectedId = (playerIds[0] === 'p0' && playerIds[1] === 'p1')
        ? (turn === 0 ? mp.hostId : null)
        : playerIds[turn];

    if (expectedId !== null) {
        if (clientId !== expectedId) {
            throw new Error('Move by invalid player');
        }
    } else if (turn === 1 && clientId === mp.hostId) {
        throw new Error('Move by invalid player');
    }

    state.move(row, col);
    mp.setData('gamestate', state);
}

export function MinesweeperUseBomb(mp: MPType, clientId: string, row: number, col: number) {
    const state = getGameState(mp);
    if (!state) {
        throw new Error('Game has not started');
    }
    const turn = state.get_turn();
    const playerIds = state.get_player_ids();
    if (playerIds[turn] !== clientId) {
        throw new Error('Move by invalid player');
    }
    state.bomb(row, col);
    mp.setData('gamestate', state);
}

export function MinesweeperRestartGame(mp: MPType, clientId: string) {
    requireHost(mp, clientId, 'start a new game');
    createFreshMatch(mp);
    mp.setData('lobby_started', true);
}

export function MinesweeperBackToLobby(mp: MPType, clientId: string) {
    requireHost(mp, clientId, 'return to the lobby');
    mp.setData('gamestate', null);
    mp.setData('lobby_started', false);
}
