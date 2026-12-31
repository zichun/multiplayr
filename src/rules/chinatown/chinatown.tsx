/**
 * chinatown.tsx - Chinatown game rule definition (3-5 players).
 *
 * Distributes per-client props. Money is private: each client only receives its
 * own balance until the game is over.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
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
import { buildCompetitiveReport } from '../../client/lib/gamestats';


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
            const ids = [mp.hostId];
            mp.playersForEach((clientId) => ids.push(clientId));
            ids.forEach((clientId) => mp.setViewProps(clientId, 'playerCount', ids.length));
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

        const people = lobbyPeople(mp, s.playerIds);

        const publicPlayers: PublicPlayer[] = s.playerIds.map(pid => {
            const p = s.players[pid];
            const owned = buildingsOf(s.board, pid);
            return {
                id: pid,
                name: people[pid].name,
                accent: people[pid].accent,
                icon: people[pid].icon,
                // Copies, not references: the host is a player too, and its views diff props.
                hand: { ...p.hand },
                handCount: totalTiles(p.hand),
                buildingCount: owned.length,
                vacantCount: owned.filter(id => !s.board[id].shop).length,
                tilesOnBoard: tilesOnBoard(s.board, pid),
                tradeDone: p.tradeDone,
                placeDone: p.placeDone,
                ready: p.ready,
                locked: !!p.kept,
                incomeHistory: [...p.incomeHistory],
                lastBusinesses: p.lastBusinesses,
                gained: p.gained,
                money: gameOver ? p.money : null
            };
        });

        // Trades: open ones plus the recent history of this round.
        const trades = s.trades.filter(t => t.status === 'open' || t.round === s.round).slice(-30).map(t => ({ ...t, accepted: [...t.accepted] }));
        const log = s.log.slice(-40);
        const board = s.board.map(cell => ({ ...cell }));
        const deal = g.deal_info();

        const setProps = (clientId: string) => {
            const me = s.players[clientId];
            mp.setViewProps(clientId, 'gameId', s.gameId || 0);
            mp.setViewProps(clientId, 'phase', s.phase);
            mp.setViewProps(clientId, 'round', s.round);
            mp.setViewProps(clientId, 'year', g.year());
            mp.setViewProps(clientId, 'board', board);
            mp.setViewProps(clientId, 'players', publicPlayers);
            mp.setViewProps(clientId, 'people', people);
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
            mp.setViewProps(clientId, 'myPlaced', me ? [...me.placedThisRound] : []);

            mp.setViewProps(clientId, 'notice', s.notices[clientId] || null);
        };

        mp.playersForEach(setProps);
        setProps(mp.hostId);

        mp.setView(mp.hostId, 'mainpage');
        mp.playersForEach((clientId) => mp.setView(clientId, 'mainpage'));
        return true;
    },

    getGameResult: (mp: MPType) => {
        if (!mp.getData('lobby_started')) return null;
        let gameState = mp.getData('gameState');
        if (!gameState) return null;
        if (typeof gameState.get_data !== 'function') {
            gameState = ChinatownGameState.from_data(gameState.data, gameState.playerIds);
        }
        const s = gameState.get_data();
        if (s.phase !== Phase.GameOver) return null;

        const winnerIds: string[] = s.winnerIds || [];
        return buildCompetitiveReport(
            s.playerIds.map((clientId: string) => {
                const money = s.players[clientId] ? s.players[clientId].money : 0;
                const tiles = tilesOnBoard(s.board, clientId);
                return {
                    clientId,
                    score: money,
                    tiebreakers: [tiles],
                    won: winnerIds.length > 0 ? winnerIds.indexOf(clientId) !== -1 : undefined,
                    scoreLabel: `$${(money * 1000).toLocaleString()}`
                };
            }),
            { matchKey: s.gameId }
        );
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
