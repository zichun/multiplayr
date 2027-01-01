/**
 * CoupMethods.ts — Host-executed RPC entry points for Coup & Coup: Reformation.
 */

import { MPType } from '../../common/interfaces';
import { CoupEngine, normalizeConfig } from './CoupGameState';
import {
    CoupAction,
    CoupAllegiance,
    CoupCard,
    CoupConfig,
    CoupGameData,
    CoupReaction,
    CoupVariant
} from './CoupTypes';

export function getEngine(mp: MPType): CoupEngine | null {
    let raw = mp.getData('engine');
    if (!raw) return null;
    if (typeof raw.get_data !== 'function') {
        const data = (raw.data || raw) as Partial<CoupGameData>;
        raw = CoupEngine.from_data(data, raw.playerIds);
        mp.setData('engine', raw);
    }
    return raw as CoupEngine;
}

function sync(mp: MPType, engine: CoupEngine) {
    mp.setData('engine', engine);
}

function collectPlayers(mp: MPType): string[] {
    if (mp.getPlayers) {
        return mp.getPlayers();
    }
    const ids = [mp.hostId];
    mp.playersForEach((cid: string) => ids.push(cid));
    return ids;
}

function requireHost(mp: MPType, clientId: string, what: string) {
    if (clientId !== mp.hostId) {
        throw new Error(`Only the host can ${what}.`);
    }
}

export function readLobbyConfig(mp: MPType): CoupConfig {
    const rawCfg = mp.getData('config');
    if (rawCfg && typeof rawCfg === 'object') {
        return normalizeConfig(rawCfg);
    }
    const variant = (mp.getData('variant') as CoupVariant) || CoupVariant.Classic;
    return normalizeConfig(variant);
}

function createFreshMatch(mp: MPType) {
    const players = collectPlayers(mp);
    if (players.length < 2 || players.length > 10) {
        throw new Error('Coup requires 2 to 10 players.');
    }
    const cfg = readLobbyConfig(mp);
    const engine = new CoupEngine(players, cfg);
    engine.start_game();
    sync(mp, engine);
}

export const CoupStartGame = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'start the game');
    createFreshMatch(mp);
    mp.setData('lobby_started', true);
};

export const CoupSetVariant = (mp: MPType, clientId: string, variant: CoupVariant) => {
    requireHost(mp, clientId, 'change the variant');
    if (variant !== CoupVariant.Classic && variant !== CoupVariant.FairTwoPlayer) {
        throw new Error('Unknown variant.');
    }
    const cfg = readLobbyConfig(mp);
    cfg.fairTwoPlayer = variant === CoupVariant.FairTwoPlayer;
    mp.setData('variant', variant);
    mp.setData('config', cfg);
};

export const CoupSetConfig = (mp: MPType, clientId: string, patch: Partial<CoupConfig>) => {
    requireHost(mp, clientId, 'change game options');
    const current = readLobbyConfig(mp);
    const next = normalizeConfig({ ...current, ...(patch || {}) });
    mp.setData('config', next);
    mp.setData('variant', next.fairTwoPlayer ? CoupVariant.FairTwoPlayer : CoupVariant.Classic);
};

export const CoupChooseAllegiance = (mp: MPType, clientId: string, allegiance: CoupAllegiance) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.choose_allegiance(clientId, allegiance);
    sync(mp, engine);
};

export const CoupTakeAction = (
    mp: MPType,
    clientId: string,
    action: CoupAction,
    targetId?: string | null
) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.take_action(clientId, action, targetId);
    sync(mp, engine);
};

export const CoupTakeReaction = (
    mp: MPType,
    clientId: string,
    reaction: CoupReaction,
    blockCard?: CoupCard | null
) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.take_reaction(clientId, reaction, blockCard);
    sync(mp, engine);
};

export const CoupPassReaction = (mp: MPType, clientId: string) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.take_reaction(clientId, CoupReaction.Allow);
    sync(mp, engine);
};

export const CoupEndChallengePhase = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'end the reaction window');
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.end_challenge_phase();
    sync(mp, engine);
};

export const CoupProveNoDuke = (mp: MPType, clientId: string) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.prove_no_duke(clientId);
    sync(mp, engine);
};

export const CoupRevealCard = (mp: MPType, clientId: string, cardIndex: number | string) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    const idx = typeof cardIndex === 'string' ? parseInt(cardIndex, 10) : cardIndex;
    engine.reveal_card(clientId, idx);
    sync(mp, engine);
};

export const CoupAmbassadorAction = (
    mp: MPType,
    clientId: string,
    keepIndices: Array<number | string>
) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    const parsed = (keepIndices || []).map((v) => (typeof v === 'string' ? parseInt(v, 10) : v));
    engine.ambassador_exchange(clientId, parsed);
    sync(mp, engine);
};

export const CoupInquisitorShowCard = (mp: MPType, clientId: string, cardIndex: number | string) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    const idx = typeof cardIndex === 'string' ? parseInt(cardIndex, 10) : cardIndex;
    engine.inquisitor_show_card(clientId, idx);
    sync(mp, engine);
};

export const CoupInquisitorDecide = (mp: MPType, clientId: string, forceSwap: boolean) => {
    const engine = getEngine(mp);
    if (!engine) throw new Error('Game has not started.');
    engine.inquisitor_decide(clientId, !!forceSwap);
    sync(mp, engine);
};

export const CoupRestartGame = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'start a new game');
    createFreshMatch(mp);
    mp.setData('lobby_started', true);
};

export const CoupBackToLobby = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'return to the lobby');
    mp.setData('engine', null);
    mp.setData('lobby_started', false);
};
