/**
 * ChinatownMethods.ts - Host-executed RPC methods for Chinatown.
 * Each method rehydrates the pure GameState, mutates it, and persists it back.
 */

import { MPType } from '../../common/interfaces';
import { ChinatownGameState, GameStateData, TradeSide } from './ChinatownGameState';
import { ShopType } from './ChinatownData';

export const getGameState = (mp: MPType): ChinatownGameState => {
    let raw = mp.getData('gameState');
    if (!raw) {
        throw new Error('Game state not found');
    }
    if (typeof raw.get_data !== 'function') {
        raw = ChinatownGameState.from_data(raw.data as GameStateData, raw.playerIds as string[]);
        mp.setData('gameState', raw);
    }
    return raw;
};

const sync = (mp: MPType, gameState: ChinatownGameState) => {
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

const act = (fn: (g: ChinatownGameState) => void) => (mp: MPType) => {
    const g = getGameState(mp);
    fn(g);
    sync(mp, g);
};

export const ChinatownStartGame = (mp: MPType) => {
    const players = collectPlayers(mp);
    if (players.length < 3 || players.length > 5) {
        throw new Error('Chinatown requires 3 to 5 players.');
    }
    const gameState = new ChinatownGameState(players);
    gameState.start_game();
    sync(mp, gameState);
    mp.setData('lobby_started', true);
};

export const ChinatownChooseBuildings = (mp: MPType, clientId: string, ids: number[]) =>
    act(g => g.choose_buildings(clientId, ids))(mp);

export const ChinatownUnchooseBuildings = (mp: MPType, clientId: string) =>
    act(g => g.unchoose_buildings(clientId))(mp);

export const ChinatownProposeTrade = (
    mp: MPType, clientId: string, to: string, give: TradeSide, get: TradeSide, replaces?: number | null
) => act(g => { g.propose_trade(clientId, to, give, get, replaces); })(mp);

export const ChinatownAcceptTrade = (mp: MPType, clientId: string, id: number) =>
    act(g => g.accept_trade(clientId, id))(mp);

export const ChinatownRejectTrade = (mp: MPType, clientId: string, id: number) =>
    act(g => g.reject_trade(clientId, id))(mp);

export const ChinatownSetTradeDone = (mp: MPType, clientId: string, done: boolean) =>
    act(g => g.set_trade_done(clientId, done))(mp);

export const ChinatownPlaceTile = (mp: MPType, clientId: string, id: number, shop: ShopType) =>
    act(g => g.place_tile(clientId, id, shop))(mp);

export const ChinatownUndoPlace = (mp: MPType, clientId: string, id: number) =>
    act(g => g.undo_place(clientId, id))(mp);

export const ChinatownSetPlaceDone = (mp: MPType, clientId: string, done: boolean) =>
    act(g => g.set_place_done(clientId, done))(mp);

export const ChinatownSetReady = (mp: MPType, clientId: string) =>
    act(g => g.set_ready(clientId))(mp);

export const ChinatownForceAdvance = (mp: MPType, clientId: string) => {
    if (clientId !== mp.hostId) {
        throw new Error('Only the host can force the game forward');
    }
    act(g => g.force_advance())(mp);
};

export const ChinatownRestartGame = (mp: MPType, clientId: string) => {
    if (clientId !== mp.hostId) {
        throw new Error('Only the host can restart the game');
    }
    const players = collectPlayers(mp);
    const gameState = new ChinatownGameState(players);
    gameState.start_game();
    sync(mp, gameState);
};

export const ChinatownBackToLobby = (mp: MPType, clientId: string) => {
    if (clientId !== mp.hostId) {
        throw new Error('Only the host can return to the lobby');
    }
    mp.setData('lobby_started', false);
};
