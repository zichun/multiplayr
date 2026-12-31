/**
 * InhumanMethods.ts — Host-executed RPC entry points for Inhuman Conditions.
 *
 * Every method rehydrates InhumanGameState, validates and mutates state, and
 * persists it back to the host DataStore.
 */

import { MPType } from '../../common/interfaces';
import { DURATION_OPTIONS, MODULE_BY_ID } from './InhumanData';
import {
    DEFAULT_OPTIONS,
    GameStateData,
    InhumanGameState,
    InhumanOptions,
    VerdictStamp,
} from './InhumanGameState';

export const getGameState = (mp: MPType): InhumanGameState => {
    let raw = mp.getData('gameState');
    if (!raw) {
        throw new Error('Game state not found.');
    }
    if (typeof raw.get_data !== 'function') {
        raw = InhumanGameState.from_data(raw.data as GameStateData, raw.playerIds as string[]);
        mp.setData('gameState', raw);
    }
    return raw;
};

const sync = (mp: MPType, gs: InhumanGameState) => {
    mp.setData('gameState', gs);
};

const collectPlayers = (mp: MPType): string[] => {
    if (mp.getPlayers) {
        return mp.getPlayers();
    }
    const ids = [mp.hostId];
    mp.playersForEach(clientId => ids.push(clientId));
    return ids;
};

const requireHost = (mp: MPType, clientId: string, what: string) => {
    if (clientId !== mp.hostId) {
        throw new Error(`Only the host can ${what}.`);
    }
};

const readOptions = (mp: MPType): InhumanOptions => ({
    ...DEFAULT_OPTIONS,
    ...((mp.getData('options') as Partial<InhumanOptions>) || {}),
});

const startFreshCase = (mp: MPType, pinnedInvestigator?: string | null) => {
    const players = collectPlayers(mp);
    if (players.length !== 2) {
        throw new Error('Inhuman Conditions requires exactly 2 players.');
    }
    const options = readOptions(mp);
    const preferred =
        pinnedInvestigator !== undefined
            ? pinnedInvestigator
            : (mp.getData('preferredInvestigator') as string | null) || null;
    const gs = new InhumanGameState(players, options);
    gs.start_game(preferred);
    sync(mp, gs);
};

const act = (mp: MPType, fn: (g: InhumanGameState) => void) => {
    const g = getGameState(mp);
    fn(g);
    sync(mp, g);
};

// ===========================================================================
// Lobby Methods
// ===========================================================================

export const InhumanSetModule = (mp: MPType, clientId: string, moduleId: string) => {
    requireHost(mp, clientId, 'select the module');
    if (moduleId !== 'random' && !MODULE_BY_ID[moduleId]) {
        throw new Error('Unknown interrogation module.');
    }
    const opts = readOptions(mp);
    mp.setData('options', { ...opts, moduleId });
};

export const InhumanSetDuration = (mp: MPType, clientId: string, durationSeconds: number) => {
    requireHost(mp, clientId, 'change the interview timer');
    if (!DURATION_OPTIONS.some(d => d.seconds === durationSeconds)) {
        throw new Error('Unsupported timer duration.');
    }
    const opts = readOptions(mp);
    mp.setData('options', { ...opts, durationSeconds });
};

export const InhumanSetInvestigator = (mp: MPType, clientId: string, targetId: string | null) => {
    requireHost(mp, clientId, 'assign the Investigator');
    if (targetId !== null) {
        const players = collectPlayers(mp);
        if (players.indexOf(targetId) === -1) {
            throw new Error('Selected player is not in the room.');
        }
    }
    mp.setData('preferredInvestigator', targetId);
};

export const InhumanStartGame = (mp: MPType, clientId?: string) => {
    if (clientId !== undefined) {
        requireHost(mp, clientId, 'start the game');
    }
    startFreshCase(mp);
    mp.setData('lobby_started', true);
};

// ===========================================================================
// Intake Methods
// ===========================================================================

export const InhumanDiscardPenalty = (mp: MPType, clientId: string, penaltyId: string) =>
    act(mp, g => g.discard_penalty(clientId, penaltyId));

export const InhumanChoosePenalty = (mp: MPType, clientId: string, penaltyId: string) =>
    act(mp, g => g.choose_penalty(clientId, penaltyId));

export const InhumanChooseBackground = (mp: MPType, clientId: string, backgroundId: string, alias?: string) =>
    act(mp, g => g.choose_background(clientId, backgroundId, alias));

export const InhumanSetAlias = (mp: MPType, clientId: string, alias: string) =>
    act(mp, g => g.set_alias(clientId, alias));

export const InhumanToggleCalibration = (mp: MPType, clientId: string, index: number) =>
    act(mp, g => g.toggle_calibration(clientId, index));

export const InhumanDrawInducer = (mp: MPType, clientId: string) =>
    act(mp, g => g.draw_inducer(clientId));

export const InhumanSetInterferenceDone = (mp: MPType, clientId: string, done: boolean) =>
    act(mp, g => g.set_interference_done(clientId, done));

export const InhumanStartInterview = (mp: MPType, clientId: string) =>
    act(mp, g => g.start_interview(clientId, Date.now()));

// ===========================================================================
// Interview & Verdict Methods
// ===========================================================================

export const InhumanTogglePause = (mp: MPType, clientId: string) =>
    act(mp, g => g.toggle_pause(clientId, Date.now()));

export const InhumanExpireTimer = (mp: MPType, _clientId: string) => {
    const g = getGameState(mp);
    if (g.expire_timer(Date.now())) {
        sync(mp, g);
    }
};

export const InhumanTogglePromptAsked = (mp: MPType, clientId: string, promptId: string) =>
    act(mp, g => g.toggle_prompt_asked(clientId, promptId));

export const InhumanUpdateNotes = (mp: MPType, clientId: string, notes: string) =>
    act(mp, g => g.update_notes(clientId, notes));

export const InhumanAdjustViolation = (mp: MPType, clientId: string, delta: 1 | -1) =>
    act(mp, g => g.adjust_violation(clientId, delta));

export const InhumanToggleTask = (mp: MPType, clientId: string, taskIndex: number) =>
    act(mp, g => g.toggle_task(clientId, taskIndex, Date.now()));

export const InhumanStampVerdict = (mp: MPType, clientId: string, verdict: VerdictStamp) =>
    act(mp, g => g.stamp_verdict(clientId, verdict, Date.now()));

export const InhumanTriggerKill = (mp: MPType, clientId: string) =>
    act(mp, g => g.trigger_kill(clientId, Date.now()));

// ===========================================================================
// Rematch & Navigation Methods
// ===========================================================================

export const InhumanRestartGame = (mp: MPType, clientId: string, swapRoles = false) => {
    requireHost(mp, clientId, 'restart the game');
    let nextInvestigator: string | null | undefined = undefined;
    if (swapRoles) {
        const raw = mp.getData('gameState');
        if (raw) {
            const prev = typeof raw.get_data === 'function' ? raw.get_data() : raw.data;
            if (prev && prev.suspectId) {
                nextInvestigator = prev.suspectId;
            }
        }
    }
    startFreshCase(mp, nextInvestigator);
};

export const InhumanBackToLobby = (mp: MPType, clientId: string) => {
    requireHost(mp, clientId, 'return to the lobby');
    mp.setData('lobby_started', false);
};
