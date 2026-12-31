/**
 * jaipur.tsx - Main Jaipur game rule definition
 *
 * Composes the lobby + gameshell plugins and, on each host tick, rehydrates the
 * engine and distributes view props. Secrets: each player only receives their own
 * hand, and the size of the other herd only once the round has been scored.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import './jaipur.scss';

import {
    GameRuleInterface,
    MPType
} from '../../common/interfaces';

import {
    JaipurHostLobby,
    JaipurClientLobby,
    JaipurMainPage,
} from './views/JaipurViews';

import {
    JaipurStartGame,
    JaipurTakeSingleGood,
    JaipurTakeAllCamels,
    JaipurExchangeGoods,
    JaipurSellGoods,
    JaipurNextRound,
    JaipurRestartGame,
    JaipurBackToLobby
} from './JaipurMethods';

import { JaipurGameState, GameStatus } from './JaipurGameState';
import { buildCompetitiveReport } from '../../client/lib/gamestats';

export interface JPPlayer {
    name: string;
    accent: string;
}

const FALLBACK_ACCENTS = ['#c2557a', '#2a7f9d'];

function identity(mp: MPType, id: string, idx: number): JPPlayer {
    const read = (key: string) => id === mp.hostId ? mp.getData(key) : mp.getPlayerData(id, key);
    const name = read('lobby_name');
    const accent = read('lobby_accent');
    return {
        name: name && String(name).trim() ? String(name) : `Player ${idx + 1}`,
        accent: accent && String(accent).trim() ? String(accent) : FALLBACK_ACCENTS[idx % FALLBACK_ACCENTS.length]
    };
}

export const JaipurRule: GameRuleInterface = {
    name: 'jaipur',
    hostAsPlayer: true,
    plugins: {
        'lobby': Lobby,
        'gameshell': Shell
    },
    globalData: {
        gameState: null,
    },
    playerData: {},
    onDataChange: (mp: MPType) => {
        const started = mp.getData('lobby_started');

        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach((clientId) => ids.push(clientId));
            const lobbyPlayers = ids.map((id, i) => ({ id, ...identity(mp, id, i) }));
            mp.setViewProps(mp.hostId, 'lobbyPlayers', lobbyPlayers);
            mp.playersForEach((clientId) => mp.setViewProps(clientId, 'lobbyPlayers', lobbyPlayers));
            mp.setView(mp.hostId, 'host-lobby');
            mp.playersForEach((clientId) => {
                mp.setView(clientId, 'client-lobby');
            });
            return true;
        };

        if (!started) {
            return showLobby();
        }

        // Game has started, set up game views and rehydrate state
        let gameState = mp.getData('gameState');
        if (!gameState) {
            return showLobby();
        }

        if (typeof gameState.get_data !== 'function') {
            gameState = JaipurGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }

        const stateData = gameState.get_data();

        // Player identities (plain strings, not React elements)
        const players: { [id: string]: JPPlayer } = {};
        const playerNames: { [id: string]: string } = {};
        stateData.playerIds.forEach((id: string, i: number) => {
            players[id] = identity(mp, id, i);
            playerNames[id] = players[id].name;
        });

        const seq = stateData.seq || 0;
        const isRevealed = stateData.status === GameStatus.RoundEnd || stateData.status === GameStatus.GameOver;

        // Sync view props function
        const setViewProps = (clientId: string) => {
            const opponentId = stateData.playerIds.find(pid => pid !== clientId) || '';
            const pState = stateData.players[clientId] || { hand: [], herd: [], tokens: [], seals: 0, rupeesThisRound: 0 };
            const oppState = stateData.players[opponentId] || { hand: [], herd: [], tokens: [], seals: 0, rupeesThisRound: 0 };

            mp.setViewProps(clientId, 'gameStatus', stateData.status);
            mp.setViewProps(clientId, 'playerIds', stateData.playerIds);
            mp.setViewProps(clientId, 'currentPlayerId', stateData.currentPlayerId);
            mp.setViewProps(clientId, 'market', stateData.market);
            mp.setViewProps(clientId, 'deckSize', stateData.deck.length);
            mp.setViewProps(clientId, 'goodsTokens', stateData.goodsTokens);
            mp.setViewProps(clientId, 'bonusTokensSizes', {
                '3': stateData.bonusTokens['3'].length,
                '4': stateData.bonusTokens['4'].length,
                '5': stateData.bonusTokens['5'].length
            });
            mp.setViewProps(clientId, 'camelTokenClaimedBy', stateData.camelTokenClaimedBy);
            mp.setViewProps(clientId, 'winnerId', stateData.winnerId);
            mp.setViewProps(clientId, 'roundNumber', stateData.roundNumber);
            mp.setViewProps(clientId, 'lastMove', stateData.lastMove);
            mp.setViewProps(clientId, 'roundResults', stateData.roundResults);
            
            // Client personal state
            mp.setViewProps(clientId, 'hand', pState.hand);
            mp.setViewProps(clientId, 'herd', pState.herd);
            mp.setViewProps(clientId, 'tokens', pState.tokens);
            mp.setViewProps(clientId, 'seals', pState.seals);
            mp.setViewProps(clientId, 'rupeesThisRound', pState.rupeesThisRound);

            // Opponent public/private state
            mp.setViewProps(clientId, 'opponentId', opponentId);
            mp.setViewProps(clientId, 'opponentHandSize', oppState.hand.length);
            
            // Opponent herd is hidden during play and revealed at round end / game over
            mp.setViewProps(clientId, 'opponentHerdSize', isRevealed ? oppState.herd.length : null);
            mp.setViewProps(clientId, 'opponentTokens', oppState.tokens);
            mp.setViewProps(clientId, 'opponentSeals', oppState.seals);
            mp.setViewProps(clientId, 'opponentRupeesThisRound', oppState.rupeesThisRound);

            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
            mp.setViewProps(clientId, 'playerNames', playerNames);
            mp.setViewProps(clientId, 'players', players);
            mp.setViewProps(clientId, 'seq', seq);
        };

        // Distribute props
        mp.playersForEach((clientId) => {
            setViewProps(clientId);
        });
        setViewProps(mp.hostId);

        // Set the view routing
        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => {
            mp.setView(clientId, 'mainpage');
        });

        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        let gameState = mp.getData('gameState');
        if (!gameState) return null;
        if (typeof gameState.get_data !== 'function') {
            gameState = JaipurGameState.from_data(gameState.data, gameState.playerIds);
        }
        const d = gameState.get_data();
        if (d.status !== GameStatus.GameOver || !d.winnerId) return null;

        return buildCompetitiveReport(
            d.playerIds.map((clientId: string) => {
                const p = d.players[clientId];
                const seals = p ? p.seals : 0;
                const rupees = (d.roundResults || []).reduce((sum: number, rr: any) => sum + ((rr && rr.scores && rr.scores[clientId]) || 0), 0);
                return {
                    clientId,
                    rankTier: clientId === d.winnerId ? 0 : 1,
                    score: seals,
                    tiebreakers: [rupees],
                    scoreLabel: `${seals} ${seals === 1 ? 'seal' : 'seals'} (${rupees} rupees)`
                };
            })
        );
    },

    methods: {
        'startGame': JaipurStartGame,
        'takeSingleGood': JaipurTakeSingleGood,
        'takeAllCamels': JaipurTakeAllCamels,
        'exchangeGoods': JaipurExchangeGoods,
        'sellGoods': JaipurSellGoods,
        'nextRound': JaipurNextRound,
        'restartGame': JaipurRestartGame,
        'backToLobby': JaipurBackToLobby,
    },

    views: {
        'host-lobby': JaipurHostLobby,
        'client-lobby': JaipurClientLobby,
        'mainpage': JaipurMainPage,
    }
};

export default JaipurRule;
