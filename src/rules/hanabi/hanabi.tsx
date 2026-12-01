/**
 * hanabi.tsx - Hanabi game rule definition (2-5 players, cooperative).
 *
 * Hidden information: every client receives a projection from
 * HanabiGameState.view_for(clientId), in which the faces of that client's own
 * cards are stripped (until the game is over).
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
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
import { HanabiGameState, Variant, LastAction, colorName, clueText } from './HanabiGameState';

const FALLBACK_ACCENTS = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];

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
            mp.setViewProps(mp.hostId, 'variant', variant);
            mp.playersForEach((clientId) => mp.setViewProps(clientId, 'variant', variant));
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

        const nameOf = (pid: string): string =>
            ((pid === mp.hostId ? mp.getData('lobby_name') : mp.getPlayerData(pid, 'lobby_name')) as string) || 'Player';
        const usedAccents = new Set<string>();
        const accents: { [id: string]: string } = {};
        const names: { [id: string]: string } = {};
        s.playerIds.forEach((pid, i) => {
            let a = (pid === mp.hostId ? mp.getData('lobby_accent') : mp.getPlayerData(pid, 'lobby_accent')) as string;
            if (!a || usedAccents.has(a)) {
                a = FALLBACK_ACCENTS.find(c => !usedAccents.has(c)) || FALLBACK_ACCENTS[i % FALLBACK_ACCENTS.length];
            }
            usedAccents.add(a);
            accents[pid] = a;
            names[pid] = nameOf(pid);
        });
        const fillNames = (text: string) => text.replace(/\{([^}]+)\}/g, (_m, id) => names[id] || 'Someone');

        const setProps = (clientId: string) => {
            const view = g.view_for(clientId);
            view.log = view.log.slice(-80).map(e => ({ ...e, text: fillNames(e.text) }));
            mp.setViewProps(clientId, 'game', view);
            mp.setViewProps(clientId, 'names', names);
            mp.setViewProps(clientId, 'accents', accents);
            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
            mp.setViewProps(clientId, 'toast', toastFor(s.lastAction, clientId, names, accents));
        };

        setProps(mp.hostId);
        mp.playersForEach(setProps);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => mp.setView(clientId, 'mainpage'));
        return true;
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

/** A per-viewer sentence about the last move ("you" when it concerns the viewer). */
function toastFor(
    a: LastAction | null,
    viewer: string,
    names: { [id: string]: string },
    accents: { [id: string]: string }
) {
    if (!a) return null;
    const who = (pid: string) => (pid === viewer ? 'You' : names[pid] || 'Someone');
    const whom = (pid: string) => (pid === viewer ? 'you' : names[pid] || 'someone');
    let message: string;
    if (a.type === 'clue' && a.clue && a.targetId) {
        const n = a.touched ? a.touched.length : 0;
        const what = a.clue.kind === 'color'
            ? `${n === 1 ? 'one card is' : `${n} cards are`} ${colorName(a.clue.color)}`
            : `${n === 1 ? 'one card is a' : `${n} cards are`} ${clueText(a.clue).replace(/s$/, n === 1 ? '' : 's')}`;
        message = `${who(a.playerId)} told ${whom(a.targetId)}: ${what}`;
    } else if (a.type === 'play' && a.card) {
        const c = `${colorName(a.card.color)} ${a.card.value}`;
        message = a.success ? `${who(a.playerId)} played ${c}` : `${who(a.playerId)} misplayed ${c} - fuse burned`;
    } else if (a.card) {
        message = `${who(a.playerId)} discarded ${colorName(a.card.color)} ${a.card.value}`;
    } else {
        return null;
    }
    return {
        id: `a${a.id}`,
        message,
        bgColor: a.type === 'play' && !a.success ? '#c0392b' : accents[a.playerId] || '#2c3e50',
        duration: 4000,
        kind: a.type === 'play' ? (a.success ? 'play' : 'misplay') : a.type,
        targetsMe: a.targetId === viewer,
    };
}

export default HanabiRule;
