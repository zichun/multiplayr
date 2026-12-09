/**
 * WhitehallMethods.ts - Host-executed RPC entry points for Whitehall Mystery.
 */

import { MPType } from '../../common/interfaces';
import { InvestigatorColor, SpecialMoveType } from './WhitehallData';
import {
    DEFAULT_OPTIONS,
    GameStateData,
    WhitehallGameState,
    WhitehallOptions,
} from './WhitehallGameState';

export const getGameState = (mp: MPType): WhitehallGameState => {
    let raw = mp.getData('gameState');
    if (!raw) {
        throw new Error('Whitehall game state not found.');
    }
    if (typeof raw.get_data !== 'function') {
        raw = WhitehallGameState.from_data(raw.data as GameStateData, raw.playerIds as string[]);
        mp.setData('gameState', raw);
    }
    return raw as WhitehallGameState;
};

const sync = (mp: MPType, g: WhitehallGameState) => {
    mp.setData('gameState', g);
};

const collectPlayers = (mp: MPType): string[] => {
    if (mp.getPlayers) {
        return mp.getPlayers();
    }
    const players = [mp.hostId];
    mp.playersForEach(clientId => players.push(clientId));
    return players;
};

const act = (mp: MPType, fn: (g: WhitehallGameState) => void) => {
    const g = getGameState(mp);
    fn(g);
    sync(mp, g);
};

const requireHost = (mp: MPType, clientId: string, what: string) => {
    if (clientId !== mp.hostId) {
        throw new Error(`Only the host can ${what}.`);
    }
};

const startFreshGame = (mp: MPType) => {
    const players = collectPlayers(mp);
    if (players.length < 2 || players.length > 4) {
        throw new Error('Whitehall Mystery requires 2 to 4 players.');
    }
    const options: WhitehallOptions = {
        ...DEFAULT_OPTIONS,
        ...((mp.getData('options') as Partial<WhitehallOptions>) || {}),
    };
    const preferredJack = (mp.getData('preferredJack') as string | null) || null;
    const seed = Date.now() ^ Math.floor(Math.random() * 1_000_000);
    const gameId = Date.now() + Math.floor(Math.random() * 1000);
    const g = new WhitehallGameState(players, options, preferredJack, seed, gameId);
    sync(mp, g);
};

export const WhitehallStartGame = (mp: MPType) => {
    startFreshGame(mp);
    mp.setData('lobby_started', true);
};

export const WhitehallSetOption = (
    mp: MPType,
    clientId: string,
    key: keyof WhitehallOptions,
    value: boolean
) => {
    requireHost(mp, clientId, 'change game options');
    const cur: WhitehallOptions = {
        ...DEFAULT_OPTIONS,
        ...((mp.getData('options') as Partial<WhitehallOptions>) || {}),
    };
    if (!(key in DEFAULT_OPTIONS)) {
        throw new Error(`Unknown option: ${String(key)}`);
    }
    cur[key] = Boolean(value);
    mp.setData('options', cur);
};

export const WhitehallSetJack = (mp: MPType, clientId: string, jackClientId: string | null) => {
    requireHost(mp, clientId, 'assign Jack');
    mp.setData('preferredJack', jackClientId || null);
};

export const WhitehallChooseDiscoveries = (mp: MPType, clientId: string, circles: number[]) =>
    act(mp, g => g.choose_discoveries(clientId, circles));

export const WhitehallPlaceInvestigator = (mp: MPType, clientId: string, crossingId: string) =>
    act(mp, g => g.place_investigator(clientId, crossingId));

export const WhitehallChooseJackStart = (mp: MPType, clientId: string, circleId: number) =>
    act(mp, g => g.choose_jack_start(clientId, circleId));

export const WhitehallReclaimTile = (
    mp: MPType,
    clientId: string,
    tile: 'alley' | 'boat' | 'none'
) => act(mp, g => g.reclaim_tile(clientId, tile));

export const WhitehallJackMove = (
    mp: MPType,
    clientId: string,
    moveType: 'normal' | SpecialMoveType,
    destCircle: number,
    midCircle?: number
) => act(mp, g => g.jack_move(clientId, moveType, destCircle, midCircle));

export const WhitehallMoveInvestigator = (
    mp: MPType,
    clientId: string,
    targetCrossing: string,
    useSmokerExtraStep?: boolean
) => act(mp, g => g.move_investigator(clientId, targetCrossing, Boolean(useSmokerExtraStep)));

export const WhitehallUseYellowSummon = (
    mp: MPType,
    clientId: string,
    targetColor: InvestigatorColor,
    destCrossing: string
) => act(mp, g => g.use_yellow_summon(clientId, targetColor, destCrossing));

export const WhitehallUseBlueBoat = (mp: MPType, clientId: string, destCrossing: string) =>
    act(mp, g => g.use_blue_boat(clientId, destCrossing));

export const WhitehallUseRedAlley = (mp: MPType, clientId: string, destCrossing: string) =>
    act(mp, g => g.use_red_alley(clientId, destCrossing));

export const WhitehallActivateSmokerClues = (mp: MPType, clientId: string) =>
    act(mp, g => g.activate_smoker_clues(clientId));

export const WhitehallLookForClues = (mp: MPType, clientId: string, circleId: number) =>
    act(mp, g => g.look_for_clues(clientId, circleId));

export const WhitehallExecuteArrest = (mp: MPType, clientId: string, circleId: number) =>
    act(mp, g => g.execute_arrest(clientId, circleId));

export const WhitehallPassInvestigate = (mp: MPType, clientId: string) =>
    act(mp, g => g.pass_investigate(clientId));

export const WhitehallRestartGame = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'restart the game');
    startFreshGame(mp);
};

export const WhitehallBackToLobby = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'return to the lobby');
    mp.setData('lobby_started', false);
};
