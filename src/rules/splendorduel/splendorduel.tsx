/**
 * splendorduel.tsx - Main SplendorDuel game rule definition
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './splendorduel.scss';

import {
    GameRuleInterface,
    MPType
} from '../../common/interfaces';

import {
    SplendorDuelHostLobby,
    SplendorDuelClientLobby,
    SplendorDuelMainPage,
} from './views/SplendorDuelViews';

import {
    SplendorDuelStartGame,
    SplendorDuelUsePrivilege,
    SplendorDuelReplenishBoard,
    SplendorDuelTakeTokens,
    SplendorDuelReserveCard,
    SplendorDuelPurchaseCard,
    SplendorDuelResolveSteal,
    SplendorDuelResolveMatchingToken,
    SplendorDuelSelectRoyal,
    SplendorDuelDiscardTokens,
    SplendorDuelRestartGame,
    SplendorDuelBackToLobby
} from './SplendorDuelMethods';

import { SplendorDuelGameState, GameStatus } from './SplendorDuelGameState';
import { buildCompetitiveReport } from '../../client/lib/gamestats';

export const SplendorDuelRule: GameRuleInterface = {
    name: 'splendorduel',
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
            const people = lobbyPeople(mp, ids);
            ids.forEach((clientId) => {
                mp.setViewProps(clientId, 'lobbyPeople', people);
                mp.setViewProps(clientId, 'lobbyIds', [...ids]);
                mp.setViewProps(clientId, 'myId', clientId);
            });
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
            gameState = SplendorDuelGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }

        const stateData = gameState.get_data();
        const people = lobbyPeople(mp, stateData.playerIds);
        const recentLog = (stateData.log || []).slice(-80);

        // Sync view props function — every object/array is copied so host prop diffs always fire.
        const setViewProps = (clientId: string) => {
            const opponentId = stateData.playerIds.find((pid: string) => pid !== clientId) || '';
            const pState = stateData.players[clientId] || {
                tokens: { blue: 0, white: 0, green: 0, black: 0, red: 0, pearl: 0, gold: 0 },
                cards: [], royals: [], reserved: [], privileges: 0, crossed3rd: false, crossed6th: false
            };
            const oppState = stateData.players[opponentId] || {
                tokens: { blue: 0, white: 0, green: 0, black: 0, red: 0, pearl: 0, gold: 0 },
                cards: [], royals: [], reserved: [], privileges: 0, crossed3rd: false, crossed6th: false
            };

            const prestige = gameState.calculate_player_prestige(clientId);
            const crowns = gameState.calculate_player_crowns(clientId);
            const bonuses = gameState.calculate_player_bonuses(clientId);
            const maxSingleColor = gameState.calculate_max_single_color_prestige(clientId);
            const isStuck = gameState.is_player_stuck(clientId);

            const oppPrestige = gameState.calculate_player_prestige(opponentId);
            const oppCrowns = gameState.calculate_player_crowns(opponentId);
            const oppBonuses = gameState.calculate_player_bonuses(opponentId);
            const oppMaxSingleColor = gameState.calculate_max_single_color_prestige(opponentId);

            mp.setViewProps(clientId, 'gameId', stateData.gameId);
            mp.setViewProps(clientId, 'gameStatus', stateData.status);
            mp.setViewProps(clientId, 'actionPhase', stateData.actionPhase);
            mp.setViewProps(clientId, 'playerIds', [...stateData.playerIds]);
            mp.setViewProps(clientId, 'currentPlayerId', stateData.currentPlayerId);
            mp.setViewProps(clientId, 'board', stateData.board.map((row: any[]) => [...row]));
            mp.setViewProps(clientId, 'bagSize', stateData.bag.length);

            mp.setViewProps(clientId, 'deckSizes', {
                '1': stateData.decks[1].length,
                '2': stateData.decks[2].length,
                '3': stateData.decks[3].length
            });
            mp.setViewProps(clientId, 'pyramid', {
                1: [...stateData.pyramid[1]],
                2: [...stateData.pyramid[2]],
                3: [...stateData.pyramid[3]]
            });
            mp.setViewProps(clientId, 'royalsPool', [...stateData.royalsPool]);
            mp.setViewProps(clientId, 'privilegesAboveBoard', stateData.privilegesAboveBoard);
            mp.setViewProps(clientId, 'winnerId', stateData.winnerId);
            mp.setViewProps(clientId, 'winInfo', stateData.winInfo ? { ...stateData.winInfo } : null);
            mp.setViewProps(clientId, 'lastMove', stateData.lastMove ? { ...stateData.lastMove } : null);
            mp.setViewProps(clientId, 'log', recentLog.map((e: any) => ({ ...e })));
            mp.setViewProps(clientId, 'pendingAbilityInfo', stateData.pendingAbilityInfo ? { ...stateData.pendingAbilityInfo } : null);
            mp.setViewProps(clientId, 'pendingRoyalCount', stateData.pendingRoyalCount);

            // Personal state
            mp.setViewProps(clientId, 'tokens', { ...pState.tokens });
            mp.setViewProps(clientId, 'cards', [...pState.cards]);
            mp.setViewProps(clientId, 'royals', [...pState.royals]);
            mp.setViewProps(clientId, 'reserved', [...pState.reserved]); // secret info, only visible to owner
            mp.setViewProps(clientId, 'privileges', pState.privileges);
            mp.setViewProps(clientId, 'prestige', prestige);
            mp.setViewProps(clientId, 'crowns', crowns);
            mp.setViewProps(clientId, 'bonuses', { ...bonuses });
            mp.setViewProps(clientId, 'maxSingleColor', { ...maxSingleColor });
            mp.setViewProps(clientId, 'isStuck', isStuck);

            // Opponent state (enforces hidden information)
            mp.setViewProps(clientId, 'opponentId', opponentId);
            mp.setViewProps(clientId, 'opponentTokens', { ...oppState.tokens });
            mp.setViewProps(clientId, 'opponentCards', [...oppState.cards]);
            mp.setViewProps(clientId, 'opponentRoyals', [...oppState.royals]);
            mp.setViewProps(clientId, 'opponentReservedCount', oppState.reserved.length); // hides the actual cards
            mp.setViewProps(clientId, 'opponentPrivileges', oppState.privileges);
            mp.setViewProps(clientId, 'opponentPrestige', oppPrestige);
            mp.setViewProps(clientId, 'opponentCrowns', oppCrowns);
            mp.setViewProps(clientId, 'opponentBonuses', { ...oppBonuses });
            mp.setViewProps(clientId, 'opponentMaxSingleColor', { ...oppMaxSingleColor });

            mp.setViewProps(clientId, 'myId', clientId);
            mp.setViewProps(clientId, 'isHost', clientId === mp.hostId);
            mp.setViewProps(clientId, 'people', { ...people });
        };

        // Distribute props to both players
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
            gameState = SplendorDuelGameState.from_data(gameState.data, gameState.playerIds);
        }
        const d = gameState.get_data();
        if (d.status !== GameStatus.GameOver || !d.winnerId) return null;

        let details: string | undefined;
        if (d.winInfo) {
            if (d.winInfo.condition === 'crowns') details = `Won with ${d.winInfo.value} crowns`;
            else if (d.winInfo.condition === 'single_color') details = `Won with ${d.winInfo.value} single-color prestige`;
            else details = `Won with ${d.winInfo.value} prestige`;
        }

        return buildCompetitiveReport(
            d.playerIds.map((clientId: string) => {
                const prestige = gameState.calculate_player_prestige(clientId);
                const crowns = gameState.calculate_player_crowns(clientId);
                return {
                    clientId,
                    rankTier: clientId === d.winnerId ? 0 : 1,
                    score: prestige,
                    tiebreakers: [crowns],
                    scoreLabel: `${prestige} pts, ${crowns} crowns`
                };
            }),
            { details, matchKey: d.gameId }
        );
    },

    methods: {
        'startGame': SplendorDuelStartGame,
        'usePrivilege': SplendorDuelUsePrivilege,
        'replenishBoard': SplendorDuelReplenishBoard,
        'takeTokens': SplendorDuelTakeTokens,
        'reserveCard': SplendorDuelReserveCard,
        'purchaseCard': SplendorDuelPurchaseCard,
        'resolveSteal': SplendorDuelResolveSteal,
        'resolveMatchingToken': SplendorDuelResolveMatchingToken,
        'selectRoyal': SplendorDuelSelectRoyal,
        'discardTokens': SplendorDuelDiscardTokens,
        'restartGame': SplendorDuelRestartGame,
        'backToLobby': SplendorDuelBackToLobby,
    },

    views: {
        'host-lobby': SplendorDuelHostLobby,
        'client-lobby': SplendorDuelClientLobby,
        'mainpage': SplendorDuelMainPage,
    }
};

export default SplendorDuelRule;
