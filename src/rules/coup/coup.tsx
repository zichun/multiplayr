/**
 * coup.tsx — Modernized Coup & Coup: Reformation game rule definition (2–10 players, host-as-player).
 *
 * Composes `lobby` + `gameshell`, uses `lobbyPeople` for player identities,
 * projects strictly masked per-viewer states via `CoupEngine.view_for(clientId)`,
 * and copies all props so host-side prop diffs fire animations and sound cues.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './coup.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';
import { buildCompetitiveReport } from '../../client/lib/gamestats';

import { CoupGameState, CoupVariant, DEFAULT_COUP_CONFIG } from './CoupTypes';
import {
    CoupAmbassadorAction,
    CoupBackToLobby,
    CoupChooseAllegiance,
    CoupEndChallengePhase,
    CoupInquisitorDecide,
    CoupInquisitorShowCard,
    CoupPassReaction,
    CoupProveNoDuke,
    CoupRestartGame,
    CoupRevealCard,
    CoupSetConfig,
    CoupSetVariant,
    CoupStartGame,
    CoupTakeAction,
    CoupTakeReaction,
    getEngine,
    readLobbyConfig
} from './CoupMethods';
import {
    CoupClientLobby,
    CoupHostLobby,
    CoupMainPage
} from './views/CoupViews';

export const CoupRule: GameRuleInterface = {
    name: 'coup',
    hostAsPlayer: true,
    plugins: {
        'lobby': Lobby,
        'gameshell': Shell
    },
    globalData: {
        engine: null,
        variant: CoupVariant.Classic,
        config: () => ({ ...DEFAULT_COUP_CONFIG })
    },
    playerData: {},

    onDataChange: (mp: MPType) => {
        const config = readLobbyConfig(mp);
        const variant = config.fairTwoPlayer ? CoupVariant.FairTwoPlayer : CoupVariant.Classic;

        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach((cid: string) => ids.push(cid));
            ids.forEach((cid) => {
                mp.setViewProps(cid, 'variant', variant);
                mp.setViewProps(cid, 'config', { ...config });
                mp.setViewProps(cid, 'playerCount', ids.length);
            });
            mp.setView(mp.hostId, 'host-lobby');
            mp.playersForEach((cid: string) => mp.setView(cid, 'client-lobby'));
            return true;
        };

        if (!mp.getData('lobby_started')) {
            return showLobby();
        }

        const engine = getEngine(mp);
        if (!engine) {
            return showLobby();
        }

        const data = engine.get_data();
        const people = lobbyPeople(mp, data.playerIds);

        const pushTo = (clientId: string) => {
            const view = engine.view_for(clientId);
            const peopleCopy: typeof people = {};
            Object.keys(people).forEach((k) => { peopleCopy[k] = { ...people[k] }; });

            mp.setViewProps(clientId, 'game', view);
            mp.setViewProps(clientId, 'people', peopleCopy);
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
        };

        pushTo(mp.hostId);
        mp.playersForEach(pushTo);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((cid: string) => mp.setView(cid, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        const engine = getEngine(mp);
        if (!engine) return null;
        const data = engine.get_data();
        if (data.phase !== CoupGameState.GameOver || !data.winnerId) {
            return null;
        }

        const rankings = engine.get_rankings();
        const winnerStats = data.stats[data.winnerId];
        const bluffs = winnerStats ? winnerStats.bluffsPulled : 0;
        const modeTag = data.config.reformation
            ? (data.config.useInquisitor ? 'Reformation + Inquisitor' : 'Reformation')
            : (data.config.useInquisitor ? 'Classic + Inquisitor' : 'Classic');

        return buildCompetitiveReport(
            rankings.map((entry) => {
                const st = data.stats[entry.clientId];
                const coinsLeft = data.players[entry.clientId] ? data.players[entry.clientId].coins : 0;
                return {
                    clientId: entry.clientId,
                    rankTier: entry.rank - 1,
                    score: entry.won ? coinsLeft : 0,
                    won: entry.won,
                    scoreLabel: entry.won ? `${coinsLeft} coins` : `Out (turn ${data.players[entry.clientId]?.eliminatedAtTurn || data.turnNumber})`,
                    resultLabel: entry.won ? 'Last standing' : (st && st.bluffsPulled > 0 ? `${st.bluffsPulled} bluffs` : 'Eliminated')
                };
            }),
            {
                matchKey: data.gameId,
                resultSummary: `Survived ${data.turnNumber} turns (${modeTag})`,
                details: `${data.playerIds.length} players · ${data.turnNumber} turns · Winner pulled ${bluffs} ${bluffs === 1 ? 'bluff' : 'bluffs'}`
            }
        );
    },

    methods: {
        'startGame': CoupStartGame,
        'newGame': CoupRestartGame,
        'restartGame': CoupRestartGame,
        'backToLobby': CoupBackToLobby,
        'setVariant': CoupSetVariant,
        'setConfig': CoupSetConfig,
        'chooseAllegiance': CoupChooseAllegiance,
        'takeAction': CoupTakeAction,
        'takeReaction': CoupTakeReaction,
        'passReaction': CoupPassReaction,
        'endChallengePhase': CoupEndChallengePhase,
        'proveNoDuke': CoupProveNoDuke,
        'revealCard': CoupRevealCard,
        'ambassadorAction': CoupAmbassadorAction,
        'inquisitorShowCard': CoupInquisitorShowCard,
        'inquisitorDecide': CoupInquisitorDecide
    },

    views: {
        'host-lobby': CoupHostLobby,
        'client-lobby': CoupClientLobby,
        'mainpage': CoupMainPage
    }
};

export default CoupRule;
