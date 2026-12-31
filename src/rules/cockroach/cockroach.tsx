/**
 * cockroach.tsx - Main Cockroach Poker: Royal game rule definition
 *
 * Composes the lobby + gameshell plugins and, on each host tick, rehydrates the
 * engine and distributes view props. Secrets: only the last sender, and the
 * current receiver once they have peeked, are sent the face of the card in
 * transit, and each player only receives their own hand.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import './cockroach.scss';

import {
    GameRuleInterface,
    MPType
} from '../../common/interfaces';

import {
    CockroachHostLobby,
    CockroachClientLobby,
    CockroachMainPage,
} from './views/CockroachViews';

import {
    CockroachStartGame,
    CockroachPassCard,
    CockroachPeekCard,
    CockroachDecideCard,
    CockroachResolveSpecial,
    CockroachRestartGame,
    CockroachBackToLobby
} from './CockroachMethods';

import { CockroachGameState, GameStatus } from './CockroachGameState';

export interface CPPlayer {
    name: string;
    accent: string;
}

const FALLBACK_ACCENTS = ['#ef7a54', '#457fc4', '#2fae6e', '#d9428c', '#f2b229', '#7a5ae0'];

function identity(mp: MPType, id: string, idx: number): CPPlayer {
    const read = (key: string) => id === mp.hostId ? mp.getData(key) : mp.getPlayerData(id, key);
    const name = read('lobby_name');
    const accent = read('lobby_accent');
    return {
        name: name && String(name).trim() ? String(name) : `Player ${idx + 1}`,
        accent: accent && String(accent).trim() ? String(accent) : FALLBACK_ACCENTS[idx % FALLBACK_ACCENTS.length]
    };
}

export const CockroachRule: GameRuleInterface = {
    name: 'cockroach',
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
            gameState = CockroachGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }

        const stateData = gameState.get_data();

        // Player identities (plain strings, not React elements)
        const players: { [id: string]: CPPlayer } = {};
        const playerNames: { [id: string]: string } = {};
        stateData.playerIds.forEach((id: string, i: number) => {
            players[id] = identity(mp, id, i);
            playerNames[id] = players[id].name;
        });

        // Top card of the penalty pile (always visible to everyone)
        const penaltyPile = stateData.penaltyPile;
        const penaltyTopCard = penaltyPile.length > 0 ? penaltyPile[penaltyPile.length - 1] : null;

        const handSizes = Object.fromEntries(
            stateData.playerIds.map(id => [id, stateData.hands[id]?.length || 0])
        );

        const seq = stateData.seq || 0;

        const setViewProps = (clientId: string) => {
            // Only the sender of this hop, and the receiver after peeking, may see the card in transit
            const isSender = (clientId === stateData.lastSenderId);
            const hasPeeked = (clientId === stateData.receiverId && !!stateData.peeked);
            const transitCard = (isSender || hasPeeked) ? stateData.currentCard : null;

            mp.setViewProps(clientId, 'gameStatus', stateData.status);
            mp.setViewProps(clientId, 'playerIds', stateData.playerIds);
            mp.setViewProps(clientId, 'currentPlayerId', stateData.currentPlayerId);
            mp.setViewProps(clientId, 'lastSenderId', stateData.lastSenderId);
            mp.setViewProps(clientId, 'receiverId', stateData.receiverId);
            mp.setViewProps(clientId, 'currentCard', transitCard);
            mp.setViewProps(clientId, 'currentClaim', stateData.currentClaim);
            mp.setViewProps(clientId, 'passingChain', stateData.passingChain);
            mp.setViewProps(clientId, 'penaltyPileSize', penaltyPile.length);
            mp.setViewProps(clientId, 'penaltyTopCard', penaltyTopCard);
            mp.setViewProps(clientId, 'tableaus', stateData.tableaus);
            mp.setViewProps(clientId, 'hand', stateData.hands[clientId] || []);
            mp.setViewProps(clientId, 'handSizes', handSizes);
            mp.setViewProps(clientId, 'loserId', stateData.loserId);
            mp.setViewProps(clientId, 'resolutionDetails', stateData.resolutionDetails);
            mp.setViewProps(clientId, 'variant2Player', stateData.variant2Player);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
            mp.setViewProps(clientId, 'playerNames', playerNames);
            mp.setViewProps(clientId, 'players', players);
            mp.setViewProps(clientId, 'seq', seq);
            mp.setViewProps(clientId, 'peeked', !!stateData.peeked);
        };

        mp.playersForEach((clientId) => {
            setViewProps(clientId);
        });
        setViewProps(mp.hostId);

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
            gameState = CockroachGameState.from_data(gameState.data, gameState.playerIds);
        }
        const d = gameState.get_data();
        if (d.status !== GameStatus.GameOver || !d.loserId) return null;

        const loserRank = d.playerIds.length;
        return {
            mode: 'competitive',
            players: d.playerIds.map((clientId: string) => ({
                clientId,
                position: clientId === d.loserId ? loserRank : 1,
                won: clientId !== d.loserId,
                resultLabel: clientId === d.loserId ? 'Lost' : 'Survived'
            }))
        };
    },

    methods: {
        'startGame': CockroachStartGame,
        'passCard': CockroachPassCard,
        'peekCard': CockroachPeekCard,
        'decideCard': CockroachDecideCard,
        'resolveSpecial': CockroachResolveSpecial,
        'restartGame': CockroachRestartGame,
        'backToLobby': CockroachBackToLobby,
    },

    views: {
        'host-lobby': CockroachHostLobby,
        'client-lobby': CockroachClientLobby,
        'mainpage': CockroachMainPage,
    }
};

export default CockroachRule;
