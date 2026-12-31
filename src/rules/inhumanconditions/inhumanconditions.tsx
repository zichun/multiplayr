/**
 * inhumanconditions.tsx — Inhuman Conditions game rule definition (2 players).
 *
 * Hidden information: every client receives a safe per-viewer projection from
 * InhumanGameState.view_for(clientId), ensuring the Suspect's Inducer identity,
 * Fault/Drives, private violation tracker, and the Investigator's private notes
 * and prompt marks never leak across roles until Phase.GameOver.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './inhumanconditions.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';
import { MODULE_BY_ID } from './InhumanData';
import {
    DEFAULT_OPTIONS,
    InhumanGameState,
    InhumanOptions,
    Phase,
    resolveOutcome,
} from './InhumanGameState';
import {
    InhumanAdjustViolation,
    InhumanBackToLobby,
    InhumanChooseBackground,
    InhumanChoosePenalty,
    InhumanDiscardPenalty,
    InhumanDrawInducer,
    InhumanExpireTimer,
    InhumanRestartGame,
    InhumanSetAlias,
    InhumanSetDuration,
    InhumanSetInterferenceDone,
    InhumanSetInvestigator,
    InhumanSetModule,
    InhumanStampVerdict,
    InhumanStartGame,
    InhumanStartInterview,
    InhumanToggleCalibration,
    InhumanTogglePause,
    InhumanTogglePromptAsked,
    InhumanToggleTask,
    InhumanTriggerKill,
    InhumanUpdateNotes,
} from './InhumanMethods';
import {
    InhumanClientLobby,
    InhumanHostLobby,
    InhumanMainPage,
} from './views/InhumanViews';

export const InhumanConditionsRule: GameRuleInterface = {
    name: 'inhumanconditions',
    hostAsPlayer: true,
    plugins: {
        lobby: Lobby,
        gameshell: Shell,
    },
    globalData: {
        gameState: null,
        options: { ...DEFAULT_OPTIONS },
        preferredInvestigator: null,
    },
    playerData: {},
    onDataChange: (mp: MPType) => {
        const options: InhumanOptions = {
            ...DEFAULT_OPTIONS,
            ...((mp.getData('options') as Partial<InhumanOptions>) || {}),
        };
        const preferredInvestigator = (mp.getData('preferredInvestigator') as string | null) || null;

        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach(clientId => ids.push(clientId));
            const people = lobbyPeople(mp, ids);
            const safeInv =
                preferredInvestigator && ids.indexOf(preferredInvestigator) !== -1
                    ? preferredInvestigator
                    : null;

            ids.forEach(clientId => {
                mp.setViewProps(clientId, 'options', { ...options });
                mp.setViewProps(clientId, 'preferredInvestigator', safeInv);
                mp.setViewProps(clientId, 'people', { ...people });
                mp.setViewProps(clientId, 'lobbyIds', [...ids]);
                mp.setViewProps(clientId, 'myId', clientId);
            });
            mp.setView(mp.hostId, 'host-lobby');
            mp.playersForEach(clientId => mp.setView(clientId, 'client-lobby'));
            return true;
        };

        if (!mp.getData('lobby_started')) {
            return showLobby();
        }

        let gameState = mp.getData('gameState');
        if (!gameState) {
            return showLobby();
        }
        if (typeof gameState.get_data !== 'function') {
            gameState = InhumanGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }
        const g = gameState as InhumanGameState;
        const people = lobbyPeople(mp, g.playerIds);
        const now = Date.now();

        const pushProps = (clientId: string) => {
            const view = g.view_for(clientId, now);
            mp.setViewProps(clientId, 'game', view);
            mp.setViewProps(clientId, 'people', { ...people });
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
        };

        pushProps(mp.hostId);
        mp.playersForEach(pushProps);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach(clientId => mp.setView(clientId, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        let gameState = mp.getData('gameState');
        if (!gameState) return null;
        if (typeof gameState.get_data !== 'function') {
            gameState = InhumanGameState.from_data(gameState.data, gameState.playerIds);
        }
        const g = gameState as InhumanGameState;
        const d = g.get_data();
        if (d.phase !== Phase.GameOver || !d.outcome) return null;

        const resolved = resolveOutcome(d.secretInducer.identity, d.verdict, d.killedByViolentRobot);
        const modName = MODULE_BY_ID[d.moduleId]?.name || d.moduleId;
        const identityLabel =
            d.secretInducer.identity === 'human'
                ? 'Human'
                : d.secretInducer.identity === 'patient_robot'
                ? 'Patient Robot'
                : 'Violent Robot';

        let resultSummary = 'Case closed';
        let winningTeam: string | undefined;
        let outcome: 'win' | 'loss' | undefined;

        if (d.outcome === 'certified_human') {
            resultSummary = 'Human certified — both win';
            winningTeam = 'Humans';
            outcome = 'win';
        } else if (d.outcome === 'wrongful_termination') {
            resultSummary = 'Wrongful termination — both lose';
            outcome = 'loss';
        } else if (d.outcome === 'robot_caught') {
            resultSummary = `Investigator caught ${identityLabel}`;
            winningTeam = 'Investigator';
        } else if (d.outcome === 'robot_escaped') {
            resultSummary = `${identityLabel} passed as Human`;
            winningTeam = identityLabel;
        } else if (d.outcome === 'investigator_killed') {
            resultSummary = 'Violent Robot eliminated Investigator';
            winningTeam = 'Violent Robot';
        }

        return {
            mode: 'team',
            outcome,
            winningTeam,
            resultSummary,
            details: `${modName} · ${d.caseNumber}`,
            players: d.playerIds.map((clientId: string) => {
                const isInv = clientId === d.investigatorId;
                const won = isInv ? resolved.investigatorWon : resolved.suspectWon;
                return {
                    clientId,
                    team: isInv ? 'Investigator' : identityLabel,
                    won,
                    resultLabel: won ? 'Won' : 'Lost',
                };
            }),
            matchKey: d.gameId,
        };
    },

    methods: {
        startGame: InhumanStartGame,
        setModule: InhumanSetModule,
        setDuration: InhumanSetDuration,
        setInvestigator: InhumanSetInvestigator,
        discardPenalty: InhumanDiscardPenalty,
        choosePenalty: InhumanChoosePenalty,
        chooseBackground: InhumanChooseBackground,
        setAlias: InhumanSetAlias,
        toggleCalibration: InhumanToggleCalibration,
        drawInducer: InhumanDrawInducer,
        setInterferenceDone: InhumanSetInterferenceDone,
        startInterview: InhumanStartInterview,
        togglePause: InhumanTogglePause,
        expireTimer: InhumanExpireTimer,
        togglePromptAsked: InhumanTogglePromptAsked,
        updateNotes: InhumanUpdateNotes,
        adjustViolation: InhumanAdjustViolation,
        toggleTask: InhumanToggleTask,
        stampVerdict: InhumanStampVerdict,
        triggerKill: InhumanTriggerKill,
        restartGame: InhumanRestartGame,
        backToLobby: InhumanBackToLobby,
    },

    views: {
        'host-lobby': InhumanHostLobby,
        'client-lobby': InhumanClientLobby,
        mainpage: InhumanMainPage,
    },
};

export default InhumanConditionsRule;
