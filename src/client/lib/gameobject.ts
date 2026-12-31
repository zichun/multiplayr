/*
 *
 * gameobject.ts
 *
 * The GameObject class manages a rule.
 *
 */

const NAMESPACE_DELIMITER = '_';
const MAX_UNDO_STATES = 5;

export interface UndoHistoryEntry {
    steps: number;          // how many states back this entry is (1 = most recent)
    time: number;           // when the change away from this state happened
    clientId: string | null; // who triggered the change, if it came from a method call
    method: string | null;   // namespaced method that triggered the change
}

import { ClientTransportInterface } from '../../common/interfaces';
import DataExchange from './dxc';
import Session from './session';
import { createSaveFile, getSessionStore, SaveFile } from './savedsessions';
import {
    GameStatsStore,
    getGameDisplayName,
    getStatsStore,
    localizeRecord
} from './gamestats';

import * as DOM from 'react-dom';
import { createRoot } from 'react-dom/client';
import * as React from 'react';

import {
    extendObjClone,
    forEach,
    isArray,
    isFunction
} from '../../common/utils';

import {
    checkReturnMessage,
    forwardReturnMessage,
    returnError,
    returnSuccess
} from '../../common/messages';

import {
    CallbackType,
    DataStoreType,
    ReturnPacketType,
    GameRuleInterface,
    ViewCallbackType,
    GameOutcomeReport,
    GameRecord,
    GameRecordPayload,
    GameRecordPlayer
} from '../../common/interfaces';

export class GameObject {

    protected clientId: string;
    protected roomId: string;
    protected isHost: boolean;
    protected container: any;
    protected rule: GameRuleInterface;
    protected ruleName: string; // MPRULES key the root was hosted with
    private autosaveSuspended = false;

    // Undo history (root host only). Each entry is a state the game was in
    // before a change; `lastState` is the state as of the last tick.
    private undoHistory: { state: string, time: number, clientId: string | null, method: string | null }[] = [];
    private lastState: string | null = null;
    private lastClientsKey: string | null = null;
    private pendingAction: { clientId: string, method: string } | null = null;
    private methodDepth = 0;
    private restoringHistory = false;

    // Match timing & automatic game-result propagation (root GameObject only).
    private matchId: string | null = null;
    private matchStartedAt: number | null = null;
    private matchSegmentStartedAt: number | null = null;
    private matchAccumulatedMs = 0;
    private matchSeq = 0;
    private matchActive = false;
    private matchEnded = false;
    private lastMatchKey: string | number | undefined = undefined;
    private recordedResults: GameRecordPayload[] = [];
    private statsStoreOverride: GameStatsStore | null | undefined = undefined;
    private onGameResultCallback: ((record: GameRecord) => void) | null = null;

    private namespace: string;
    private parent: GameObject;
    private hasDelta: boolean;

    private setupRuleCalled: boolean;
    private onDataChange: any;
    private methods: any;
    private views: any;
    private dataStore: DataStoreType;
    private clients: string[];
    private clientsData: {
        [clientId: string]: {
            ready: boolean,
            active: boolean,
            dataStore: DataStoreType
        }
    };
    private reactProps: {
        [clientId: string]: {
            __view?: string,
            props?: any
        }
    };
    private plugins: { [ruleName: string]: GameObject };
    private playerData: any;
    private reactRoots: WeakMap<Element, any>; // Cache for React 19 roots

    protected session: Session;
    protected dxc: DataExchange;
    protected MP: any;

    constructor(
        transport: ClientTransportInterface, // Transport object
        container?: any, // (optional) DOM object to render views in.
        namespace?: string, // (optional) namespace string for all variables and methods
        parent?: GameObject // (optional) parent MPGameObject
    ) {
        if (!namespace) {
            namespace = '';
        }

        if (parent === undefined) {
            const session = new Session(transport);
            const dxc = new DataExchange(session);
            this.dxc = dxc;
            this.session = session;
            this.dxc.setGameObject(this);
            this.isHost = false;
            this.clientId = transport.getClientId();
            if (!this.parent && container) {
                localStorage.setItem('clientId', this.clientId);
            }
        } else {
            this.parent = parent;
            this.dxc = parent.dxc;
            this.roomId = parent.roomId;
            this.isHost = parent.isHost;
            this.clientId = parent.clientId;
        }

        this.container = container;
        this.namespace = namespace;

        this.hasDelta = true;

        //
        // Set Special variables
        //

        return this;
    }

    public rehost(
        ruleName: string,
        rule: GameRuleInterface,
        roomId: string,
        clientId: string,
        gameState: string,
        cb?: CallbackType<ReturnPacketType>
    ) {
        this.isHost = true;
        this.ruleName = ruleName;
        // Don't let the blank initial state overwrite the saved session, and keep
        // the save intact if restoring it fails.
        this.autosaveSuspended = true;

        this.dxc.rehost(
            ruleName,
            roomId,
            clientId,
            (res: ReturnPacketType) => {
                if (!res.success) {
                    this.isHost = false;
                    return forwardReturnMessage(res, cb);
                }

                if (!this.parent && this.container) {
                    localStorage.setItem('ruleName', ruleName);
                    localStorage.setItem('roomId', roomId);
                    localStorage.setItem('clientId', clientId);
                }

                this.roomId = roomId;
                this.setupRule(rule);
                if (!this.parent) {
                    this.tick();
                }

                this.setState(gameState);
                // The blank pre-restore state isn't something to undo back to.
                this.undoHistory = [];
                this.autosaveSuspended = false;
                this.autosave();

                return forwardReturnMessage(res, cb);
            });
    }

    public host(
        ruleName: string,
        rule: GameRuleInterface,
        cb?: CallbackType<ReturnPacketType>
    ) {

        this.isHost = true;
        this.ruleName = ruleName;

        this.dxc.host(ruleName, (res) => {

            if (!checkReturnMessage(res, 'roomId', cb)) {
                this.isHost = false;
                return;
            }

            if (!this.parent && this.container) {
                localStorage.setItem('ruleName', ruleName);
                localStorage.setItem('roomId', res.message);
            }

            this.roomId = res.message;
            this.setupRule(rule);
            if (!this.parent) {
                this.tick();
            }

            return forwardReturnMessage(res, cb);
        });
    }

    public rejoin(
        roomId: string,
        clientId: string,
        cb?: CallbackType<ReturnPacketType>
    ) {
        this.dxc.rejoin(roomId, clientId, (res: ReturnPacketType) => {
            if (!checkReturnMessage(res, 'rule', cb)) {
                return;
            }

            this.clientId = clientId;
            this.roomId = roomId;
            this.ruleName = res.message;
            this.isHost = false;

            return forwardReturnMessage(res, cb);
        });
    }

    public join(
        roomId: string,
        cb?: CallbackType<ReturnPacketType>
    ) {
        this.dxc.join(roomId, (res: ReturnPacketType) => {
            if (!checkReturnMessage(res, 'rule', cb)) {
                return;
            }

            this.roomId = roomId;
            this.ruleName = res.message;
            this.isHost = false;

            return forwardReturnMessage(res, cb);
        });
    }

    public setupRule(
        rule: GameRuleInterface
    ) {
        if (this.setupRuleCalled) {
            throw (new Error('setupRule can only be called once'));
        }

        this.rule = rule;

        this.setupRuleCalled = true;

        this.onDataChange = rule.onDataChange;
        this.methods = rule.methods;
        this.views = rule.views;
        this.MP = GameObject.SetupMPObject(rule.methods, this.isHost, this, this.namespace);
        const localMpPlugins = {};

        if (this.isHost) {
            this.dataStore = GameObject.CreateStore(rule.globalData, this);

            this.clients = [];
            this.clientsData = {};
            this.reactProps = {};
            this.reactProps[this.clientId] = {};

            this.playerData = rule.playerData;
        }

        this.plugins = {};
        this.reactRoots = new WeakMap(); // Initialize React 19 roots cache
        const prefix = this.namespace === '' ? '' : this.namespace + NAMESPACE_DELIMITER;

        if (this.parent) {
            this.MP.parent = this.parent.MP;
        }

        if (rule.plugins) {
            forEach(rule.plugins, (plugin) => {

                if (typeof plugin !== 'string' || plugin.match(/[^a-zA-Z]/)) {
                    throw (new Error('Invalid plugin name: namespace must be purely alpha'));
                }

                this.plugins[plugin] = new GameObject(
                    null, this.container, prefix + plugin, this
                );

                this.plugins[plugin].setupRule(rule.plugins[plugin]);
                localMpPlugins[plugin] = this.plugins[plugin].MP;
            });
        }
        this.MP.plugins = localMpPlugins;

        if (!this.isHost && !this.parent) {
            this.dxc.clientReady();
        }
    }

    public getClientId() {
        return this.clientId;
    }

    public getRootSession(): Session {
        if (this.parent) {
            return this.parent.getRootSession();
        }
        return this.session;
    }

    public hasAncestorPlugin(pluginName: string): boolean {
        if (this.plugins[pluginName] !== undefined) {
            return true;
        }
        if (this.parent) {
            return this.parent.hasAncestorPlugin(pluginName);
        }
        return false;
    }

    public getAncestorPlugin(pluginName: string): GameObject | undefined {
        if (this.plugins[pluginName] !== undefined) {
            return this.plugins[pluginName];
        }
        if (this.parent) {
            return this.parent.getAncestorPlugin(pluginName);
        }
        return undefined;
    }

    public getLobbyPlayersInfo() {
        if (!this.isHost) {
            throw (new Error('Only host can call getLobbyPlayersInfo'));
        }

        const getRootGameObj = (go: GameObject): GameObject => {
            if (go.parent) return getRootGameObj(go.parent);
            return go;
        };
        const rootGo = getRootGameObj(this);
        const lobbyPlugin = this.getAncestorPlugin('lobby');
        
        const info = [];
        const clients = rootGo.clients || [];
        
        for (let i = 0; i < clients.length; i++) {
            const clientId = clients[i];
            const clientStore = rootGo.clientsData[clientId];
            const isConnected = clientStore ? clientStore.dataStore('__isConnected').getValue() : false;
            
            let name = `Client ${i + 1}`;
            let icon = 6; // default user-circle index
            let accent = '';
            
            if (lobbyPlugin) {
                try {
                    name = lobbyPlugin.getPlayerData(clientId, 'name') || name;
                    const iconVal = lobbyPlugin.getPlayerData(clientId, 'icon');
                    if (typeof iconVal === 'number') {
                        icon = iconVal;
                    }
                    accent = lobbyPlugin.getPlayerData(clientId, 'accent') || '';
                } catch (e) {
                    console.error('Error querying lobby player data', e);
                }
            }
            
            info.push({
                clientId,
                name,
                icon,
                accent,
                isConnected
            });
        }
        
        return info;
    }

    public getPlayers(): string[] {
        const getRootGameObj = (go: GameObject): GameObject => {
            if (go.parent) return getRootGameObj(go.parent);
            return go;
        };
        const rootGo = getRootGameObj(this);
        const lobbyPlugin = this.getAncestorPlugin('lobby') || (this.plugins && this.plugins['lobby']);

        if (lobbyPlugin) {
            try {
                const playerOrder = lobbyPlugin.getData('playerOrder');
                if (Array.isArray(playerOrder) && playerOrder.length > 0) {
                    return playerOrder.slice();
                }
            } catch (e) {
                // lobby plugin might not have initialized playerOrder yet
            }
        }

        const showHost = this.rule ? !!this.rule.hostAsPlayer : (rootGo.rule ? !!rootGo.rule.hostAsPlayer : false);
        const hostId = (rootGo.getRootSession() && rootGo.getRootSession().getHostId()) || rootGo.clientId;
        const players: string[] = showHost ? [hostId] : [];
        const clients = rootGo.clients || [];
        for (let i = 0; i < clients.length; i++) {
            players.push(clients[i]);
        }
        return players;
    }

    public reorderClients(newClientsOrder: string[]) {
        if (!this.isHost) {
            throw (new Error('Only host can reorder clients'));
        }
        const getRootGameObj = (go: GameObject): GameObject => {
            if (go.parent) return getRootGameObj(go.parent);
            return go;
        };
        const rootGo = getRootGameObj(this);
        rootGo.applyClientsOrder(newClientsOrder);
    }

    private applyClientsOrder(newClientsOrder: string[]) {
        if (this.clients) {
            const valid: string[] = [];
            newClientsOrder.forEach(id => {
                if (this.clients.indexOf(id) !== -1 && valid.indexOf(id) === -1) {
                    valid.push(id);
                }
            });
            this.clients.forEach(id => {
                if (valid.indexOf(id) === -1) {
                    valid.push(id);
                }
            });
            this.clients = valid;
        }
        forEach(this.plugins, (plugin) => {
            this.plugins[plugin].applyClientsOrder(newClientsOrder);
        });
    }

    public disconnectClientDevice(clientId: string, cb?: (res?: any) => void) {
        if (!this.isHost) {
            throw (new Error('Only host can disconnect client devices'));
        }
        const rootSession = this.getRootSession();
        if (rootSession) {
            rootSession.disconnectClientDevice(clientId, cb);
        } else if (isFunction(cb)) {
            cb({ success: false, message: 'No active session to disconnect through.' });
        }
    }

    /**
     * Detailed network diagnostics from the root session's transport, or null when the
     * transport does not provide them (e.g. socket.io / local transports).
     */
    public getNetworkDiagnostics(): Promise<any> | null {
        const rootSession = this.getRootSession();
        const transport: any = rootSession ? rootSession.getTransport() : null;
        if (!transport || typeof transport.getDiagnostics !== 'function') {
            return null;
        }
        return transport.getDiagnostics();
    }

    /** Re-run the TURN reachability probe, or null when unsupported. */
    public retestTurnServers(): Promise<any> | null {
        const rootSession = this.getRootSession();
        const transport: any = rootSession ? rootSession.getTransport() : null;
        if (!transport || typeof transport.probeTurnServers !== 'function') {
            return null;
        }
        return transport.probeTurnServers();
    }

    public getConnectionInfo() {
        const rootSession = this.getRootSession();
        const transport = rootSession ? rootSession.getTransport() : null;
        const isHost = rootSession ? rootSession.isHost() : false;
        
        if (!isHost) {
            // Client session
            const connected = transport ? transport.isConnected() : false;
            return {
                isHost: false,
                connected: connected,
                status: connected ? 'green' : 'red',
                tooltip: connected ? 'Connected to Host' : 'Disconnected from Host'
            };
        } else {
            // Host session
            const transportConnected = transport ? transport.isConnected() : false;
            if (!transportConnected) {
                return {
                    isHost: true,
                    connected: false,
                    status: 'red',
                    tooltip: 'Hosting mechanism is broken'
                };
            }
            
            // Transport is active, check clients
            const getRootGameObj = (go: GameObject): GameObject => {
                if (go.parent) return getRootGameObj(go.parent);
                return go;
            };
            const rootGo = getRootGameObj(this);
            const clients = rootGo.clients || [];
            
            let allConnected = true;
            let disconnectedCount = 0;
            const totalClients = clients.length;
            
            clients.forEach(clientId => {
                const clientStore = rootGo.clientsData[clientId];
                const isConnectedVal = clientStore ? clientStore.dataStore('__isConnected').getValue() : false;
                if (!isConnectedVal) {
                    allConnected = false;
                    disconnectedCount++;
                }
            });
            
            if (totalClients > 0 && !allConnected) {
                return {
                    isHost: true,
                    connected: true,
                    status: 'yellow',
                    tooltip: `Transport active. ${totalClients - disconnectedCount}/${totalClients} clients connected.`,
                    totalClients,
                    connectedClients: totalClients - disconnectedCount
                };
            } else {
                return {
                    isHost: true,
                    connected: true,
                    status: 'green',
                    tooltip: totalClients === 0 ? 'Hosting. No clients joined yet.' : `Hosting. All ${totalClients} clients connected.`,
                    totalClients,
                    connectedClients: totalClients
                };
            }
        }
    }

    public getMPObject() {
        return this.MP;
    }

    private hasLocalData(
        variable: string
    ) {
        try {
            this.dataStore(variable);
            return true;
        } catch (e) {
            return false;
        }
    }

    private hasPlayerData(
        playerId: string,
        variable: string
    ) {
        try {
            this.clientsData[playerId].dataStore(variable);
            return true;
        } catch (e) {
            return false;
        }
    }

    private setLocalData(
        variable: string,
        value: any
    ) {
        return this.dataStore(variable).setValue(value);
    }

    private getLocalData(
        variable: string
    ) {
        return this.dataStore(variable).getValue();
    }

    private newClient(
        clientId: string
    ) {
        if (this.isHost) {
            if (!this.parent) {
                this.addNewClient(clientId);
                this.dataChange(true);
            }
        }

        return this;
    }

    public clientIsReady(
        clientId: string
    ) {
        if (!this.isHost) {
            throw (new Error('Only host can call clientIsReady'));
        }

        if (!this.parent) {
            console.log('Client[' + clientId + '] is ready');
        }

        this.clientsData[clientId].ready = true;
        this.setPlayerData(clientId, '__isConnected', true);
        this.hasDelta = true;

        forEach(this.plugins, (plugin) => {
            this.plugins[plugin].clientIsReady(clientId);
        });

        if (!this.parent) {
            this.tick();
            // Replay any completed match results from this room so clients that
            // reconnected after game-over still record the outcome.
            if (this.recordedResults.length > 0) {
                this.recordedResults.forEach((rec) => {
                    this.dxc.sendGameResult(clientId, rec);
                });
            }
        }
    }

    public addNewClient(
        clientId: string,
        ready = false
    ) {
        if (!this.isHost) {
            throw (new Error('Only host can call addNewClient'));
        }

        if (!this.parent) {
            console.log('Client[' + clientId + '] connected');
        }

        forEach(this.plugins, (plugin) => {
            this.plugins[plugin].addNewClient(clientId);
        });

        if (this.clients.indexOf(clientId) !== -1) {
            return this.rejoinClient(clientId);
        }

        this.clients.push(clientId);
        this.clientsData[clientId] = {
            ready: ready,
            active: true,
            dataStore: GameObject.CreateStore(this.playerData, this)
        };

        this.reactProps[clientId] = {
            __view: '',
            props: {}
        };

        this.setPlayerData(clientId, '__isConnected', ready);
        this.setPlayerData(clientId, '__clientId', clientId);
        this.hasDelta = true;

        return this;
    }

    private rejoinClient(
        clientId: string
    ) {
        if (this.isHost) {

            if (!this.parent) {
                console.log('Client[' + clientId + '] reconnected');
            }

            if (clientId === this.clientId) {
                return;
            }

            this.clientsData[clientId].ready = false;
            this.clientsData[clientId].active = true;
            this.setPlayerData(clientId, '__isConnected', false);
        }
        return this;
    }

    private disconnectClient(
        clientId: string
    ) {
        if (this.isHost) {

            // The client may already have been removed entirely (e.g. host pressed
            // "Remove"), in which case a late transport 'close' event has nothing to do.
            if (!this.clientsData[clientId]) {
                return this;
            }

            if (!this.parent) {
                console.log('Client[' + clientId + '] disconnected');
            }

            this.setPlayerData(clientId, '__isConnected', false);

            //                this.clients.splice(this.clients.indexOf(clientId), 1);
            this.clientsData[clientId].active = false;
            this.clientsData[clientId].ready = false;

            this.hasDelta = true;
            if (!this.parent) {
                this.tick();
            }

        }
        return this;
    }

    private removeClient(
        clientId: string
    ) {
        if (this.isHost) {
            if (!this.parent) {
                this.rootRemoveClient(clientId);
            } else {
                this.parent.rootRemoveClient(clientId);
            }

            this.hasDelta = true;

            if (!this.parent) {
                this.tick();
            }
        }

        return this;
    }

    private rootRemoveClient(
        clientId: string
    ) {
        if (!this.isHost) {
            throw (new Error('Only host can call addNewClient'));
        }

        //            if (!this.parent) {
        console.log('Client[' + clientId + '] removed');
        //            }

        const clientIndex = this.clients.indexOf(clientId);
        if (clientIndex === -1) {
            // Already removed; avoid splice(-1) which would drop an unrelated client.
            return this;
        }

        forEach(this.plugins, (plugin) => {
            this.plugins[plugin].rootRemoveClient(clientId);
        });

        this.clients.splice(clientIndex, 1);
        delete this.clientsData[clientId];

        return this;
    }

    private processTick() {
        let changed = false;

        if (this.isHost) {
            forEach(this.plugins, (plugin) => {
                if (this.plugins[plugin].processTick()) {
                    changed = true;
                }
            });

            if ((changed || this.hasDelta) &&
                isFunction(this.onDataChange)) {

                this.hasDelta = false;
                const render = this.onDataChange(this.MP, this.rule);

                if (!this.parent) {
                    this.checkMatchStats();
                }

                if (!this.parent && this.container) {
                    this.autosave();
                }

                if (this.parent) {
                    forEach(this.reactProps, (client) => {
                        this.parent.setViewProps(
                            client,
                            getLastNamespace(this.namespace),
                            this.reactProps[client]);
                    });
                }

                if (render && !this.parent) {
                    this.renderViews();
                }

                changed = true;
            }
            if (!this.parent) {
                this.recordHistory();
            }
        } else {
            // todo: proper convention for error
            // or better still, don't expose this to client in the first place
        }

        return changed;
    }

    /**
     * Root host only: snapshot the state after a tick, and if it differs from
     * the previous tick's state, push the previous one onto the undo history.
     * Ticks from nested method calls are skipped so that only whole moves are
     * recorded, never a half-applied method.
     */
    private recordHistory() {
        if (this.methodDepth > 0) {
            return;
        }

        const state = this.getState();
        const clientsKey = this.clients.slice().sort().join(',');

        if (this.lastClientsKey !== null && clientsKey !== this.lastClientsKey) {
            // Joins/removals change the shape of the state; restoring across
            // them would resurrect or orphan players, so start afresh.
            this.undoHistory = [];
        } else if (!this.restoringHistory && this.lastState !== null && state !== this.lastState) {
            this.undoHistory.push({
                state: this.lastState,
                time: Date.now(),
                clientId: this.pendingAction ? this.pendingAction.clientId : null,
                method: this.pendingAction ? this.pendingAction.method : null
            });
            if (this.undoHistory.length > MAX_UNDO_STATES) {
                this.undoHistory.shift();
            }
        }

        this.lastState = state;
        this.lastClientsKey = clientsKey;
        this.pendingAction = null;
    }

    private getRootGameObject(): GameObject {
        return this.parent ? this.parent.getRootGameObject() : this;
    }

    /**
     * Undo states available to the host, most recent first.
     */
    public getUndoHistory(): UndoHistoryEntry[] {
        if (!this.isHost) {
            throw (new Error('Only host can view undo history'));
        }
        const root = this.getRootGameObject();
        const count = root.undoHistory.length;
        return root.undoHistory.map((entry, i) => ({
            steps: count - i,
            time: entry.time,
            clientId: entry.clientId,
            method: entry.method
        })).reverse();
    }

    /**
     * Revert the game `steps` states back (1 = undo the latest change).
     * States newer than the target are discarded.
     */
    public undo(steps = 1): boolean {
        if (!this.isHost) {
            throw (new Error('Only host can undo'));
        }
        const root = this.getRootGameObject();
        if (steps < 1 || steps > root.undoHistory.length) {
            return false;
        }

        const target = root.undoHistory[root.undoHistory.length - steps];
        root.undoHistory = root.undoHistory.slice(0, root.undoHistory.length - steps);

        root.restoringHistory = true;
        try {
            root.setState(target.state);
        } finally {
            root.restoringHistory = false;
        }
        return true;
    }

    private tick() {
        if (this.isHost) {
            if (this.parent) {
                return this.parent.tick();
            } else {
                return this.processTick();
            }
        }
        return false;
    }

    protected dataChange(
        forceTick: boolean
    ) {
        if (this.isHost) {

            this.hasDelta = true;

            if (this.parent) {
                this.parent.dataChange(false);
            }

            if (forceTick) {
                this.tick();
            }

        } else {
            throw (new Error('Invalid call'));
        }

        return this;
    }

    private renderViews() {
        if (this.parent) {
            throw (new Error('Only top level gameobject can render views'));
        }

        const promises = [];
        forEach(this.reactProps, (client) => {
            if (this.reactProps[client].__view) {
                promises.push(this.qHostSetView(client, this.reactProps[client].__view, this.reactProps[client], this.container));
            }
        });

        Promise.all(promises)
            .then((results) => {
                return true;
            })
            .catch(console.error);
    }

    private getView(displayName: string) {
        // todo: re-write this. this should be the corresponding getter for setView
        return this.views[displayName];
    }

    private propagateProps(
        props?: any
    ) {
        props = props || {};

        if (this.reactProps === undefined) {
            this.reactProps = {};
        }

        if (this.reactProps[this.clientId] === undefined) {
            this.reactProps[this.clientId] = {};
        }

        this.reactProps[this.clientId] = props;

        forEach(this.plugins, (plugin) => {
            if (props.hasOwnProperty(plugin)) {
                this.plugins[plugin].propagateProps(props[plugin]);
            }
        });
    }

    private viewCallback: ViewCallbackType;
    public setViewCallback(
        callback: ViewCallbackType
    ) {
        this.viewCallback = callback;
    }

    public hostSetView(
        clientId: string,
        displayName: string,
        props: any,
        container: any,
        cb?: CallbackType<ReturnPacketType>
    ) {
        props = props || {};

        if (this.isHost === false && clientId !== this.clientId) {
            return returnError(cb, 'only host can set views');
        }

        if (container && !this.isHost) {
            this.propagateProps(props);
        }

        if (clientId === null || clientId === this.clientId) {
            // this means that clientId matches request. we'll go ahead to render the view

            if (this.views[displayName] !== undefined) {
                if (this.viewCallback !== undefined) {
                    this.viewCallback(displayName, props);
                }

                // we have this view
                const view = this.runReactView(displayName, props);
                if (container) {
                    // Use React 19 createRoot API
                    let root = this.reactRoots.get(container);
                    if (!root) {
                        root = createRoot(container);
                        this.reactRoots.set(container, root);
                    }
                    root.render(view);
                    return view;
                } else {
                    // todo: hackish. abstract out as a sync op
                    return view;
                }
            } else {
                // we'll forward it to a plugin
                const splits = getFirstNamespace(displayName);
                const namespace = splits[0];

                if (!namespace || this.plugins[namespace] === undefined) {
                    throw (new Error('No such views: ' + displayName));
                } else {
                    return this.plugins[namespace].hostSetView(
                        clientId,
                        splits[1],
                        props[namespace],
                        container,
                        cb);
                }
            }
        } else {
            // Not me. forward request to client
            if (this.clientsData[clientId] !== undefined &&
                this.clientsData[clientId].active &&
                this.clientsData[clientId].ready) {

                this.dxc.setView(clientId, displayName, props, cb);
            }
        }

        return this;
    }

    private qHostSetView(
        clientId: string,
        displayName: string,
        props: any,
        container: any,
        cb?: CallbackType<ReturnPacketType>
    ) {
        return new Promise((resolve, reject) => {
            const args = [];

            this.hostSetView(
                clientId,
                displayName,
                props,
                container,
                (res) => {
                    if (!res.success) {
                        reject(new Error(res.message));
                    } else {
                        resolve(res.message);
                    }
                });

        });
    }

    private runReactView(
        reactDisplayName: string,
        props: any
    ) {
        const reactClass = this.getView(reactDisplayName);

        props = props || {};
        props.MP = this.MP;

        return React.createElement(reactClass, props);
    }

    private execMethod(
        fromClientId: string,
        method: string,
        args: any
    ) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can invoke methods'));
        }

        if (this.methods[method] !== undefined) {

            const execMethodsCallArgs = [this.MP, fromClientId];
            let i = 0;

            for (i = 0; i < args.length; i = i + 1) {
                execMethodsCallArgs.push(args[i]);
            }

            const root = this.getRootGameObject();
            if (root.methodDepth === 0) {
                const prefix = this.namespace === '' ? '' : this.namespace + NAMESPACE_DELIMITER;
                root.pendingAction = { clientId: fromClientId, method: prefix + method };
            }

            let tr;
            root.methodDepth = root.methodDepth + 1;
            try {
                tr = this.methods[method].apply(this.MP, execMethodsCallArgs);
            } finally {
                root.methodDepth = root.methodDepth - 1;
            }
            this.tick();

            return tr;
        } else {
            // we'll forward it to a plugin
            const splits = getFirstNamespace(method);
            const namespace = splits[0];

            if (!namespace || this.plugins[namespace] === undefined) {
                throw (new Error('No such method: ' + method));
            } else {
                return this.plugins[namespace].execMethod(fromClientId, splits[1], args);
            }
        }
    }

    ///
    /// Methods that will be exposed to game rules
    ///

    private getData(
        variable: string
    ) {
        if (this.isHost) {
            if (this.hasLocalData(variable)) {
                return this.getLocalData(variable);
            } else {
                const splits = getFirstNamespace(variable);
                const namespace = splits[0];

                if (!namespace || this.plugins[namespace] === undefined) {
                    throw (new Error('Variable [' + variable + '] does not exists'));
                } else {
                    return this.plugins[namespace].getData(splits[1]);
                }
            }
        } else {
            throw (new Error('Only host can get data'));
        }
    }

    private setData(
        variable: string,
        value: any
    ) {
        if (this.isHost) {
            // Current scope is host, and so data belongs to self
            if (this.hasLocalData(variable)) {
                return this.setLocalData(variable, value);
            } else {
                const splits = getFirstNamespace(variable);
                const namespace = splits[0];

                if (!namespace || this.plugins[namespace] === undefined) {
                    throw (new Error('Variable [' + variable + '] does not exists'));
                } else {
                    this.plugins[namespace].setData(splits[1], value);
                }
            }
        } else {
            throw (new Error('Only host can set data'));
        }

        return this;
    }

    public getPlayerData(
        playerId: string,
        variable: string
    ) {
        let i = 0;

        if (this.isHost === false) {
            throw (new Error('Only host can get player data'));
        } else {

            if (this.clientsData[playerId] === undefined) {
                throw (new Error('Client [' + playerId + '] does not exists'));
            }

            const getVariable = (variable: string) => {
                if (this.hasPlayerData(playerId, variable)) {
                    return this.clientsData[playerId].dataStore(variable).getValue();
                } else {
                    const splits = getFirstNamespace(variable);
                    const namespace = splits[0];

                    if (!namespace || this.plugins[namespace] === undefined) {
                        throw (new Error('Variable [' + variable + '] does not exists'));
                    } else {
                        return this.plugins[namespace].getPlayerData(playerId, splits[1]);
                    }
                }
            };

            if (isArray(variable)) {
                const tr = {};
                for (i = 0; i < variable.length; i = i + 1) {
                    tr[variable[i]] = getVariable(variable[i]);
                }
                return tr;
            } else {
                return getVariable(variable);
            }

        }
    }

    private setPlayerData(
        playerId: string,
        variable: string,
        value: any
    ) {
        if (this.isHost === false) {
            throw (new Error('Only host can set player data'));
        } else {
            if (this.clientsData[playerId] === undefined) {
                throw (new Error('Client [' + playerId + '] does not exists'));
            } else if (this.clientsData[playerId].active === false) {
                // todo: think about disconnection implication
                throw (new Error('Client [' + playerId + '] has disconnected'));
            } else {
                if (this.hasPlayerData(playerId, variable)) {
                    return this.clientsData[playerId].dataStore(variable).setValue(value);
                } else {
                    const splits = getFirstNamespace(variable);
                    const namespace = splits[0];

                    if (!namespace || this.plugins[namespace] === undefined) {
                        throw (new Error('Variable [' + variable + '] does not exists'));
                    } else {
                        this.plugins[namespace].setPlayerData(playerId, splits[1], value);
                    }
                }
            }
        }

        return this;
    }

    ///
    /// Views related methods.
    ///

    public setView(
        clientId: string,
        view: string
    ) {
        if (this.isHost) {
            this.setViewProps(clientId, '__view', view);
        } else {
            throw (new Error('Only host can call setView'));
        }
        return this;
    }

    private setViewProps(
        clientId: string,
        key: string,
        value: any
    ) {
        // todo: maybe expose this API only for ondatachange, to enforce data drivenness
        if (this.isHost) {
            this.reactProps[clientId][key] = value;
        } else {
            throw (new Error('Only host can call setViewProps'));
        }

        return this;
    }

    private getPluginView(
        subView: string,
        viewName: string,
        extendProps?: any,
        props?: any
    ) {
        props = props || (this.reactProps && this.reactProps[this.clientId]);

        if (this.plugins[subView] !== undefined) {
            const it = this.plugins[subView];
            const extendedProps = props[subView];

            const newProps = extendObjClone(extendedProps, extendProps, true);

            return it.hostSetView(
                it.clientId,
                viewName,
                newProps,
                false);

        } else {
            const splits = getFirstNamespace(subView);
            const namespace = splits[0];

            if (!namespace || this.plugins[namespace] === undefined) {
                throw (new Error('Plugin [' + namespace + '] does not exists'));
            } else {
                return this.plugins[namespace].getPluginView(
                    splits[1],
                    viewName,
                    extendProps,
                    props[namespace]);
            }
        }
    }

    private getPluginSetView(
        subView: string,
        props?: any
    ) {
        props = props || (this.reactProps && this.reactProps[this.clientId]);

        if (this.plugins[subView] !== undefined) {
            const it = this.plugins[subView];

            if (props[subView].__view) {
                return it.hostSetView(
                    it.clientId,
                    props[subView].__view,
                    props[subView],
                    false);
            } else {
                return null;
            }

        } else {
            const splits = getFirstNamespace(subView);
            const namespace = splits[0];

            if (!namespace || this.plugins[namespace] === undefined) {
                throw (new Error('Plugin [' + namespace + '] does not exists'));
            } else {
                return this.plugins[namespace].getPluginSetView(splits[1], props[namespace]);
            }
        }
    }

    private deleteViewProps(
        clientId: string,
        key: string
    ) {
        delete this.reactProps[clientId][key];
        return this;
    }

    ///
    /// Players helper functions
    ///

    private playersForEach(
        fn: any // todo: type fn correctly
    ) {
        if (!this.isHost) {
            throw (new Error('Only host can call playersForEach'));
        }

        if (this.parent) {
            this.parent.playersForEach(fn);
        } else {
            this.clients.forEach(fn);
        }

        return this;
    }

    private playersCount() {
        if (!this.isHost) {
            throw (new Error('Only host can call playersCount'));
        }

        if (this.parent) {
            return this.parent.playersCount();
        } else {
            return this.clients.length;
        }
    }

    private getPlayersData(
        variable: string
    ) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can accumulate all players data'));
        }

        const cnter = this.clients.length;
        const accumulatedResults = {};

        this.clients.forEach((client, i) => {
            accumulatedResults[i] = this.getPlayerData(client, variable);
        });

        return accumulatedResults;
    }

    ///
    /// Methods to serialize and deserialize a game's state.
    ///

    private getHostStore() {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can serialize state'));
        }
        const store = {};

        forEach(this.rule.globalData, (variable) => {
            store[variable] = this.dataStore(variable).getValue();
        });

        return store;
    }

    private getClientsStore() {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can get clients\' store'));
        }

        const clientsStore = {};
        forEach(this.clientsData, (clientId, playerStore) => {
            const store = {};

            forEach(this.rule.playerData, (variable) => {
                store[variable] = playerStore.dataStore(variable).getValue();
            });

            clientsStore[clientId] = store;
        });

        return clientsStore;
    }

    private getPluginsStore() {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can get pluginsStore'));
        }
        const pluginsStore = {};

        forEach(this.plugins, (pluginName, plugin) => {
            pluginsStore[pluginName] = plugin.getState();
        });

        return pluginsStore;
    }

    /**
     * Override the stats store used by this GameObject (primarily for testing).
     * Pass `null` to disable persistence.
     */
    public setStatsStore(store: GameStatsStore | null) {
        this.statsStoreOverride = store;
    }

    /**
     * Register a callback notified whenever this device records a completed match
     * (either as host or upon receiving a propagated result from the host).
     */
    public setGameResultCallback(cb: ((record: GameRecord) => void) | null) {
        this.onGameResultCallback = cb;
    }

    /**
     * Completed match payloads recorded in the current room session (host only).
     */
    public getRecordedResults(): GameRecordPayload[] {
        const root = this.getRootGameObject();
        return root.recordedResults.slice();
    }

    /**
     * Client-side entry point invoked by DXC when the host propagates a completed
     * game's statistics record.
     */
    public receiveGameResult(payload: GameRecordPayload) {
        if (!payload || !payload.matchId) {
            return;
        }
        this.persistGameResult(payload, false);
    }

    private resolveStatsStore(): GameStatsStore | null {
        if (this.statsStoreOverride !== undefined) {
            return this.statsStoreOverride;
        }
        if ((this.ruleName && this.ruleName.endsWith('-debug')) ||
            (this.rule && this.rule.name === 'debugger')) {
            return null;
        }
        if (!this.container) {
            return null;
        }
        return getStatsStore();
    }

    private persistGameResult(payload: GameRecordPayload, wasHost: boolean) {
        const localized = localizeRecord(payload, this.clientId || null, wasHost, Date.now());
        const store = this.resolveStatsStore();
        if (store) {
            store.queue(localized);
        }
        if (this.onGameResultCallback) {
            try {
                this.onGameResultCallback(localized);
            } catch (e) {
                console.error('onGameResultCallback threw:', e);
            }
        }
    }

    private getCanonicalRuleName(): string {
        const raw = this.ruleName || (this.rule && this.rule.name) || 'unknown';
        return raw.replace(/-debug$/, '');
    }

    private getCurrentActiveDurationMs(now: number = Date.now()): number {
        const seg = this.matchSegmentStartedAt !== null
            ? Math.max(0, now - this.matchSegmentStartedAt)
            : 0;
        return Math.max(0, this.matchAccumulatedMs + seg);
    }

    private startNewMatchTracking(matchKey: string | number | undefined) {
        const now = Date.now();
        this.matchSeq += 1;
        const rand = Math.random().toString(36).slice(2, 8);
        const roomPart = (this.roomId || 'local').replace(/[^a-zA-Z0-9_-]/g, '');
        this.matchId = `${this.getCanonicalRuleName()}-${roomPart}-${now}-${this.matchSeq}-${rand}`;
        this.matchStartedAt = now;
        this.matchSegmentStartedAt = now;
        this.matchAccumulatedMs = 0;
        this.matchActive = true;
        this.matchEnded = false;
        this.lastMatchKey = matchKey;
    }

    private resetMatchTracking() {
        this.matchId = null;
        this.matchStartedAt = null;
        this.matchSegmentStartedAt = null;
        this.matchAccumulatedMs = 0;
        this.matchActive = false;
        this.matchEnded = false;
        this.lastMatchKey = undefined;
    }

    private isMatchStarted(): boolean {
        const lobbyPlugin = this.plugins && this.plugins['lobby'];
        if (lobbyPlugin) {
            try {
                return !!lobbyPlugin.getData('started');
            } catch (e) {
                return false;
            }
        }
        return Array.isArray(this.clients) && this.clients.length > 0;
    }

    private enrichResultPlayers(players: GameRecordPlayer[]): GameRecordPlayer[] {
        const identityById: { [id: string]: { name: string; icon?: number; accent?: string } } = {};
        const lobbyPlugin = this.plugins && this.plugins['lobby'];
        if (lobbyPlugin) {
            try {
                const hostName = lobbyPlugin.getData('name');
                const hostIcon = lobbyPlugin.getData('icon');
                const hostAccent = lobbyPlugin.getData('accent');
                identityById[this.clientId] = {
                    name: hostName && String(hostName).trim() ? String(hostName).trim() : 'Host',
                    icon: typeof hostIcon === 'number' ? hostIcon : undefined,
                    accent: hostAccent ? String(hostAccent) : undefined
                };
            } catch (e) {
                // ignore if host lobby data unavailable
            }
            (this.clients || []).forEach((cid, i) => {
                try {
                    const name = lobbyPlugin.getPlayerData(cid, 'name');
                    const icon = lobbyPlugin.getPlayerData(cid, 'icon');
                    const accent = lobbyPlugin.getPlayerData(cid, 'accent');
                    identityById[cid] = {
                        name: name && String(name).trim() ? String(name).trim() : `Player ${i + 1}`,
                        icon: typeof icon === 'number' ? icon : undefined,
                        accent: accent ? String(accent) : undefined
                    };
                } catch (e) {
                    // ignore if client data missing
                }
            });
        }

        return (players || []).map((p, idx) => {
            const lobbyInfo = identityById[p.clientId];
            const name = (p.name && String(p.name).trim())
                ? String(p.name).trim()
                : (lobbyInfo ? lobbyInfo.name : `Player ${idx + 1}`);
            const enriched: GameRecordPlayer = {
                ...p,
                name
            };
            if (enriched.icon === undefined && lobbyInfo && lobbyInfo.icon !== undefined) {
                enriched.icon = lobbyInfo.icon;
            }
            if (!enriched.accent && lobbyInfo && lobbyInfo.accent) {
                enriched.accent = lobbyInfo.accent;
            }
            return enriched;
        });
    }

    private buildDefaultResultSummary(report: GameOutcomeReport, players: GameRecordPlayer[]): string {
        if (report.resultSummary) {
            return report.resultSummary;
        }
        if (report.mode === 'cooperative') {
            const base = report.outcome === 'win' ? 'Victory' : (report.outcome === 'loss' ? 'Defeat' : 'Finished');
            if (typeof report.teamScore === 'number') {
                return typeof report.teamScoreMax === 'number'
                    ? `${base} (${report.teamScore}/${report.teamScoreMax})`
                    : `${base} (${report.teamScore})`;
            }
            return base;
        }
        if (report.mode === 'team') {
            if (report.outcome === 'draw') return 'Draw';
            if (report.winningTeam) return `${report.winningTeam} wins`;
            return 'Finished';
        }
        if (report.outcome === 'draw') {
            return 'Draw';
        }
        const winners = players.filter((p) => p.won || p.position === 1);
        if (winners.length === 0) {
            return 'No winner';
        }
        const names = winners.map((w) => w.name || 'Player').join(' & ');
        const scorePart = winners[0].scoreLabel ? ` (${winners[0].scoreLabel})` : '';
        return winners.length === 1
            ? `${names} wins${scorePart}`
            : `${names} tie for 1st${scorePart}`;
    }

    private checkMatchStats() {
        if (!this.isHost || this.parent || !this.rule || typeof this.rule.getGameResult !== 'function') {
            return;
        }

        if (!this.isMatchStarted()) {
            if (this.matchActive) {
                this.resetMatchTracking();
            }
            return;
        }

        let report: GameOutcomeReport | null = null;
        try {
            report = this.rule.getGameResult(this.MP);
        } catch (e) {
            console.error('Error evaluating getGameResult:', e);
            return;
        }

        if (!this.matchActive) {
            this.startNewMatchTracking(report ? report.matchKey : undefined);
        } else if (this.matchEnded && report === null) {
            if (this.restoringHistory) {
                // Host undid from game-over: keep same matchId & resume timer.
                this.matchEnded = false;
                this.matchSegmentStartedAt = Date.now();
            } else {
                // Rematch / Play Again started directly without returning to lobby.
                this.startNewMatchTracking(undefined);
            }
        } else if (
            report !== null &&
            report.matchKey !== undefined &&
            this.lastMatchKey !== undefined &&
            report.matchKey !== this.lastMatchKey
        ) {
            // New match ended with a distinct engine matchKey.
            this.startNewMatchTracking(report.matchKey);
        }

        if (report !== null && !this.matchEnded) {
            const endedAt = Date.now();
            if (this.matchStartedAt === null) {
                this.matchStartedAt = endedAt;
            }
            const durationMs = this.getCurrentActiveDurationMs(endedAt);
            this.matchAccumulatedMs = durationMs;
            this.matchSegmentStartedAt = null;
            this.matchEnded = true;
            this.lastMatchKey = report.matchKey;

            const enrichedPlayers = this.enrichResultPlayers(report.players);
            const canonicalRule = this.getCanonicalRuleName();
            const payload: GameRecordPayload = {
                matchId: this.matchId,
                ruleName: canonicalRule,
                gameName: getGameDisplayName(canonicalRule),
                roomId: this.roomId || '',
                startedAt: this.matchStartedAt,
                endedAt,
                durationMs,
                mode: report.mode,
                players: enrichedPlayers,
                outcome: report.outcome,
                resultSummary: this.buildDefaultResultSummary(report, enrichedPlayers),
                winningTeam: report.winningTeam,
                teamScore: report.teamScore,
                teamScoreMax: report.teamScoreMax,
                details: report.details
            };

            const existingIdx = this.recordedResults.findIndex((r) => r.matchId === payload.matchId);
            if (existingIdx >= 0) {
                this.recordedResults[existingIdx] = payload;
            } else {
                this.recordedResults.push(payload);
            }

            // Record on host device
            this.persistGameResult(payload, true);

            // Propagate to all connected, ready client devices
            (this.clients || []).forEach((cid) => {
                if (this.clientsData[cid] && this.clientsData[cid].active && this.clientsData[cid].ready) {
                    this.dxc.sendGameResult(cid, payload);
                }
            });
        }
    }

    private getStateWithMatchMeta(): string {
        const base = JSON.parse(this.getState());
        base.__matchMeta = {
            matchId: this.matchId,
            matchStartedAt: this.matchStartedAt,
            matchAccumulatedMs: this.getCurrentActiveDurationMs(),
            matchSeq: this.matchSeq,
            matchActive: this.matchActive,
            matchEnded: this.matchEnded,
            lastMatchKey: this.lastMatchKey,
            recordedResults: this.recordedResults
        };
        return JSON.stringify(base);
    }

    private autosave() {
        const store = getSessionStore();
        if (!store || this.autosaveSuspended || !this.ruleName || !this.roomId) {
            return;
        }
        store.queue({
            sessionId: this.roomId,
            ruleName: this.ruleName,
            roomId: this.roomId,
            clientId: this.clientId,
            gameState: this.getStateWithMatchMeta(),
            players: this.getSavePlayerNames()
        });
    }

    private getSavePlayerNames(): string[] {
        try {
            return this.getLobbyPlayersInfo().map((p) => p.name);
        } catch (e) {
            return [];
        }
    }

    /**
     * Snapshot of the whole hosted game in the portable .mpsave format.
     * Callable from any plugin; always captures the root game.
     */
    public getSaveData(): SaveFile {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can save the game'));
        }
        if (this.parent) {
            return this.parent.getSaveData();
        }
        return createSaveFile({
            ruleName: this.ruleName,
            roomId: this.roomId,
            clientId: this.clientId,
            gameState: this.getStateWithMatchMeta(),
            players: this.getSavePlayerNames()
        });
    }

    public getState() {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can get state object'));
        }

        const tr = {
            hostId: this.clientId,
            hostStore: this.getHostStore(),
            clientsStore: this.getClientsStore(),
            pluginsStore: this.getPluginsStore()
        };

        return JSON.stringify(tr);
    }

    private setHostStore(hostStore: any) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can set host state'));
        }

        forEach(this.rule.globalData, (variable) => {
            this.dataStore(variable).setValue(hostStore[variable]);
        });
    }

    private setPluginsStore(
        pluginStore: any,
        mapPlayers = false
    ) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can set plugin state'));
        }

        if (!pluginStore) {
            return;
        }

        forEach(this.plugins, (pluginName, plugin) => {
            if (pluginStore[pluginName] !== undefined && pluginStore[pluginName] !== null) {
                plugin.setState(pluginStore[pluginName], mapPlayers);
            }
        });
    }

    private setClientsStore(
        clientsStore: any,
        mapPlayers = false
    ) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can set clients\' store'));
        }

        if (mapPlayers) {
            let dataCount = 0;
            const clientsMap = {};

            forEach(clientsStore, (clientId, store) => {
                clientsMap[dataCount] = clientId;
                dataCount = dataCount + 1;
            });

            forEach(this.clientsData, (clientId, playerStore) => {
                dataCount = dataCount - 1;
            });

            if (dataCount !== 0) {
                alert('Number connected clients do not match state');
                throw (new Error('Connected clients do not match state'));
            }

            forEach(this.clientsData, (clientId, playerStore) => {
                forEach(this.rule.playerData, (variable) => {
                    playerStore.dataStore(variable).setValue(clientsStore[clientsMap[dataCount]][variable]);
                });
                dataCount = dataCount + 1;
            });
            return;
        }

        forEach(this.clientsData, (clientId, playerStore) => {
            if (!clientsStore.hasOwnProperty(clientId)) {
                throw (new Error('Invalid client store state - no ' + clientId));
            }
            forEach(this.rule.playerData, (variable) => {
                playerStore.dataStore(variable).setValue(clientsStore[clientId][variable]);
            });
        });

        forEach(clientsStore, (clientId, store) => {
            if (!this.clientsData.hasOwnProperty(clientId)) {
                this.addNewClient(clientId, true);

                forEach(this.rule.playerData, (variable) => {
                   this.clientsData[clientId].dataStore(variable).setValue(clientsStore[clientId][variable]);
                });
            }
        });
    }

    public setState(
        stateString: string,
        mapPlayers = false
    ) {
        if (!this.isHost) {
            throw (new Error('Invalid call: only host can set state'));
        }

        if (!stateString || stateString === 'undefined') {
            return;
        }

        const state = JSON.parse(stateString);

        if (!state.hostStore) {
            throw (new Error('Invalid state - no host store'));
        }

        this.setHostStore(state.hostStore);
        this.setClientsStore(state.clientsStore, mapPlayers);
        this.setPluginsStore(state.pluginsStore, mapPlayers);

        if (!this.parent && state.__matchMeta && !this.restoringHistory) {
            const meta = state.__matchMeta;
            this.matchId = typeof meta.matchId === 'string' ? meta.matchId : null;
            this.matchStartedAt = typeof meta.matchStartedAt === 'number' ? meta.matchStartedAt : null;
            this.matchAccumulatedMs = typeof meta.matchAccumulatedMs === 'number' ? Math.max(0, meta.matchAccumulatedMs) : 0;
            this.matchSeq = typeof meta.matchSeq === 'number' ? meta.matchSeq : 0;
            this.matchActive = !!meta.matchActive;
            this.matchEnded = !!meta.matchEnded;
            this.lastMatchKey = meta.lastMatchKey;
            this.matchSegmentStartedAt = this.matchActive && !this.matchEnded ? Date.now() : null;
            this.recordedResults = Array.isArray(meta.recordedResults) ? meta.recordedResults.slice() : [];
        }

        if (!this.parent) {
            this.dataChange(true);
        }
    }

    /**
     * Sets up the object that will be passed to the rule (views and methods)
     *  so that the rule can augment gamestates. Exposes methods such as getData, setData etc.
     */

    protected static SetupMPObject(
        methods: { [methodName: string]: (mb: any, clientId: string, ...args: any[]) => any; },
        isHost: boolean,
        gameObj: GameObject,
        namespace: string
    ) {
        const prefix = namespace ? namespace + '_' : '';
        function hostMethodWrapper(method: string) {
            return function () {
                return gameObj.execMethod(gameObj.clientId, method, arguments);
            };
        }

        function hostExposedMethodWrapper(method: string) {
            return function () {
                return gameObj[method].apply(gameObj, arguments);
            };
        }

        function clientMethodWrapper(method: string) {
            return function () {
                return gameObj.dxc.execMethod(prefix + method, arguments);
            };
        }

        const obj = {
            getView: hostExposedMethodWrapper('getView'),
            getPluginView: hostExposedMethodWrapper('getPluginView'),
            getPluginSetView: hostExposedMethodWrapper('getPluginSetView'),
            clientId: gameObj.clientId,
            hostId: (gameObj.getRootSession() && gameObj.getRootSession().getHostId()) || gameObj.clientId,
            roomId: gameObj.roomId,
            ruleName: gameObj.rule ? gameObj.rule.name : '',
            hostAsPlayer: gameObj.rule ? !!gameObj.rule.hostAsPlayer : false,
            getConnectionInfo: () => gameObj.getConnectionInfo(),
            getNetworkDiagnostics: () => gameObj.getNetworkDiagnostics(),
            retestTurnServers: () => gameObj.retestTurnServers(),
            hasAncestorPlugin: (pluginName: string) => gameObj.hasAncestorPlugin(pluginName),
            getPlayers: hostExposedMethodWrapper('getPlayers')
        };

        forEach(methods, (method) => {
            if (isHost) {
                obj[method] = hostMethodWrapper(method);
            } else {
                obj[method] = clientMethodWrapper(method);
            }
        });

        if (isHost) {
            // todo: views shouldn't be given methods below, even on host.
            //       instead views should call a method defined in the rule instead.
            // Expose methods
            const exposed = ['getData', 'setData', 'getState', 'setState',
                'getPlayerData', 'setPlayerData', 'getPlayersData',
                'setView', 'setViewProps', 'deleteViewProps',
                'playersForEach', 'playersCount',
                'removeClient', 'disconnectClientDevice', 'getLobbyPlayersInfo',
                'getPlayers', 'reorderClients', 'getSaveData',
                'getUndoHistory', 'undo'];
            exposed.forEach((method) => {
                obj[method] = hostExposedMethodWrapper(method);
            });

        }

        return obj;
    }

    protected static CreateStore(
        dataObj: any,
        gameObj: GameObject
    ): DataStoreType {
        const store = {
            __isConnected: true,
            __clientId: null
        };

        forEach(dataObj, (variable) => {
            if (isFunction(dataObj[variable])) {
                store[variable] = dataObj[variable]();
            } else if (dataObj[variable] !== undefined) {
                store[variable] = dataObj[variable];
            }
        });

        /**
         * Exposes local variable store as synchronous operations
         */
        return (variable: string) => {
            if (!store.hasOwnProperty(variable)) {
                throw (new Error('Variable ' + variable + ' is not declared'));
            }

            return {
                getValue: () => {
                    return store[variable];
                },
                setValue: (newValue: any) => {
                    store[variable] = newValue;

                    gameObj.dataChange(false);
                    return newValue;
                }
            };
        };
    }

}

/**
 * Extract out the first namespace
 * e.g "Lobby"_Apple_Car -> "Lobby"
 */
function getFirstNamespace(variable: string) {
    const s = variable.split('_');
    if (s.length === 0) {
        return [null, variable];
    } else {
        const namespace = s[0];
        return [namespace, s.slice(1, s.length).join('_')];
    }
}

function getLastNamespace(variable: string) {
    const s = variable.split('_');
    if (s.length === 0) {
        return variable;
    } else {
        return s[s.length - 1];
    }
}

export default GameObject;
