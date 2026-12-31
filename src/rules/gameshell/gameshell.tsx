/**
 * gameshell.ts
 */

import * as React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Sound from 'react-sound';

//import { Panel } from 'office-ui-fabric-react/lib/Panel';
//import { Button } from 'office-ui-fabric-react/lib/Button';

import './shell.scss';
import { icons } from '../lobby/LobbyView';

import {
    GameRuleInterface,
    MPType,
    ViewPropsInterface
} from '../../common/interfaces';

import { forEach } from '../../common/utils';
import { SaveFile, saveFileName } from '../../client/lib/savedsessions';
import type { UndoHistoryEntry } from '../../client/lib/gameobject';
import type { NetworkDiagnostics } from '../../common/interfaces';
import {
    ClientNetworkView,
    DiagnosticsPoller,
    NetworkPanel,
    RouteBadge,
    isElementVisible
} from './NetworkStatus';

export interface ToastNotification {
    id: string;
    message: string;
    bgColor?: string;
    sound?: string;
    duration?: number;
}

interface HostShellMainInterface extends ViewPropsInterface {
    links: any,
    currentView?: string,
    topBarContent?: any,
    gameName?: string,
    toastNotification?: ToastNotification | null,
    roomClassName?: string,
    /** Ask the shell to switch tab; it switches once per new `id` (e.g. a button on one tab that leads to another). */
    requestView?: { view: string, id: number | string } | null
}

interface HostShellMainState {
    currentView: string;
    toast: {
        id: string;
        message: string;
        bgColor: string;
        fadingOut: boolean;
    } | null;
    soundToPlay: string | null;
    soundKey: string | null;
}

interface HostShellMainPanelInterface extends ViewPropsInterface {
    links: any,
    setView: any,
    currentView: string
}

export const Shell: GameRuleInterface = {

    name: 'gameshell',

    plugins: {},
    methods: {},

    globalData: {},
    playerData: {},

    onDataChange: (mp: MPType) => {
        return false;
    },

    views: {
        'HostShell-Main': class extends React.Component<HostShellMainInterface, HostShellMainState> {
            private toastTimer: any = null;
            private fadeTimer: any = null;

            constructor (props: HostShellMainInterface) {
                super(props);
                this.state = {
                    currentView: 'home',
                    toast: null,
                    soundToPlay: null,
                    soundKey: null
                };
            }

            componentDidMount() {
                if (this.props.toastNotification) {
                    this.triggerToast(this.props.toastNotification);
                }
            }

            componentDidUpdate(prevProps: HostShellMainInterface) {
                const { toastNotification } = this.props;
                if (toastNotification && toastNotification.id !== prevProps.toastNotification?.id) {
                    this.triggerToast(toastNotification);
                }
                const req = this.props.requestView;
                if (req && req.id !== prevProps.requestView?.id && this.props.links && this.props.links[req.view]) {
                    this.setState({ currentView: req.view });
                }
            }

            componentWillUnmount() {
                if (this.toastTimer) clearTimeout(this.toastTimer);
                if (this.fadeTimer) clearTimeout(this.fadeTimer);
            }

            private triggerToast(toastNotification: ToastNotification) {
                if (this.toastTimer) clearTimeout(this.toastTimer);
                if (this.fadeTimer) clearTimeout(this.fadeTimer);

                const message = toastNotification.message;
                const bgColor = toastNotification.bgColor || '#2c3e50';
                const sound = toastNotification.sound || null;
                const duration = toastNotification.duration !== undefined ? toastNotification.duration : 3000;

                this.setState({
                    toast: {
                        id: toastNotification.id,
                        message,
                        bgColor,
                        fadingOut: false
                    },
                    soundToPlay: sound,
                    soundKey: toastNotification.id
                });

                if (duration > 0) {
                    this.toastTimer = setTimeout(() => {
                        this.startFadeOut();
                    }, duration);
                }
            }

            private startFadeOut() {
                if (!this.state.toast || this.state.toast.fadingOut) return;

                this.setState(prevState => {
                    if (!prevState.toast) return null;
                    return {
                        toast: {
                            ...prevState.toast,
                            fadingOut: true
                        }
                    };
                });

                if (this.fadeTimer) clearTimeout(this.fadeTimer);
                this.fadeTimer = setTimeout(() => {
                    this.setState({ toast: null });
                }, 500);
            }

            private handleToastClick = () => {
                if (this.toastTimer) clearTimeout(this.toastTimer);
                this.startFadeOut();
            };

            private _setView(viewName: string) {
                this.setState({ currentView: viewName });
            }

            public render() {
                const links = { ...this.props.links };
                const isHost = this.props.MP && this.props.MP.getConnectionInfo && this.props.MP.getConnectionInfo().isHost;

                if (isHost && !links['shell-clients']) {
                    links['shell-clients'] = {
                        icon: 'users',
                        label: 'Clients',
                        view: React.createElement(Shell.views['ConnectedClientsView'], {
                            MP: this.props.MP
                        })
                    };
                }

                if (!isHost && this.props.MP && this.props.MP.getNetworkDiagnostics && !links['shell-network']) {
                    links['shell-network'] = {
                        icon: 'wifi',
                        label: 'Network',
                        view: React.createElement(ClientNetworkView, {
                            MP: this.props.MP
                        })
                    };
                }

                const header = React.createElement(
                    Shell.views['HostShell-Main-Head'],
                    {
                        topBarContent: this.props.topBarContent,
                        roomId: this.props.MP.roomId,
                        gameName: this.props.gameName ?? '',
                        roomClassName: this.props.roomClassName,
                    });

                const body = React.createElement(Shell.views['HostShell-Main-Body'], {
                    links: links,
                    currentView: this.state.currentView
                });

                const panel = React.createElement(Shell.views['HostShell-Main-Panel'], {
                    links: links,
                    setView: this._setView.bind(this),
                    currentView: this.state.currentView,
                    MP: this.props.MP
                });

                return (
                    <div className='shell-main'>
                        {/* Toast Notification Banner */}
                        {this.state.toast && (
                            <div
                                className={`shell-toast-banner ${this.state.toast.fadingOut ? 'fade-out' : ''}`}
                                style={{ backgroundColor: this.state.toast.bgColor }}
                                onClick={this.handleToastClick}
                            >
                                <FontAwesomeIcon icon="bullhorn" className="toast-icon" />
                                <span>{this.state.toast.message}</span>
                            </div>
                        )}

                        {/* Sound Player */}
                        {this.state.soundToPlay && (
                            <Sound
                                key={this.state.soundKey}
                                url={this.state.soundToPlay}
                                playStatus="PLAYING"
                                onFinishedPlaying={() => this.setState({ soundToPlay: null, soundKey: null })}
                            />
                        )}

                        { header }
                        { panel }
                        { body }
                    </div>
                );
            }
        },

        'HostShell-Main-Panel': class extends React.Component<
            HostShellMainPanelInterface & { MP?: any },
            { showPanel: boolean, status: string, tooltip: string }
        > {
            private _interval: any = null;

            constructor(props: any) {
                super(props);
                const info = props.MP && props.MP.getConnectionInfo ? props.MP.getConnectionInfo() : { status: 'red', tooltip: 'Disconnected' };
                this.state = {
                    showPanel: false,
                    status: info.status,
                    tooltip: info.tooltip
                };
                this._togglePanel = this._togglePanel.bind(this);
            }

            private _togglePanel() {
                this.setState({ showPanel: !this.state.showPanel });
            }

            public componentDidMount() {
                this._interval = setInterval(() => {
                    if (this.props.MP && this.props.MP.getConnectionInfo) {
                        const info = this.props.MP.getConnectionInfo();
                        if (info.status !== this.state.status || info.tooltip !== this.state.tooltip) {
                            this.setState({ status: info.status, tooltip: info.tooltip });
                        }
                    }
                }, 1000);
            }

            public componentWillUnmount() {
                if (this._interval) {
                    clearInterval(this._interval);
                }
            }

            public render() {
                const icons = [];
                const labels = [];

                forEach(
                    this.props.links,
                    (linkName: string, linkObj: any) => {
                        if (linkName === 'shell-clients' || linkName === 'shell-network') return;

                        let className = 'icon';

                        if (this.props.currentView === linkName) {
                            className += ' active';
                        }

                        icons.push(
                            <div className='shell-main-panel-link'
                                 onClick={ this.props.setView.bind(this, linkName) }
                                 key={ 'link-' + linkName }>

                                <FontAwesomeIcon icon={ linkObj.icon }
                                             className={ className }
                                             size='1x'
                                             key={ 'icon-' + linkName } />
                                <label>{ linkObj.label }</label>
                            </div>
                        );
                        labels.push();
                    });

                const pannelExtensionClassName = this.state.showPanel ?
                                                 'shell-main-panel show' :
                                                 'shell-main-panel';
                const info = this.props.MP && this.props.MP.getConnectionInfo ? this.props.MP.getConnectionInfo() : { isHost: false };
                const isHost = info.isHost;
                const statusView = isHost ? 'shell-clients'
                    : (this.props.links && this.props.links['shell-network'] ? 'shell-network' : null);

                return (
                    <div className={ pannelExtensionClassName }>
                        <div className='shell-main-panel-link'
                             onClick={ this._togglePanel }>

                            <FontAwesomeIcon icon="bars"
                                         size='1x'
                                         className='icon menu' />
                        </div>
                        { icons }

                        <div className="shell-status-container" 
                             onClick={ statusView ? this.props.setView.bind(this, statusView) : undefined }
                             style={{ cursor: statusView ? 'pointer' : 'help' }}
                             title={ statusView ? this.state.tooltip + ' (click for network details)' : this.state.tooltip }>
                            <span className={`shell-status-dot ${this.state.status}`}></span>
                        </div>
                    </div>
                );
            }
        },

        'HostShell-Main-Head': class extends React.Component<
            ViewPropsInterface & { topBarContent: any, gameName: string, roomId: string, roomClassName?: string},
            { copied: boolean }
        > {
            constructor(props: any) {
                super(props);
                this.state = { copied: false };
                this.copyRoomId = this.copyRoomId.bind(this);
            }
            public copyRoomId() {
                const protocol = window.location.protocol;
                const host = window.location.host;
                const pathname = window.location.pathname;

                let joinPath = "/join";
                if (pathname.indexOf("host_p2p.html") >= 0) {
                    joinPath = pathname.replace("host_p2p.html", "join_p2p.html");
                } else if (pathname.indexOf("host_p2p") >= 0) {
                    joinPath = pathname.replace("host_p2p", "join_p2p");
                } else if (pathname.indexOf("host.html") >= 0) {
                    joinPath = pathname.replace("host.html", "join.html");
                } else if (pathname.indexOf("host") >= 0) {
                    joinPath = pathname.replace("host", "join");
                }

                const url = protocol + "//" + host + joinPath + "#roomId=" + this.props.roomId;

                const reportSuccess = () => {
                    this.setState({ copied: true });
                    setTimeout(() => {
                        this.setState({ copied: false });
                    }, 1500);
                };

                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url)
                        .then(reportSuccess)
                        .catch((err) => {
                            console.error('Async: Could not copy text: ', err);
                            this.fallbackCopyText(url);
                            reportSuccess();
                        });
                } else {
                    this.fallbackCopyText(url);
                    reportSuccess();
                }
            }
            private fallbackCopyText(text: string) {
                const textArea = document.createElement("textarea");
                textArea.value = text;
                
                textArea.style.position = "fixed";
                textArea.style.top = "0";
                textArea.style.left = "0";
                
                textArea.style.width = "2em";
                textArea.style.height = "2em";
                textArea.style.padding = "0";
                textArea.style.border = "none";
                textArea.style.outline = "none";
                textArea.style.boxShadow = "none";
                textArea.style.background = "transparent";
                
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();

                try {
                    document.execCommand('copy');
                } catch (err) {
                    console.error('Fallback: Oops, unable to copy', err);
                }

                document.body.removeChild(textArea);
            }
            public render() {
                let topbar = null;
                if (!this.props.topBarContent) {
                    const text = this.state.copied ? "Copied!" : this.props.roomId;
                    topbar = (<div className="room-id" onClick={ this.copyRoomId }>{ text }</div>);
                } else {
                    topbar = this.props.topBarContent;
                }
                const roomClassName = 'shell-room' + (this.props.roomClassName ? ' ' + this.props.roomClassName : '');
                return (
                    <div className='shell-header'>
                        <div className={ roomClassName }>
                            { topbar }
                        </div>
                        <div className='shell-title'>
                            { this.props.gameName }
                        </div>
                    </div>
                );
            }
        },

        'HostShell-Main-Body': class extends React.Component<ViewPropsInterface & {
            currentView: string,
            links: any
        }, {}> {
            public render() {
                const content = this.props.links[this.props.currentView.toLowerCase()].view;
                const childViews = [];

                forEach(
                    this.props.links,
                    (key, obj) => {
                        let style = {};
                        if (key !== this.props.currentView.toLowerCase()) {
                            style = { display: 'none' };
                        }

                        childViews.push(
                            <div className='shell-body-container'
                                 style={ style }
                                 key={ key }>
                                { obj.view }
                            </div>
                        );
                    });

                return (
                    <div className='shell-body'>
                        { childViews }
                    </div>
                );
            }
        },

        'HostShell-Main-Body-Menu': class extends React.Component<ViewPropsInterface & {
            links: any,
            setView: any
        }, {}> {
            constructor(props: any) {
                super(props);
                this.setView = this.setView.bind(this);
            }

            public setView(e: any) {
                this.props.setView(e.target.innerText);
            }

            public render() {
                const tr = [React.createElement('li', { onClick: this.setView, key: 'home' }, 'Home')];
                for (let i = 0; i < this.props.links.length; i = i + 1) {
                    tr.push(React.createElement('li', { onClick: this.setView, key: ('link-' + i) }, this.props['links'][i]));
                }
                return React.createElement(
                    'li',
                    { className: 'shell-navigation' },
                    tr);
            }
        },

        'ConnectedClientsView': class extends React.Component<
            ViewPropsInterface,
            {
                copied: boolean,
                copiedClientId: string | null,
                pending: { [clientId: string]: 'disconnect' | 'remove' },
                errors: { [clientId: string]: string },
                saveError: string | null,
                diagnostics: NetworkDiagnostics | null,
                diagnosticsSupported: boolean,
                retestingTurn: boolean
            }
        > {
            // Fallback timers keyed by clientId, in case an action never resolves.
            private pendingTimers: { [clientId: string]: any } = {};
            private rootRef = React.createRef<HTMLDivElement>();
            private diagnosticsPoller: DiagnosticsPoller;

            constructor(props: any) {
                super(props);
                this.state = {
                    copied: false, copiedClientId: null, pending: {}, errors: {}, saveError: null,
                    diagnostics: null, diagnosticsSupported: true, retestingTurn: false
                };
                this.copyRoomId = this.copyRoomId.bind(this);
                this.diagnosticsPoller = new DiagnosticsPoller(
                    () => this.props.MP,
                    () => isElementVisible(this.rootRef.current),
                    (diagnostics, supported) => this.setState({ diagnostics, diagnosticsSupported: supported })
                );
            }

            public componentDidMount() {
                this.diagnosticsPoller.start();
            }

            private retestTurn() {
                const mp = this.props.MP;
                const pending = mp && mp.retestTurnServers ? mp.retestTurnServers() : null;
                if (!pending) return;
                this.setState({ retestingTurn: true });
                this.diagnosticsPoller.tick();
                pending.then(() => {
                    this.setState({ retestingTurn: false });
                    this.diagnosticsPoller.tick();
                }, () => this.setState({ retestingTurn: false }));
            }

            public componentDidUpdate() {
                // The player list is derived from live host state, so reconcile pending
                // actions against it after every re-render (each host tick triggers one).
                this.reconcilePending();
            }

            public componentWillUnmount() {
                Object.keys(this.pendingTimers).forEach((id) => clearTimeout(this.pendingTimers[id]));
                this.pendingTimers = {};
                this.diagnosticsPoller.stop();
            }

            // Clear a pending action once the world reflects it: a disconnected client
            // shows as offline; a removed client drops off the list entirely.
            private reconcilePending() {
                const mp = this.props.MP;
                if (!mp || !mp.getLobbyPlayersInfo) {
                    return;
                }
                const pendingIds = Object.keys(this.state.pending);
                if (pendingIds.length === 0) {
                    return;
                }

                const players = mp.getLobbyPlayersInfo();
                const byId: { [id: string]: any } = {};
                players.forEach((p: any) => { byId[p.clientId] = p; });

                const resolved: string[] = [];
                pendingIds.forEach((clientId) => {
                    const action = this.state.pending[clientId];
                    if (action === 'disconnect') {
                        if (byId[clientId] && byId[clientId].isConnected === false) {
                            resolved.push(clientId);
                        }
                    } else if (action === 'remove') {
                        if (!byId[clientId]) {
                            resolved.push(clientId);
                        }
                    }
                });

                if (resolved.length > 0) {
                    const pending = { ...this.state.pending };
                    const errors = { ...this.state.errors };
                    resolved.forEach((clientId) => {
                        if (this.pendingTimers[clientId]) {
                            clearTimeout(this.pendingTimers[clientId]);
                            delete this.pendingTimers[clientId];
                        }
                        delete pending[clientId];
                        delete errors[clientId];
                    });
                    this.setState({ pending, errors });
                }
            }

            private startPending(clientId: string, action: 'disconnect' | 'remove') {
                if (this.pendingTimers[clientId]) {
                    clearTimeout(this.pendingTimers[clientId]);
                }
                this.pendingTimers[clientId] = setTimeout(() => {
                    this.failPending(clientId,
                        action === 'disconnect'
                            ? 'No response — the client may have already lost connection. You can try again.'
                            : 'Taking longer than expected. The client may already be gone — try again.');
                }, 8000);

                const pending: { [id: string]: 'disconnect' | 'remove' } = { ...this.state.pending };
                pending[clientId] = action;
                const errors = { ...this.state.errors };
                delete errors[clientId];
                this.setState({ pending, errors });
            }

            private failPending(clientId: string, message: string) {
                if (this.pendingTimers[clientId]) {
                    clearTimeout(this.pendingTimers[clientId]);
                    delete this.pendingTimers[clientId];
                }
                const pending = { ...this.state.pending };
                delete pending[clientId];
                const errors = { ...this.state.errors };
                errors[clientId] = message;
                this.setState({ pending, errors });
            }

            private handleDisconnect(clientId: string, name: string) {
                if (this.state.pending[clientId]) {
                    return;
                }
                if (!confirm(`Disconnect ${name}'s device? They will remain in the game and can reconnect.`)) {
                    return;
                }
                const mp = this.props.MP;
                this.startPending(clientId, 'disconnect');
                try {
                    mp.disconnectClientDevice(clientId, (res?: any) => {
                        if (res && res.success === false) {
                            this.failPending(clientId, res.message || 'Failed to disconnect the client.');
                        }
                    });
                } catch (e) {
                    this.failPending(clientId, 'Failed to disconnect the client.');
                }
            }

            private handleRemove(clientId: string, name: string) {
                if (this.state.pending[clientId]) {
                    return;
                }
                if (!confirm(`Remove ${name} from the game entirely? This cannot be undone.`)) {
                    return;
                }
                const mp = this.props.MP;
                this.startPending(clientId, 'remove');
                try {
                    mp.disconnectClientDevice(clientId, (res?: any) => {
                        // Non-fatal for removal: the player is still dropped from the game
                        // below. Just note if the device teardown reported a problem.
                        if (res && res.success === false) {
                            console.warn('disconnectClientDevice failed during remove:', res.message);
                        }
                    });
                    mp.removeClient(clientId);
                } catch (e) {
                    this.failPending(clientId, 'Failed to remove the client.');
                }
            }

            private downloadSave() {
                const mp = this.props.MP;
                try {
                    const saveFile: SaveFile = mp.getSaveData();
                    const blob = new Blob([JSON.stringify(saveFile)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = saveFileName(saveFile);
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    this.setState({ saveError: null });
                } catch (e) {
                    console.error('Failed to download save', e);
                    this.setState({ saveError: 'Could not create the save file.' });
                }
            }

            private handleUndo(steps: number) {
                const mp = this.props.MP;
                const what = steps === 1 ? 'the last change' : `the last ${steps} changes`;
                if (!confirm(`Undo ${what}? Every player's screen will revert.`)) {
                    return;
                }
                try {
                    mp.undo(steps);
                } catch (e) {
                    console.error('Failed to undo', e);
                    alert('Could not undo to that state.');
                }
            }

            private renderUndoSection(playersInfo: any[]) {
                const mp = this.props.MP;
                if (!mp.getUndoHistory) {
                    return null;
                }
                const history: UndoHistoryEntry[] = mp.getUndoHistory();

                const nameOf = (clientId: string | null) => {
                    if (clientId === null) return 'Game';
                    if (clientId === mp.hostId) return 'Host';
                    const player = playersInfo.find((p: any) => p.clientId === clientId);
                    return player ? player.name : 'Player';
                };

                // 'lobby_startGame' -> 'start game'
                const describe = (method: string | null) => {
                    if (!method) return 'state changed';
                    const name = method.split('_').pop() || method;
                    return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
                };

                const formatTime = (time: number) =>
                    new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

                return (
                    <div className="undo-section">
                        <h3 className="undo-title">
                            <FontAwesomeIcon icon="history" style={{ marginRight: '8px' }} />
                            Undo
                            <span className="undo-subtitle">last {history.length} of up to 5 changes</span>
                        </h3>
                        {history.length === 0 ? (
                            <div className="undo-empty">Nothing to undo yet. Joining or removing players clears the history.</div>
                        ) : (
                            <div className="undo-list">
                                {history.map((entry) => (
                                    <div className="undo-entry" key={'undo-' + entry.steps + '-' + entry.time}>
                                        <span className="undo-entry-time">{formatTime(entry.time)}</span>
                                        <span className="undo-entry-label">
                                            <strong>{nameOf(entry.clientId)}</strong> — {describe(entry.method)}
                                        </span>
                                        <button
                                            className="undo-btn"
                                            title={entry.steps === 1
                                                ? 'Revert the game to just before this change.'
                                                : `Revert the game to just before this change, discarding the ${entry.steps} most recent changes.`}
                                            onClick={() => this.handleUndo(entry.steps)}
                                        >
                                            <FontAwesomeIcon icon="undo" style={{ marginRight: '6px' }} />
                                            {entry.steps === 1 ? 'Undo' : `Undo ${entry.steps}`}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            }

            public copyRoomId() {
                const mp = this.props.MP;
                const roomId = mp.roomId;
                const protocol = window.location.protocol;
                const host = window.location.host;
                const pathname = window.location.pathname;

                let joinPath = "/join";
                if (pathname.indexOf("host_p2p.html") >= 0) {
                    joinPath = pathname.replace("host_p2p.html", "join_p2p.html");
                } else if (pathname.indexOf("host_p2p") >= 0) {
                    joinPath = pathname.replace("host_p2p", "join_p2p");
                } else if (pathname.indexOf("host.html") >= 0) {
                    joinPath = pathname.replace("host.html", "join.html");
                } else if (pathname.indexOf("host") >= 0) {
                    joinPath = pathname.replace("host", "join");
                }

                const url = protocol + "//" + host + joinPath + "#roomId=" + roomId;

                const reportSuccess = () => {
                    this.setState({ copied: true });
                    setTimeout(() => {
                        this.setState({ copied: false });
                    }, 1500);
                };

                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url)
                        .then(reportSuccess)
                        .catch((err) => {
                            console.error('Async: Could not copy text: ', err);
                            this.fallbackCopyText(url);
                            reportSuccess();
                        });
                } else {
                    this.fallbackCopyText(url);
                    reportSuccess();
                }
            }

            public copyPlayerJoinLink(clientId: string) {
                const mp = this.props.MP;
                const roomId = mp.roomId;
                const protocol = window.location.protocol;
                const host = window.location.host;
                const pathname = window.location.pathname;

                let joinPath = "/join";
                if (pathname.indexOf("host_p2p.html") >= 0) {
                    joinPath = pathname.replace("host_p2p.html", "join_p2p.html");
                } else if (pathname.indexOf("host_p2p") >= 0) {
                    joinPath = pathname.replace("host_p2p", "join_p2p");
                } else if (pathname.indexOf("host.html") >= 0) {
                    joinPath = pathname.replace("host.html", "join.html");
                } else if (pathname.indexOf("host") >= 0) {
                    joinPath = pathname.replace("host", "join");
                }

                const url = protocol + "//" + host + joinPath + "#roomId=" + roomId + "&clientId=" + clientId;

                const reportSuccess = () => {
                    this.setState({ copiedClientId: clientId });
                    setTimeout(() => {
                        this.setState({ copiedClientId: null });
                    }, 1500);
                };

                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url)
                        .then(reportSuccess)
                        .catch((err) => {
                            console.error('Async: Could not copy text: ', err);
                            this.fallbackCopyText(url);
                            reportSuccess();
                        });
                } else {
                    this.fallbackCopyText(url);
                    reportSuccess();
                }
            }

            private fallbackCopyText(text: string) {
                const textArea = document.createElement("textarea");
                textArea.value = text;
                textArea.style.position = "fixed";
                textArea.style.top = "0";
                textArea.style.left = "0";
                textArea.style.width = "2em";
                textArea.style.height = "2em";
                textArea.style.padding = "0";
                textArea.style.border = "none";
                textArea.style.outline = "none";
                textArea.style.boxShadow = "none";
                textArea.style.background = "transparent";
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                try {
                    document.execCommand('copy');
                } catch (err) {
                    console.error('Fallback: Oops, unable to copy', err);
                }
                document.body.removeChild(textArea);
            }

            public render() {
                const mp = this.props.MP;
                if (!mp) return null;

                const roomId = mp.roomId;
                const ruleName = mp.ruleName || 'Game';

                const playersInfo = mp.getLobbyPlayersInfo ? mp.getLobbyPlayersInfo() : [];

                const rows = [];
                for (let i = 0; i < playersInfo.length; i++) {
                    const player = playersInfo[i];
                    const { clientId, name, icon, accent, isConnected } = player;
                    const isCopied = this.state.copiedClientId === clientId;
                    const iconName = icons[icon] || 'user';
                    const pendingAction = this.state.pending[clientId];
                    const isPending = !!pendingAction;
                    const errorMsg = this.state.errors[clientId];

                    rows.push(
                        <div 
                            className="room-player-card" 
                            key={'player-' + i}
                            onClick={() => this.copyPlayerJoinLink(clientId)}
                            style={{ cursor: 'pointer' }}
                        >
                            <div className="player-card-profile">
                                <div className="player-card-avatar" style={{ backgroundColor: accent || '#7f8c8d' }}>
                                    <FontAwesomeIcon icon={iconName} className="player-card-avatar-icon" />
                                </div>
                                <div className="player-card-details">
                                    <span className="player-card-name">
                                        {name}
                                    </span>
                                    {isCopied ? (
                                        <span className="player-card-id" style={{ color: '#2ecc71', fontWeight: 'bold' }}>
                                            Copied Join Link!
                                        </span>
                                    ) : (
                                        <span className="player-card-id" title={clientId}>
                                            ID: {clientId.substring(0, 8)}...
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="player-card-status">
                                <span className={`status-pill ${isConnected ? 'connected' : 'disconnected'}`}>
                                    <span className="status-dot"></span>
                                    {isConnected ? 'Active' : 'Offline'}
                                </span>
                                {clientId !== mp.hostId && isConnected && this.state.diagnostics && this.state.diagnostics.clients ? (
                                    <RouteBadge link={this.state.diagnostics.clients[clientId]} viewer="host" />
                                ) : null}
                            </div>

                            <div className="player-card-actions">
                                {clientId === mp.hostId ? (
                                    <span className="player-host-lock" title="This is the host and cannot be disconnected or removed">
                                        <FontAwesomeIcon icon="unlock" style={{ opacity: 0.5 }} />
                                    </span>
                                ) : (
                                    <>
                                        <button
                                            className="player-kick-btn"
                                            disabled={isPending}
                                            title="Disconnect this player's device. The player stays in the game and can reconnect."
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                this.handleDisconnect(clientId, name);
                                            }}
                                        >
                                            {pendingAction === 'disconnect' ? (
                                                <>
                                                    <FontAwesomeIcon icon="cog" spin style={{ marginRight: '6px' }} />
                                                    Disconnecting…
                                                </>
                                            ) : (
                                                <>
                                                    <FontAwesomeIcon icon="plug" style={{ marginRight: '6px' }} />
                                                    Disconnect
                                                </>
                                            )}
                                        </button>
                                        <button
                                            className="player-remove-btn"
                                            disabled={isPending}
                                            title="Remove this player from the game entirely and disconnect their device."
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                this.handleRemove(clientId, name);
                                            }}
                                        >
                                            {pendingAction === 'remove' ? (
                                                <>
                                                    <FontAwesomeIcon icon="cog" spin style={{ marginRight: '6px' }} />
                                                    Removing…
                                                </>
                                            ) : (
                                                <>
                                                    <FontAwesomeIcon icon="user-slash" style={{ marginRight: '6px' }} />
                                                    Remove
                                                </>
                                            )}
                                        </button>
                                    </>
                                )}
                            </div>

                            {errorMsg ? (
                                <div
                                    className="player-card-error"
                                    onClick={(e) => { e.stopPropagation(); }}
                                >
                                    <FontAwesomeIcon icon="exclamation-triangle" style={{ marginRight: '8px' }} />
                                    <span>{errorMsg}</span>
                                </div>
                            ) : null}
                        </div>
                    );
                }

                return (
                    <div className="lobby-roommanagement-container" ref={this.rootRef}>
                        <div className="lobby-roommanagement-header">
                            <h2 className="lobby-roommanagement-title">
                                <FontAwesomeIcon icon="users" style={{ marginRight: '10px', color: '#3498db' }} />
                                Connected Clients
                            </h2>
                            <div className="lobby-info-badges">
                                <div className="info-badge game-badge">
                                    <span className="info-badge-label">Game:</span>
                                    <span className="info-badge-value">{ruleName}</span>
                                </div>
                                <div className="info-badge room-badge" onClick={this.copyRoomId} title="Click to copy join link">
                                    <span className="info-badge-label">Room ID:</span>
                                    <span className="info-badge-value monospace">
                                        {this.state.copied ? 'Copied!' : roomId}
                                    </span>
                                </div>
                                <div className="info-badge count-badge">
                                    <span className="info-badge-label">Total:</span>
                                    <span className="info-badge-value">{playersInfo.length}</span>
                                </div>
                                {mp.getSaveData ? (
                                    <button
                                        className="info-badge save-badge"
                                        onClick={() => this.downloadSave()}
                                        title="Download this game as a .mpsave file. Load it from the host page to resume later."
                                    >
                                        <FontAwesomeIcon icon="download" style={{ marginRight: '6px' }} />
                                        Download save
                                    </button>
                                ) : null}
                                <a
                                    className="info-badge save-badge"
                                    href="stats.html"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ textDecoration: 'none' }}
                                    title="Open your recorded Multiplayr game statistics in a new tab"
                                >
                                    <FontAwesomeIcon icon="trophy" style={{ marginRight: '6px' }} />
                                    Game stats
                                </a>
                            </div>
                            {this.state.saveError ? (
                                <div className="save-error">
                                    <FontAwesomeIcon icon="exclamation-triangle" style={{ marginRight: '8px' }} />
                                    <span>{this.state.saveError}</span>
                                </div>
                            ) : null}
                        </div>

                        <div className="room-players-list">
                            {rows.length > 0 ? rows : (
                                <div className="no-players-placeholder">
                                    No clients connected. Share the Room ID to allow players to join.
                                </div>
                            )}
                        </div>

                        <NetworkPanel
                            diagnostics={this.state.diagnostics}
                            supported={this.state.diagnosticsSupported}
                            retesting={this.state.retestingTurn}
                            onRetest={() => this.retestTurn()}
                        />

                        {this.renderUndoSection(playersInfo)}
                    </div>
                );
            }
        }
    }

};

export default Shell;
