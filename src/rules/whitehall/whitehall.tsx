/**
 * whitehall.tsx - Whitehall Mystery game rule definition (2-4 players).
 *
 * Hidden information: every client receives a safe projection from
 * WhitehallGameState.view_for(clientId), ensuring Jack's Discovery Locations,
 * current position, trail, and face-down special tiles never leave the host.
 */

import Lobby from '../lobby/lobby';
import Shell from '../gameshell/gameshell';
import { lobbyPeople } from '../lobby/players';
import './whitehall.scss';

import { GameRuleInterface, MPType } from '../../common/interfaces';
import {
    DEFAULT_OPTIONS,
    Phase,
    WhitehallGameState,
    WhitehallOptions,
} from './WhitehallGameState';
import {
    WhitehallActivateSmokerClues,
    WhitehallBackToLobby,
    WhitehallChooseDiscoveries,
    WhitehallChooseJackStart,
    WhitehallExecuteArrest,
    WhitehallJackMove,
    WhitehallLookForClues,
    WhitehallMoveInvestigator,
    WhitehallPassInvestigate,
    WhitehallPlaceInvestigator,
    WhitehallReclaimTile,
    WhitehallRestartGame,
    WhitehallSetJack,
    WhitehallSetOption,
    WhitehallStartGame,
    WhitehallUseBlueBoat,
    WhitehallUseRedAlley,
    WhitehallUseYellowSummon,
} from './WhitehallMethods';
import {
    WhitehallClientLobby,
    WhitehallHostLobby,
    WhitehallMainPage,
} from './views/WhitehallViews';

export const WhitehallRule: GameRuleInterface = {
    name: 'whitehall',
    hostAsPlayer: true,
    plugins: {
        lobby: Lobby,
        gameshell: Shell,
    },
    globalData: {
        gameState: null,
        options: { ...DEFAULT_OPTIONS },
        preferredJack: null,
    },
    playerData: {},
    onDataChange: (mp: MPType) => {
        const options: WhitehallOptions = {
            ...DEFAULT_OPTIONS,
            ...((mp.getData('options') as Partial<WhitehallOptions>) || {}),
        };
        const preferredJack = (mp.getData('preferredJack') as string | null) || null;

        const showLobby = () => {
            const ids = [mp.hostId];
            mp.playersForEach(clientId => ids.push(clientId));
            const people = lobbyPeople(mp, ids);
            const safeJack = preferredJack && ids.indexOf(preferredJack) !== -1 ? preferredJack : null;

            ids.forEach(clientId => {
                mp.setViewProps(clientId, 'options', { ...options });
                mp.setViewProps(clientId, 'preferredJack', safeJack);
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
            gameState = WhitehallGameState.from_data(gameState.data, gameState.playerIds);
            mp.setData('gameState', gameState);
        }
        const g = gameState as WhitehallGameState;
        const people = lobbyPeople(mp, g.playerIds);

        const pushProps = (clientId: string) => {
            const view = g.view_for(clientId);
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
            gameState = WhitehallGameState.from_data(gameState.data, gameState.playerIds);
        }
        const g = gameState as WhitehallGameState;
        const d = g.get_data();
        if (d.phase !== Phase.GameOver || !d.winner) return null;

        const jackWon = d.winner === 'jack';
        const winningTeam = jackWon ? 'Jack' : 'Investigators';
        let details: string | undefined;
        if (d.winReason === 'all_discoveries') details = 'Jack reached all 4 Discovery Locations';
        else if (d.winReason === 'arrested') details = 'Jack was arrested';
        else if (d.winReason === 'trapped') details = 'Jack was cornered with no legal moves';
        else if (d.winReason === 'out_of_moves') details = 'Jack ran out of moves';

        return {
            mode: 'team',
            winningTeam,
            resultSummary: `${winningTeam} win`,
            details,
            players: g.playerIds.map((clientId: string) => {
                const isJack = clientId === d.jackId;
                return {
                    clientId,
                    team: isJack ? 'Jack' : 'Investigators',
                    won: isJack ? jackWon : !jackWon
                };
            }),
            matchKey: d.gameId
        };
    },

    methods: {
        startGame: WhitehallStartGame,
        setOption: WhitehallSetOption,
        setJack: WhitehallSetJack,
        chooseDiscoveries: WhitehallChooseDiscoveries,
        placeInvestigator: WhitehallPlaceInvestigator,
        chooseJackStart: WhitehallChooseJackStart,
        reclaimTile: WhitehallReclaimTile,
        jackMove: WhitehallJackMove,
        moveInvestigator: WhitehallMoveInvestigator,
        useYellowSummon: WhitehallUseYellowSummon,
        useBlueBoat: WhitehallUseBlueBoat,
        useRedAlley: WhitehallUseRedAlley,
        activateSmokerClues: WhitehallActivateSmokerClues,
        lookForClues: WhitehallLookForClues,
        executeArrest: WhitehallExecuteArrest,
        passInvestigate: WhitehallPassInvestigate,
        restartGame: WhitehallRestartGame,
        backToLobby: WhitehallBackToLobby,
    },

    views: {
        'host-lobby': WhitehallHostLobby,
        'client-lobby': WhitehallClientLobby,
        mainpage: WhitehallMainPage,
    },
};

export default WhitehallRule;
