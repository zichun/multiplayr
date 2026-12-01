/**
 * HanabiMethods.ts - Host-executed RPC methods for Hanabi.
 * Each method rehydrates the pure GameState, mutates it, and persists it back.
 */

import { MPType } from '../../common/interfaces';
import { HanabiGameState, GameStateData, Clue, Variant } from './HanabiGameState';

export const getGameState = (mp: MPType): HanabiGameState => {
    let raw = mp.getData('gameState');
    if (!raw) {
        throw new Error('Game state not found');
    }
    if (typeof raw.get_data !== 'function') {
        raw = HanabiGameState.from_data(raw.data as GameStateData, raw.playerIds as string[]);
        mp.setData('gameState', raw);
    }
    return raw;
};

const sync = (mp: MPType, gameState: HanabiGameState) => {
    mp.setData('gameState', gameState);
};

const collectPlayers = (mp: MPType): string[] => {
    if (mp.getPlayers) {
        return mp.getPlayers();
    }
    const players = [mp.hostId];
    mp.playersForEach((clientId) => players.push(clientId));
    return players;
};

const act = (mp: MPType, fn: (g: HanabiGameState) => void) => {
    const g = getGameState(mp);
    fn(g);
    sync(mp, g);
};

const requireHost = (mp: MPType, clientId: string, what: string) => {
    if (clientId !== mp.hostId) {
        throw new Error(`Only the host can ${what}`);
    }
};

const newGame = (mp: MPType) => {
    const players = collectPlayers(mp);
    if (players.length < 2 || players.length > 5) {
        throw new Error('Hanabi requires 2 to 5 players.');
    }
    const variant = (mp.getData('variant') as Variant) || Variant.Classic;
    const gameState = new HanabiGameState(players, variant);
    gameState.start_game();
    sync(mp, gameState);
};

export const HanabiStartGame = (mp: MPType) => {
    newGame(mp);
    mp.setData('lobby_started', true);
};

export const HanabiSetVariant = (mp: MPType, clientId: string, variant: Variant) => {
    requireHost(mp, clientId, 'change the variant');
    if (Object.values(Variant).indexOf(variant) === -1) {
        throw new Error('Unknown variant');
    }
    mp.setData('variant', variant);
};

export const HanabiGiveClue = (mp: MPType, clientId: string, targetId: string, clue: Clue) =>
    act(mp, g => g.give_clue(clientId, targetId, clue));

export const HanabiPlayCard = (mp: MPType, clientId: string, cardId: number) =>
    act(mp, g => g.play_card(clientId, cardId));

export const HanabiDiscardCard = (mp: MPType, clientId: string, cardId: number) =>
    act(mp, g => g.discard_card(clientId, cardId));

export const HanabiMoveCard = (mp: MPType, clientId: string, cardId: number, toSlot: number) =>
    act(mp, g => g.move_card(clientId, cardId, toSlot));

export const HanabiRestartGame = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'restart the game');
    newGame(mp);
};

export const HanabiBackToLobby = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'return to the lobby');
    mp.setData('lobby_started', false);
};
