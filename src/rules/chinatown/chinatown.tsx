/**
 * chinatown.tsx - Chinatown game rule definition (3-5 players).
 *
 * Distributes per-client props. Money is private: each client only receives its
 * own balance until the game is over.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import './chinatown.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';

import { ChinatownHostLobby, ChinatownClientLobby, ChinatownMainPage } from './views/ChinatownViews';
import {
    ChinatownStartGame,
    ChinatownChooseBuildings,
    ChinatownUnchooseBuildings,
    ChinatownProposeTrade,
    ChinatownAcceptTrade,
    ChinatownRejectTrade,
    ChinatownSetTradeDone,
    ChinatownPlaceTile,
    ChinatownUndoPlace,
    ChinatownSetPlaceDone,
    ChinatownSetReady,
    ChinatownForceAdvance,
    ChinatownRestartGame,
    ChinatownBackToLobby
} from './ChinatownMethods';
import { ChinatownGameState, Phase, PublicPlayer } from './ChinatownGameState';
import { buildingsOf, tilesOnBoard, totalTiles } from './ChinatownData';

const FALLBACK_ACCENTS = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];


export const ChinatownRule: GameRuleInterface = {
    name: 'chinatown',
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
        const showLobby = () => {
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
            gameState = ChinatownGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }
        const g = gameState as ChinatownGameState;
        const s = g.get_data();
        const gameOver = s.phase === Phase.GameOver;

        const nameOf = (pid: string): string =>
            ((pid === mp.hostId ? mp.getData('lobby_name') : mp.getPlayerData(pid, 'lobby_name')) as string) || 'Player';
        const usedAccents = new Set<string>();
        const accentOf: { [id: string]: string } = {};
        s.playerIds.forEach((pid, i) => {
            let a = (pid === mp.hostId ? mp.getData('lobby_accent') : mp.getPlayerData(pid, 'lobby_accent')) as string;
            if (!a || usedAccents.has(a)) {
                a = FALLBACK_ACCENTS.find(c => !usedAccents.has(c)) || FALLBACK_ACCENTS[i % FALLBACK_ACCENTS.length];
            }
            usedAccents.add(a);
            accentOf[pid] = a;
        });
        const playerNames: { [id: string]: string } = {};
        s.playerIds.forEach(pid => { playerNames[pid] = nameOf(pid); });
        const fillNames = (text: string) => text.replace(/\{([^}]+)\}/g, (_m, id) => playerNames[id] || 'Someone');

        const publicPlayers: PublicPlayer[] = s.playerIds.map(pid => {
            const p = s.players[pid];
            const owned = buildingsOf(s.board, pid);
            return {
                id: pid,
                name: playerNames[pid],
                accent: accentOf[pid],
                hand: p.hand,
                handCount: totalTiles(p.hand),
                buildingCount: owned.length,
                vacantCount: owned.filter(id => !s.board[id].shop).length,
                tilesOnBoard: tilesOnBoard(s.board, pid),
                tradeDone: p.tradeDone,
                placeDone: p.placeDone,
                ready: p.ready,
                locked: !!p.kept,
                incomeHistory: p.incomeHistory,
                lastBusinesses: p.lastBusinesses,
                gained: p.gained,
                money: gameOver ? p.money : null
            };
        });

        // Trades: open ones plus the recent history of this round.
        const trades = s.trades.filter(t => t.status === 'open' || t.round === s.round).slice(-30);
        const log = s.log.slice(-40).map(e => ({ ...e, text: fillNames(e.text) }));
        const lastEvent = s.log.length ? s.log[s.log.length - 1] : null;
        const deal = g.deal_info();

        const setProps = (clientId: string) => {
            const me = s.players[clientId];
            mp.setViewProps(clientId, 'phase', s.phase);
            mp.setViewProps(clientId, 'round', s.round);
            mp.setViewProps(clientId, 'year', g.year());
            mp.setViewProps(clientId, 'board', s.board);
            mp.setViewProps(clientId, 'players', publicPlayers);
            mp.setViewProps(clientId, 'trades', trades);
            mp.setViewProps(clientId, 'log', log);
            mp.setViewProps(clientId, 'deal', deal);
            mp.setViewProps(clientId, 'deckSize', s.deck.length);
            mp.setViewProps(clientId, 'bagSize', s.bag.length);
            mp.setViewProps(clientId, 'winnerIds', s.winnerIds);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
            mp.setViewProps(clientId, 'myId', clientId);

            // Private state
            mp.setViewProps(clientId, 'myMoney', me ? me.money : 0);
            mp.setViewProps(clientId, 'myDealt', me ? me.dealt : []);
            mp.setViewProps(clientId, 'myKept', me ? me.kept : null);
            mp.setViewProps(clientId, 'myPlaced', me ? me.placedThisRound : []);

            // Toast: the newest of the shared event and this player's private notice.
            const notice = s.notices[clientId];
            let toast = null;
            if (notice && (!lastEvent || notice.id > lastEvent.id)) {
                toast = { id: `n${notice.id}`, message: notice.text, bgColor: '#2c3e50', duration: 4000 };
            } else if (lastEvent) {
                toast = {
                    id: `e${lastEvent.id}`,
                    message: fillNames(lastEvent.text),
                    bgColor: lastEvent.playerId ? accentOf[lastEvent.playerId] : '#b3261e',
                    duration: 3500,
                    kind: lastEvent.kind
                };
            }
            mp.setViewProps(clientId, 'toast', toast);
        };

        mp.playersForEach(setProps);
        setProps(mp.hostId);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => mp.setView(clientId, 'mainpage'));
        return true;
    },

    methods: {
        'startGame': ChinatownStartGame,
        'chooseBuildings': ChinatownChooseBuildings,
        'unchooseBuildings': ChinatownUnchooseBuildings,
        'proposeTrade': ChinatownProposeTrade,
        'acceptTrade': ChinatownAcceptTrade,
        'rejectTrade': ChinatownRejectTrade,
        'setTradeDone': ChinatownSetTradeDone,
        'placeTile': ChinatownPlaceTile,
        'undoPlace': ChinatownUndoPlace,
        'setPlaceDone': ChinatownSetPlaceDone,
        'setReady': ChinatownSetReady,
        'forceAdvance': ChinatownForceAdvance,
        'restartGame': ChinatownRestartGame,
        'backToLobby': ChinatownBackToLobby,
    },

    views: {
        'host-lobby': ChinatownHostLobby,
        'client-lobby': ChinatownClientLobby,
        'mainpage': ChinatownMainPage,
    }
};

export default ChinatownRule;
