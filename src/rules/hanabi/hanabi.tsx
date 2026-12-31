/**
 * hanabi.tsx - Hanabi game rule definition (2-5 players, cooperative).
 *
 * Hidden information: every client receives a projection from
 * HanabiGameState.view_for(clientId), in which the faces of that client's own
 * cards are stripped (until the game is over).
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './hanabi.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';

import { HanabiHostLobby, HanabiClientLobby, HanabiMainPage } from './views/HanabiViews';
import {
    HanabiStartGame,
    HanabiSetVariant,
    HanabiGiveClue,
    HanabiPlayCard,
    HanabiDiscardCard,
    HanabiMoveCard,
    HanabiRestartGame,
    HanabiBackToLobby
} from './HanabiMethods';
import { HanabiGameState, Phase, Variant, ratingFor } from './HanabiGameState';

export const HanabiRule: GameRuleInterface = {
    name: 'hanabi',
    hostAsPlayer: true,
    plugins: {
        'lobby': Lobby,
        'gameshell': Shell
    },
    globalData: {
        gameState: null,
        variant: Variant.Classic,
    },
    playerData: {},
    onDataChange: (mp: MPType) => {
        const variant = (mp.getData('variant') as Variant) || Variant.Classic;
        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach((clientId) => ids.push(clientId));
            ids.forEach((clientId) => {
                mp.setViewProps(clientId, 'variant', variant);
                mp.setViewProps(clientId, 'playerCount', ids.length);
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
            gameState = HanabiGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }
        const g = gameState as HanabiGameState;
        const s = g.get_data();

        const people = lobbyPeople(mp, s.playerIds);

        const setProps = (clientId: string) => {
            const view = g.view_for(clientId);
            view.log = view.log.slice(-80);
            mp.setViewProps(clientId, 'game', view);
            mp.setViewProps(clientId, 'people', people);
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
        };

        setProps(mp.hostId);
        mp.playersForEach(setProps);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => mp.setView(clientId, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        let gameState = mp.getData('gameState');
        if (!gameState) return null;
        if (typeof gameState.get_data !== 'function') {
            gameState = HanabiGameState.from_data(gameState.data, gameState.playerIds);
        }
        const g = gameState as HanabiGameState;
        const s = g.get_data();
        if (s.phase !== Phase.Over) return null;

        const score = g.score();
        const maxScore = g.max_score();
        const won = s.result !== 'fuses' && score > 0;
        const rating = ratingFor(score, maxScore);
        return {
            mode: 'cooperative',
            outcome: won ? 'win' : 'loss',
            teamScore: score,
            teamScoreMax: maxScore,
            resultSummary: s.result === 'fuses'
                ? 'Defeat — 3rd fuse burned (0)'
                : `${score}/${maxScore} — ${rating}`,
            players: s.playerIds.map((clientId: string) => ({
                clientId,
                score,
                scoreLabel: `${score}/${maxScore}`,
                won
            })),
            matchKey: s.gameId
        };
    },

    methods: {
        'startGame': HanabiStartGame,
        'setVariant': HanabiSetVariant,
        'giveClue': HanabiGiveClue,
        'playCard': HanabiPlayCard,
        'discardCard': HanabiDiscardCard,
        'moveCard': HanabiMoveCard,
        'restartGame': HanabiRestartGame,
        'backToLobby': HanabiBackToLobby,
    },

    views: {
        'host-lobby': HanabiHostLobby,
        'client-lobby': HanabiClientLobby,
        'mainpage': HanabiMainPage,
    }
};

export default HanabiRule;
