/**
 * schadenfreude.tsx — "Seconds, Please!" game rule definition
 * (family-friendly re-theme of the Schadenfreude trick-taking rules).
 *
 * Composes lobby + gameshell, resolves player identities via `lobbyPeople`,
 * and copies every array/object placed into view props so host-side prop diffs
 * (animations, sound cues, selection resets) always fire reliably.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './schadenfreude.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';

import {
    SchadenfreudeHostLobby,
    SchadenfreudeClientLobby,
    SchadenfreudeMainPage
} from './views/SchadenfreudeViews';

import {
    SchadenfreudeStartGame,
    SchadenfreudePlayCard,
    SchadenfreudeFinishTrick,
    SchadenfreudeNextRound,
    SchadenfreudeRestartGame,
    SchadenfreudeBackToLobby
} from './SchadenfreudeMethods';

import { SchadenfreudeGameState, Phase, plateTotal } from './SchadenfreudeGameState';
import { buildCompetitiveReport } from '../../client/lib/gamestats';

export const SchadenfreudeRule: GameRuleInterface = {
    name: 'schadenfreude',
    hostAsPlayer: true,
    plugins: {
        'lobby': Lobby,
        'gameshell': Shell
    },
    globalData: {
        gameState: null
    },
    playerData: {},

    onDataChange: (mp: MPType) => {
        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach((clientId) => ids.push(clientId));
            const people = lobbyPeople(mp, ids);
            ids.forEach((clientId) => {
                mp.setViewProps(clientId, 'lobbyPeople', { ...people });
                mp.setViewProps(clientId, 'lobbyIds', [...ids]);
                mp.setViewProps(clientId, 'myId', clientId);
            });
            mp.setView(mp.hostId, 'host-lobby');
            mp.playersForEach((clientId) => mp.setView(clientId, 'client-lobby'));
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
            gameState = SchadenfreudeGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }

        const d = gameState.get_data();
        const people = lobbyPeople(mp, d.playerIds);

        // Public per-player snapshot: plates are face-up on the table; hands stay private.
        const makePublicPlayers = () => {
            const out: Record<string, any> = {};
            d.playerIds.forEach((id) => {
                const p = d.players[id];
                out[id] = {
                    plate: p.plate.map((c: any) => ({ ...c })),
                    plateTotal: plateTotal(p.plate),
                    handCount: p.hand.length,
                    tricksWon: p.tricksWon,
                    score: p.score,
                    scoreBefore: p.scoreBefore,
                    roundPoints: p.roundPoints,
                    history: [...p.history]
                };
            });
            return out;
        };

        const setProps = (clientId: string) => {
            mp.setViewProps(clientId, 'gameId', d.gameId);
            mp.setViewProps(clientId, 'gameStatus', d.status);
            mp.setViewProps(clientId, 'round', d.round);
            mp.setViewProps(clientId, 'numPlayers', d.numPlayers);
            mp.setViewProps(clientId, 'handSize', d.handSize);
            mp.setViewProps(clientId, 'setAsideCount', d.setAsideCount);
            mp.setViewProps(clientId, 'playerOrder', [...d.playerIds]);
            mp.setViewProps(clientId, 'roundLeaderId', d.roundLeaderId);
            mp.setViewProps(clientId, 'leaderReason', d.leaderReason);
            mp.setViewProps(clientId, 'currentPlayerId', d.currentPlayerId);
            mp.setViewProps(clientId, 'trickLeaderId', d.trickLeaderId);
            mp.setViewProps(clientId, 'currentTrick', d.currentTrick.map((p: any) => ({ ...p, card: { ...p.card } })));
            mp.setViewProps(clientId, 'leadSuit', d.leadSuit);
            mp.setViewProps(clientId, 'trickNumber', d.trickNumber);
            mp.setViewProps(clientId, 'totalTricks', d.totalTricks);
            mp.setViewProps(clientId, 'resolvingTrick', d.resolvingTrick ? JSON.parse(JSON.stringify(d.resolvingTrick)) : null);
            mp.setViewProps(clientId, 'trickHistory', JSON.parse(JSON.stringify(d.trickHistory)));
            mp.setViewProps(clientId, 'bustedIds', [...d.bustedIds]);
            mp.setViewProps(clientId, 'winnerId', d.winnerId);
            mp.setViewProps(clientId, 'lastMove', d.lastMove ? JSON.parse(JSON.stringify(d.lastMove)) : null);
            mp.setViewProps(clientId, 'publicPlayers', makePublicPlayers());
            mp.setViewProps(clientId, 'people', { ...people });
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);

            const mine = d.players[clientId];
            mp.setViewProps(clientId, 'myHand', mine ? mine.hand.map((c: any) => ({ ...c })) : []);
            mp.setViewProps(clientId, 'legalCardIds', [...gameState.get_legal_card_ids(clientId)]);
        };

        setProps(mp.hostId);
        mp.playersForEach((clientId) => setProps(clientId));

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => mp.setView(clientId, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        let gameState = mp.getData('gameState');
        if (!gameState) return null;
        if (typeof gameState.get_data !== 'function') {
            gameState = SchadenfreudeGameState.from_data(gameState.data, gameState.playerIds);
        }
        const d = gameState.get_data();
        if (d.status !== Phase.GameOver) return null;

        const busted = new Set(d.bustedIds || []);
        const report = buildCompetitiveReport(
            d.playerIds.map((clientId: string) => {
                const score = d.players[clientId] ? d.players[clientId].score : 0;
                const isBusted = busted.has(clientId);
                const isWinner = d.winnerId === clientId;
                return {
                    clientId,
                    rankTier: isWinner ? 0 : (isBusted ? 2 : 1),
                    score,
                    won: isWinner,
                    scoreLabel: isBusted ? `${score} pts (bust)` : `${score} pts`,
                    resultLabel: isBusted ? 'Too full' : undefined
                };
            }),
            { matchKey: d.gameId }
        );
        if (!d.winnerId) {
            report.outcome = 'draw';
            report.resultSummary = 'No winner (all tied or busted)';
        }
        return report;
    },

    methods: {
        'startGame': SchadenfreudeStartGame,
        'playCard': SchadenfreudePlayCard,
        'finishTrick': SchadenfreudeFinishTrick,
        'nextRound': SchadenfreudeNextRound,
        'restartGame': SchadenfreudeRestartGame,
        'backToLobby': SchadenfreudeBackToLobby
    },

    views: {
        'host-lobby': SchadenfreudeHostLobby,
        'client-lobby': SchadenfreudeClientLobby,
        'mainpage': SchadenfreudeMainPage
    }
};

export default SchadenfreudeRule;
