/**
 * SplendorDuelViews.tsx — React screens for Splendor Duel.
 *
 * Flat minimalist skin, vector iconography, lobby player identities, on-table
 * move ticker, prop-diff synthesized audio and play-once transitions.
 * Zero emoji, zero gameshell toasts, zero browser alerts.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    ActionPhase,
    Card,
    GameStatus,
    MoveRecord,
    RoyalCard,
    TokenColor,
    WinInfo,
    computeCardPayment,
    gemName,
    validateTokenLine
} from '../SplendorDuelGameState';
import {
    SPLENDOR_DUEL_ICONS,
    getDeckBackDefinition,
    getRoyalCardDefinition,
    getSplendorDuelCardDefinition
} from '../SplendorDuelAssets';
import sfx, { synth } from '../SplendorDuelSound';
import {
    BoardCell,
    Confetti,
    Dots,
    GemCoin,
    GemCoins,
    MoveLine,
    Portal,
    PyramidSlot,
    SDIcon,
    StatBadge,
    Ticker,
    WinReasonLine,
    cx
} from './SplendorDuelBits';
import { SplendorDuelRulesView } from './SplendorDuelRules';

const GAME_NAME = 'Splendor Duel';
const TOKEN_ORDER: TokenColor[] = ['blue', 'white', 'green', 'black', 'red', 'pearl', 'gold'];
const GEM_COLORS: TokenColor[] = ['blue', 'white', 'green', 'black', 'red'];
const STEALABLE_COLORS: TokenColor[] = ['blue', 'white', 'green', 'black', 'red', 'pearl'];
const TABLEAU_COLOR_ORDER: (TokenColor | 'gray')[] = ['blue', 'white', 'green', 'black', 'red', 'gray'];

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    lobbyPeople?: People;
    lobbyIds?: string[];
    myId?: string;
}

const LobbyHero: React.FC = () => (
    <div className="sd-lobby-hero">
        <div className="sd-hero-gems" aria-hidden="true">
            {(['blue', 'green', 'red', 'white', 'black', 'pearl', 'gold'] as TokenColor[]).map((c, i) => (
                <span key={c} className="sd-hero-gem" style={{ animationDelay: `${i * 55}ms` }}>
                    <GemCoin color={c} size={c === 'gold' ? 38 : 32} />
                </span>
            ))}
        </div>
        <h2>{GAME_NAME}</h2>
        <p className="sd-muted">A two-player jewel duel. Draft lines from the board, build permanent discounts, and race to 20 Prestige, 10 Crowns, or 10 Prestige in one colour.</p>
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({ MP: mp, lobbyPeople, lobbyIds, myId, host }) => {
    const ids = lobbyIds || [];
    const count = ids.length || (host && typeof mp.playersCount === 'function' ? mp.playersCount() + 1 : 0);
    const ok = count === 2;

    return (
        <div className="sd-page sd-lobby">
            <LobbyHero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            {lobbyPeople && ids.length > 0 && (
                <div className="sd-lobby-roster">
                    {ids.map(id => (
                        <span key={id} className="sd-roster-pill">
                            <PlayerAvatar p={lobbyPeople[id]} size={28} />
                            <span>{id === (myId || mp.clientId) ? `${lobbyPeople[id]?.name || 'You'} (You)` : lobbyPeople[id]?.name || 'Player'}</span>
                        </span>
                    ))}
                </div>
            )}
            <div className={cx('sd-lobby-note', !ok && 'is-warn')}>
                {!ok && <SDIcon id="warning" size={16} color="#b45309" bg="#fef3d6" />}
                <span>
                    {count < 2
                        ? 'Splendor Duel is a 2-player game. Waiting for one more player to join.'
                        : count > 2
                            ? `Splendor Duel is strictly for 2 players; there are currently ${count} in the lobby.`
                            : host
                                ? 'Both jewellers are ready. Start whenever you like.'
                                : 'Both jewellers are here.'}
                </span>
            </div>
            {!host && (
                <div className="sd-waiting-pill">
                    <Dots />
                    <span>Waiting for the host to start</span>
                </div>
            )}
        </div>
    );
};

export class SplendorDuelHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <SplendorDuelRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class SplendorDuelClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <SplendorDuelRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Tableau Tab
// ===========================================================================

interface TableauViewProps {
    people: People;
    myId: string;
    opponentId: string;
    cards: Card[];
    royals: RoyalCard[];
    prestige: number;
    crowns: number;
    privileges: number;
    tokens: Record<TokenColor, number>;
    opponentCards: Card[];
    opponentRoyals: RoyalCard[];
    opponentPrestige: number;
    opponentCrowns: number;
    opponentPrivileges: number;
    opponentReservedCount: number;
    opponentTokens: Record<TokenColor, number>;
}

function tableauStackColor(card: Card): TokenColor | 'gray' {
    if (card.bonus_color && card.bonus_color !== 'wild') return card.bonus_color as TokenColor;
    if (card.bonus_color === 'wild') return (card.assigned_color as TokenColor) || 'gray';
    return 'gray';
}

const SplendorDuelTableauView: React.FC<TableauViewProps> = (props) => {
    const renderStack = (color: TokenColor | 'gray', cards: Card[]) => {
        if (cards.length === 0) return null;
        const bonusTotal = cards.reduce((s, c) => s + (c.bonus_count || 0), 0);
        const label = color === 'gray' ? 'Points' : gemName(color as TokenColor);
        return (
            <div key={color} className="sd-tableau-stack">
                <div className="sd-tableau-stack-head">
                    {color === 'gray' ? <SDIcon id="star" size={16} /> : <GemCoin color={color as TokenColor} size={17} />}
                    <span className="sd-stack-title">{label}</span>
                    {color !== 'gray' && <span className="sd-stack-bonus">+{bonusTotal}</span>}
                </div>
                <div className="sd-tableau-stack-cards">
                    {cards.map((card, i) => (
                        <div
                            key={card.id}
                            className={`sd-jewel-card level-${card.level} color-${card.color || 'gray'} sd-tableau-card`}
                            style={{ marginTop: i === 0 ? 0 : '-84px' }}
                        >
                            <PlayingCard
                                card={getSplendorDuelCardDefinition(card, {})}
                                width="100px"
                                customIcons={SPLENDOR_DUEL_ICONS}
                            />
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const renderRoyals = (royals: RoyalCard[]) => {
        if (!royals || royals.length === 0) return null;
        return (
            <div className="sd-tableau-stack">
                <div className="sd-tableau-stack-head">
                    <SDIcon id="crown" size={16} />
                    <span className="sd-stack-title">Royals</span>
                </div>
                <div className="sd-tableau-stack-cards">
                    {royals.map((r, i) => (
                        <div
                            key={r.id}
                            className="sd-royal-card sd-tableau-royal"
                            style={{ marginTop: i === 0 ? 0 : '-84px' }}
                        >
                            <PlayingCard
                                card={getRoyalCardDefinition(r)}
                                width="96px"
                                customIcons={SPLENDOR_DUEL_ICONS}
                            />
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const renderPlayer = (
        id: string,
        isYou: boolean,
        cards: Card[],
        royals: RoyalCard[],
        prestige: number,
        crowns: number,
        privileges: number,
        tokens: Record<TokenColor, number>,
        reservedCount?: number
    ) => {
        const byColor: Record<string, Card[]> = {};
        cards.forEach(c => {
            const k = tableauStackColor(c);
            (byColor[k] = byColor[k] || []).push(c);
        });
        const hasAny = cards.length > 0 || (royals && royals.length > 0);
        const person = props.people[id];

        return (
            <div
                className={cx('sd-panel sd-tableau-player', isYou && 'is-you')}
                style={{ ['--acc' as any]: person ? person.accent : '#6c5ce7' }}
            >
                <div className="sd-tableau-head">
                    <PlayerInline p={person} me={isYou} size={26} />
                    <span className="sd-badge-row">
                        <StatBadge iconId="star" value={prestige} kind="prestige" title="Prestige points" />
                        <StatBadge iconId="crown" value={crowns} kind="crown" title="Crowns" />
                        <StatBadge iconId="scroll" value={privileges} kind="privilege" title="Privilege scrolls" />
                        {reservedCount !== undefined && reservedCount > 0 && (
                            <StatBadge iconId="lock" value={reservedCount} kind="reserved" title="Reserved cards" />
                        )}
                        <span className="sd-badge sd-badge-cards">{cards.length + royals.length} cards</span>
                    </span>
                </div>
                <div className="sd-tableau-tokens">
                    <span className="sd-eyebrow">Spendable tokens</span>
                    <span className="sd-chip-row">
                        {TOKEN_ORDER.map(color => (
                            <span key={color} className={cx('sd-token-chip', (tokens[color] || 0) === 0 && 'is-zero')}>
                                <GemCoin color={color} size={17} />
                                <b>{tokens[color] || 0}</b>
                            </span>
                        ))}
                    </span>
                </div>
                {hasAny ? (
                    <div className="sd-tableau-stacks">
                        {TABLEAU_COLOR_ORDER.map(col => renderStack(col, byColor[col] || []))}
                        {renderRoyals(royals)}
                    </div>
                ) : (
                    <p className="sd-muted">No cards acquired yet.</p>
                )}
            </div>
        );
    };

    return (
        <div className="sd-page sd-tableau">
            {renderPlayer(props.myId, true, props.cards, props.royals, props.prestige, props.crowns, props.privileges, props.tokens)}
            {renderPlayer(
                props.opponentId, false, props.opponentCards, props.opponentRoyals,
                props.opponentPrestige, props.opponentCrowns, props.opponentPrivileges,
                props.opponentTokens, props.opponentReservedCount
            )}
        </div>
    );
};

// ===========================================================================
// Log Tab & Settings Tab
// ===========================================================================

const SplendorDuelLogView: React.FC<{ log: MoveRecord[]; people: People; myId: string }> = ({ log, people, myId }) => (
    <div className="sd-page sd-log-page">
        <div className="sd-panel">
            <h3>Match log</h3>
            {log.length === 0 ? (
                <p className="sd-muted">No moves recorded yet.</p>
            ) : (
                <ol className="sd-log-list">
                    {[...log].reverse().map(entry => (
                        <li key={entry.moveId} className="sd-log-item">
                            <span className="sd-log-num">#{entry.moveId}</span>
                            <MoveLine move={entry} people={people} myId={myId} showFullCard={true} />
                        </li>
                    ))}
                </ol>
            )}
        </div>
    </div>
);

const SplendorDuelSettingsView: React.FC<{ isHost: boolean; MP: any }> = ({ isHost, MP: mp }) => (
    <div className="sd-page sd-settings">
        <div className="sd-panel">
            <h3>Sound</h3>
            <p className="sd-muted">Synthesized gem clinks, card deals, and turn chimes. Saved per browser.</p>
            <div>
                <MuteToggle synth={synth} className="sd-btn sd-btn-soft" label={true} />
            </div>
        </div>
        {isHost && (
            <div className="sd-panel">
                <h3>Host controls</h3>
                <div className="sd-btn-row">
                    <button
                        type="button"
                        className="sd-btn"
                        onClick={() => { if (window.confirm('Deal a fresh match with the same players?')) mp.restartGame(); }}
                    >
                        Restart match
                    </button>
                    <button
                        type="button"
                        className="sd-btn sd-btn-ghost"
                        onClick={() => { if (window.confirm('End this match and return to the lobby?')) mp.backToLobby(); }}
                    >
                        Back to lobby
                    </button>
                </div>
            </div>
        )}
    </div>
);

// ===========================================================================
// Main Game Props & State
// ===========================================================================

interface SplendorDuelProps extends ViewPropsInterface {
    gameId: string;
    gameStatus: GameStatus;
    actionPhase: ActionPhase;
    playerIds: string[];
    currentPlayerId: string;
    board: (TokenColor | null)[][];
    bagSize: number;
    deckSizes: { '1': number; '2': number; '3': number };
    pyramid: {
        1: (Card | null)[];
        2: (Card | null)[];
        3: (Card | null)[];
    };
    royalsPool: RoyalCard[];
    privilegesAboveBoard: number;
    winnerId: string | null;
    winInfo: WinInfo | null;
    lastMove: MoveRecord | null;
    log: MoveRecord[];
    pendingAbilityInfo: {
        ability: 'take_matching' | 'steal';
        cardId: string;
        targetColor?: TokenColor;
    } | null;
    pendingRoyalCount: number;

    // Personal state
    tokens: Record<TokenColor, number>;
    cards: Card[];
    royals: RoyalCard[];
    reserved: Card[];
    privileges: number;
    prestige: number;
    crowns: number;
    bonuses: Record<TokenColor, number>;
    maxSingleColor: { color: TokenColor | 'none'; points: number };
    isStuck: boolean;

    // Opponent state
    opponentId: string;
    opponentTokens: Record<TokenColor, number>;
    opponentCards: Card[];
    opponentRoyals: RoyalCard[];
    opponentReservedCount: number;
    opponentPrivileges: number;
    opponentPrestige: number;
    opponentCrowns: number;
    opponentBonuses: Record<TokenColor, number>;
    opponentMaxSingleColor: { color: TokenColor | 'none'; points: number };

    myId: string;
    isHost: boolean;
    people: People;
}

interface MainPageState {
    selectedCells: [number, number][];
    selectedGoldCoord: [number, number] | null;
    selectedJokerCardId: string | null;
    isPrivilegeMode: boolean;
    discardSelections: TokenColor[];
}

const EMPTY_STAGE: MainPageState = {
    selectedCells: [],
    selectedGoldCoord: null,
    selectedJokerCardId: null,
    isPrivilegeMode: false,
    discardSelections: []
};

export class SplendorDuelMainPage extends React.Component<SplendorDuelProps, MainPageState> {
    private timers: any[] = [];

    constructor(props: SplendorDuelProps) {
        super(props);
        this.state = { ...EMPTY_STAGE };
    }

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
        this.timers = [];
    }

    public componentDidUpdate(prev: SplendorDuelProps) {
        const myId = this.props.myId || this.props.MP.clientId;

        // Reset local staging whenever a new game starts or a new move arrives
        const prevMoveId = prev.lastMove ? prev.lastMove.moveId : 0;
        const currMoveId = this.props.lastMove ? this.props.lastMove.moveId : 0;
        if (prev.gameId !== this.props.gameId) {
            this.setState({ ...EMPTY_STAGE });
            if (this.props.currentPlayerId === myId && this.props.gameStatus !== GameStatus.GameOver) {
                this.later(() => sfx.turn(), 450);
            }
            return;
        }
        if (prevMoveId !== currMoveId || prev.currentPlayerId !== this.props.currentPlayerId) {
            this.setState({ ...EMPTY_STAGE });
        }

        // Fire synthesized sound cues from prop diffs so every client hears every move
        const move = this.props.lastMove;
        if (!move || prevMoveId === currMoveId) return;

        switch (move.type) {
            case 'take_tokens':
                sfx.takeTokens(move.tokens ? move.tokens.length : 1, !!move.opponentPrivilege);
                break;
            case 'privilege':
                sfx.privilege();
                break;
            case 'replenish':
                sfx.replenish(move.filledCount || 4);
                break;
            case 'reserve':
                sfx.reserve();
                break;
            case 'purchase':
                sfx.purchase(move.card ? move.card.points : 0, !!(move.card && move.card.ability));
                break;
            case 'take_matching':
                sfx.takeTokens(1, false);
                break;
            case 'steal':
                sfx.steal();
                break;
            case 'royal':
                sfx.royal();
                break;
            case 'discard':
                sfx.discard(move.discarded ? move.discarded.length : 1);
                break;
            default:
                break;
        }

        if (move.extraTurn) {
            this.later(() => sfx.extraTurn(), 320);
        }

        if (this.props.gameStatus === GameStatus.GameOver) {
            this.later(() => (this.props.winnerId === myId ? sfx.win() : sfx.lose()), 460);
            return;
        }

        const becameMyTurn = prev.currentPlayerId !== myId && this.props.currentPlayerId === myId;
        if (becameMyTurn) {
            this.later(() => sfx.turn(), 520);
        }
    }

    private handleCellClick(r: number, c: number, token: TokenColor | null) {
        const mp = this.props.MP;
        const myId = this.props.myId || mp.clientId;
        const { currentPlayerId, actionPhase, pendingAbilityInfo, gameStatus } = this.props;

        if (gameStatus === GameStatus.GameOver || currentPlayerId !== myId) return;

        // 1. Privilege scroll spend mode
        if (this.state.isPrivilegeMode) {
            if (!token || token === 'gold') {
                sfx.nope();
                return;
            }
            sfx.tap();
            mp.usePrivilege([r, c]);
            this.setState({ isPrivilegeMode: false });
            return;
        }

        // 2. Resolve matching token ability mode
        if (actionPhase === 'SelectMatchingToken') {
            if (token !== pendingAbilityInfo?.targetColor) {
                sfx.nope();
                return;
            }
            sfx.tap();
            mp.resolveMatchingToken([r, c]);
            return;
        }

        // 3. Normal turn board selections
        if (actionPhase !== 'Normal') return;

        if (!token) {
            if (this.state.selectedCells.length > 0 || this.state.selectedGoldCoord) {
                sfx.tap();
                this.setState({ selectedCells: [], selectedGoldCoord: null });
            }
            return;
        }

        if (token === 'gold') {
            sfx.tap();
            const isSelected = !!(
                this.state.selectedGoldCoord &&
                this.state.selectedGoldCoord[0] === r &&
                this.state.selectedGoldCoord[1] === c
            );
            this.setState({
                selectedGoldCoord: isSelected ? null : [r, c],
                selectedCells: []
            });
            return;
        }

        // Selected a gem or pearl
        sfx.tap();
        const alreadyIndex = this.state.selectedCells.findIndex(cell => cell[0] === r && cell[1] === c);
        const newSelected = [...this.state.selectedCells];

        if (alreadyIndex !== -1) {
            newSelected.splice(alreadyIndex, 1);
        } else {
            if (newSelected.length >= 3) {
                newSelected.shift();
            }
            newSelected.push([r, c]);
        }

        this.setState({ selectedCells: newSelected, selectedGoldCoord: null });
    }

    private getHandTokenCount(tokens: Record<TokenColor, number>): number {
        let sum = 0;
        for (const k of TOKEN_ORDER) sum += tokens[k] || 0;
        return sum;
    }

    private handleDiscardToggle(color: TokenColor, excessTokens: number) {
        const owned = this.props.tokens[color] || 0;
        const selectedOfColor = this.state.discardSelections.filter(c => c === color).length;
        sfx.tap();
        if (selectedOfColor >= owned || this.state.discardSelections.length >= excessTokens) {
            const idx = this.state.discardSelections.indexOf(color);
            if (idx !== -1) {
                const next = [...this.state.discardSelections];
                next.splice(idx, 1);
                this.setState({ discardSelections: next });
            }
            return;
        }
        this.setState({ discardSelections: [...this.state.discardSelections, color] });
    }

    private handleRemoveDiscard(index: number) {
        sfx.tap();
        const next = [...this.state.discardSelections];
        next.splice(index, 1);
        this.setState({ discardSelections: next });
    }

    private renderCardComponent(card: Card, isFromPyramid: boolean, canInteract: boolean) {
        const mp = this.props.MP;
        const bonuses = this.props.bonuses || {};
        const playerTokens = this.props.tokens || {};
        const payment = computeCardPayment(card, bonuses, playerTokens);

        const buyEnabled = canInteract && payment.canAfford && payment.jokerOk;
        const reserveEnabled = !!(canInteract && isFromPyramid && this.state.selectedGoldCoord && this.props.reserved.length < 3);

        return (
            <div
                className={cx(
                    'sd-jewel-card',
                    `level-${card.level}`,
                    `color-${card.color || 'gray'}`,
                    buyEnabled && !reserveEnabled && 'is-buyable',
                    reserveEnabled && 'is-reservable'
                )}
            >
                <PlayingCard
                    card={getSplendorDuelCardDefinition(card, bonuses, playerTokens)}
                    width="115px"
                    height="155px"
                    customIcons={SPLENDOR_DUEL_ICONS}
                    hoverable={canInteract}
                />

                {canInteract && (buyEnabled || reserveEnabled) && (
                    <div className="sd-card-actions">
                        {reserveEnabled && (
                            <button
                                type="button"
                                className="sd-card-action-btn reserve"
                                title="Reserve this card and take 1 Gold"
                                aria-label="Reserve card"
                                onClick={() => {
                                    sfx.tap();
                                    mp.reserveCard(card.id, null, this.state.selectedGoldCoord);
                                    this.setState({ selectedGoldCoord: null });
                                }}
                            >
                                <SDIcon id="bookmark" size={18} color="#ffffff" />
                            </button>
                        )}
                        {buyEnabled && (
                            <button
                                type="button"
                                className="sd-card-action-btn buy"
                                title="Buy this card"
                                aria-label="Buy card"
                                onClick={() => {
                                    sfx.tap();
                                    if (card.color === 'wild') {
                                        this.setState({ selectedJokerCardId: card.id });
                                    } else {
                                        mp.purchaseCard(card.id);
                                    }
                                }}
                            >
                                <SDIcon id="check" size={18} color="#ffffff" />
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    }

    private renderPlayerCard(isYou: boolean) {
        const myId = this.props.myId || this.props.MP.clientId;
        const id = isYou ? myId : this.props.opponentId;
        const person = this.props.people[id];
        const gameOver = this.props.gameStatus === GameStatus.GameOver;
        const isActing = !gameOver && this.props.currentPlayerId === id;

        const prestige = isYou ? this.props.prestige : this.props.opponentPrestige;
        const crowns = isYou ? this.props.crowns : this.props.opponentCrowns;
        const privileges = isYou ? this.props.privileges : this.props.opponentPrivileges;
        const tokens = isYou ? this.props.tokens : this.props.opponentTokens;
        const bonuses = isYou ? this.props.bonuses : this.props.opponentBonuses;
        const maxSingle = isYou ? this.props.maxSingleColor : this.props.opponentMaxSingleColor;
        const totalTokens = this.getHandTokenCount(tokens);
        const hasBonuses = GEM_COLORS.some(c => (bonuses[c] || 0) > 0);

        return (
            <div
                className={cx('sd-panel sd-player-card', isYou ? 'is-you' : 'is-opponent', isActing && 'is-acting')}
                style={{ ['--acc' as any]: person ? person.accent : '#6c5ce7' }}
            >
                <div className="sd-player-head">
                    <div className="sd-player-id">
                        <PlayerInline p={person} me={isYou} size={26} />
                        {isActing && (
                            isYou
                                ? <span className="sd-turn-pill">Your turn</span>
                                : <Dots />
                        )}
                    </div>
                    <div className="sd-badge-row">
                        <StatBadge iconId="star" value={prestige} kind="prestige" title="Prestige points (20 to win)" />
                        <StatBadge iconId="crown" value={crowns} kind="crown" title="Crowns (10 to win; royals at 3 & 6)" />
                        <StatBadge iconId="scroll" value={privileges} kind="privilege" title="Privilege scrolls" />
                        {!isYou && this.props.opponentReservedCount > 0 && (
                            <StatBadge iconId="lock" value={this.props.opponentReservedCount} kind="reserved" title="Opponent reserved cards" />
                        )}
                    </div>
                </div>

                <div className="sd-player-row">
                    <span className="sd-eyebrow">
                        Tokens <em className={cx('sd-token-cap', totalTokens > 10 && 'is-over')}>{totalTokens}/10</em>
                    </span>
                    <div className="sd-chip-row">
                        {TOKEN_ORDER.map(color => {
                            const count = tokens[color] || 0;
                            if (!isYou && count === 0) return null;
                            return (
                                <span key={color} className={cx('sd-token-chip', count === 0 && 'is-zero')}>
                                    <GemCoin color={color} size={18} />
                                    <b key={count} className="sd-bump">{count}</b>
                                </span>
                            );
                        })}
                        {!isYou && totalTokens === 0 && <span className="sd-muted sd-small">None</span>}
                    </div>
                </div>

                {hasBonuses && (
                    <div className="sd-player-row">
                        <span className="sd-eyebrow">
                            Bonuses
                            {maxSingle && maxSingle.points > 0 && maxSingle.color !== 'none' && (
                                <em className="sd-single-progress">
                                    best colour: {maxSingle.points}/10
                                </em>
                            )}
                        </span>
                        <div className="sd-chip-row">
                            {GEM_COLORS.map(color => {
                                const count = bonuses[color] || 0;
                                if (count <= 0) return null;
                                return (
                                    <span key={color} className="sd-bonus-pill">
                                        <GemCoin color={color} size={17} />
                                        <b key={count} className="sd-bump">+{count}</b>
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    private renderActionBar(isMyTurn: boolean, lineCheck: ReturnType<typeof validateTokenLine>, excessTokens: number) {
        const mp = this.props.MP;
        const { actionPhase, currentPlayerId, people, pendingAbilityInfo, pendingRoyalCount, isStuck, bagSize } = this.props;

        if (!isMyTurn) {
            return (
                <div className="sd-action-bar is-waiting">
                    <PlayerInline p={people[currentPlayerId]} size={22} />
                    <span>is taking their turn</span>
                    <Dots />
                </div>
            );
        }

        if (actionPhase === 'SelectMatchingToken') {
            const target = pendingAbilityInfo?.targetColor;
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="bolt" size={18} color="#5b43c4" />
                    <span>Tap a</span>
                    {target && <GemCoin color={target} size={20} />}
                    <span><strong>{target ? gemName(target) : ''}</strong> token on the board to take it.</span>
                </div>
            );
        }

        if (actionPhase === 'StealToken') {
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="bolt" size={18} color="#5b43c4" />
                    <span>Choose a token to steal in the panel above.</span>
                </div>
            );
        }

        if (actionPhase === 'SelectRoyal') {
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="crown" size={18} />
                    <span>Choose <strong>{pendingRoyalCount}</strong> Royal card{pendingRoyalCount === 1 ? '' : 's'} from the pool.</span>
                </div>
            );
        }

        if (actionPhase === 'Discard') {
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="warning" size={18} color="#b91c1c" bg="#fde3e3" />
                    <span>Discard <strong>{excessTokens}</strong> excess token{excessTokens === 1 ? '' : 's'} in the panel above.</span>
                </div>
            );
        }

        if (this.state.isPrivilegeMode) {
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="scroll" size={18} />
                    <span>Tap any non-Gold token on the board to claim it.</span>
                    <button
                        type="button"
                        className="sd-btn sd-btn-ghost sd-btn-sm"
                        onClick={() => { sfx.tap(); this.setState({ isPrivilegeMode: false }); }}
                    >
                        Cancel
                    </button>
                </div>
            );
        }

        if (this.state.selectedGoldCoord) {
            const reserveFull = this.props.reserved.length >= 3;
            return (
                <div className="sd-action-bar is-active">
                    <GemCoin color="gold" size={22} />
                    <span className="sd-action-copy">
                        {reserveFull
                            ? 'You already hold 3 reserved cards (the maximum).'
                            : 'Gold selected — tap Reserve on a pyramid card or a deck.'}
                    </span>
                    <button
                        type="button"
                        className="sd-btn sd-btn-ghost sd-btn-sm"
                        onClick={() => { sfx.tap(); this.setState({ selectedGoldCoord: null }); }}
                    >
                        Clear
                    </button>
                </div>
            );
        }

        if (this.state.selectedCells.length > 0) {
            const count = this.state.selectedCells.length;
            return (
                <div className="sd-action-bar is-active is-column">
                    <div className="sd-action-preview">
                        <GemCoins colors={lineCheck.tokens} size={22} />
                        {!lineCheck.valid && <span className="sd-action-err">{lineCheck.reason}</span>}
                        {lineCheck.valid && lineCheck.triggersPrivilege && (
                            <span className="sd-move-tag warn">
                                <SDIcon id="scroll" size={14} />
                                <span>Opponent gains 1 scroll</span>
                            </span>
                        )}
                    </div>
                    <div className="sd-action-btns">
                        <button
                            type="button"
                            className="sd-btn sd-btn-primary"
                            disabled={!lineCheck.valid}
                            onClick={() => {
                                mp.takeTokens(this.state.selectedCells);
                                this.setState({ selectedCells: [] });
                            }}
                        >
                            Take {count} token{count === 1 ? '' : 's'}
                        </button>
                        <button
                            type="button"
                            className="sd-btn sd-btn-ghost"
                            onClick={() => { sfx.tap(); this.setState({ selectedCells: [] }); }}
                        >
                            Clear
                        </button>
                    </div>
                </div>
            );
        }

        if (isStuck && bagSize > 0) {
            return (
                <div className="sd-action-bar is-active">
                    <SDIcon id="warning" size={18} color="#b45309" bg="#fff2d6" />
                    <span>No legal board moves.</span>
                    <button
                        type="button"
                        className="sd-btn sd-btn-primary"
                        onClick={() => mp.replenishBoard(true)}
                    >
                        <SDIcon id="replenish" size={16} color="#ffffff" />
                        Replenish board
                    </button>
                </div>
            );
        }

        return (
            <div className="sd-action-bar is-active">
                <span className="sd-turn-dot" aria-hidden="true" />
                <span><strong>Your turn.</strong> Take 1&ndash;3 aligned tokens, pick Gold to reserve, or buy a highlighted card.</span>
            </div>
        );
    }

    public render() {
        const mp = this.props.MP;
        const myId = this.props.myId || mp.clientId;
        const {
            gameId, gameStatus, actionPhase, currentPlayerId, board, bagSize, deckSizes,
            pyramid, royalsPool, privilegesAboveBoard, winnerId, winInfo, lastMove, log,
            pendingAbilityInfo, pendingRoyalCount,
            tokens, cards, royals, reserved, privileges, prestige, crowns, bonuses, maxSingleColor, isStuck,
            opponentId, opponentTokens, opponentCards, opponentRoyals, opponentReservedCount,
            opponentPrivileges, opponentPrestige, opponentCrowns, opponentMaxSingleColor,
            people, isHost
        } = this.props;

        if (!people || !board) return null;

        const gameOver = gameStatus === GameStatus.GameOver;
        const isWinner = winnerId === myId;
        const isMyTurn = currentPlayerId === myId && !gameOver;

        const totalTokens = this.getHandTokenCount(tokens);
        const excessTokens = Math.max(0, totalTokens - 10);
        const lineCheck = validateTokenLine(board, this.state.selectedCells);
        const moveTowards: 'up' | 'down' = lastMove && lastMove.playerId === myId ? 'down' : 'up';
        const showConfetti = gameOver && isWinner && fresh(myId, `${gameId}-win`, 6000);

        const links: any = {
            'home': {
                'icon': 'gem',
                'label': gameOver ? 'Result' : 'Arena',
                'view': (
                    <div className="sd-page sd-arena">
                        {showConfetti && <Confetti />}

                        {/* Game Over summary — arena stays reviewable underneath */}
                        {gameOver && (
                            <div className={cx('sd-panel sd-game-over', isWinner ? 'is-victory' : 'is-defeat')}>
                                <div className="sd-go-head">
                                    <h2>{isWinner ? 'Victory' : 'Defeat'}</h2>
                                    {winnerId && (
                                        <p className="sd-go-winner">
                                            <PlayerInline p={people[winnerId]} me={isWinner} size={24} />
                                            <span>{isWinner ? 'won the duel' : 'won the duel'}</span>
                                            {winInfo && <><span>with</span> <WinReasonLine info={winInfo} /></>}
                                        </p>
                                    )}
                                </div>
                                <div className="sd-go-standings">
                                    {[
                                        { id: myId, me: true, p: prestige, c: crowns, s: maxSingleColor, n: cards.length + royals.length },
                                        { id: opponentId, me: false, p: opponentPrestige, c: opponentCrowns, s: opponentMaxSingleColor, n: opponentCards.length + opponentRoyals.length }
                                    ].sort((a, b) => (a.id === winnerId ? -1 : b.id === winnerId ? 1 : b.p - a.p)).map(row => (
                                        <div
                                            key={row.id}
                                            className={cx('sd-go-row', row.id === winnerId && 'is-winner')}
                                            style={{ ['--acc' as any]: people[row.id] ? people[row.id].accent : '#6c5ce7' }}
                                        >
                                            <PlayerInline p={people[row.id]} me={row.me} size={24} />
                                            <span className="sd-badge-row">
                                                <StatBadge iconId="star" value={row.p} kind="prestige" />
                                                <StatBadge iconId="crown" value={row.c} kind="crown" />
                                                {row.s && row.s.points > 0 && row.s.color !== 'none' && (
                                                    <span className="sd-badge sd-badge-cards" title="Best single colour prestige">
                                                        <GemCoin color={row.s.color} size={14} />{row.s.points}
                                                    </span>
                                                )}
                                                <span className="sd-badge sd-badge-cards">{row.n} cards</span>
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                {isHost ? (
                                    <div className="sd-btn-row">
                                        <button type="button" className="sd-btn sd-btn-primary" onClick={() => mp.restartGame()}>Play again</button>
                                        <button type="button" className="sd-btn sd-btn-ghost" onClick={() => mp.backToLobby()}>Back to lobby</button>
                                    </div>
                                ) : (
                                    <p className="sd-muted sd-small">Waiting for the host to start another match.</p>
                                )}
                            </div>
                        )}

                        {/* Interactive phase banners */}
                        {isMyTurn && actionPhase === 'SelectMatchingToken' && (
                            <div className="sd-banner is-ability">
                                <SDIcon id="bolt" size={18} color="#4530a3" />
                                <span>Ability: tap a</span>
                                {pendingAbilityInfo?.targetColor && <GemCoin color={pendingAbilityInfo.targetColor} size={20} />}
                                <span><strong>{pendingAbilityInfo?.targetColor ? gemName(pendingAbilityInfo.targetColor) : ''}</strong> token on the board.</span>
                            </div>
                        )}

                        {isMyTurn && actionPhase === 'StealToken' && (
                            <div className="sd-banner is-ability is-column">
                                <div className="sd-banner-lead">
                                    <SDIcon id="bolt" size={18} color="#4530a3" />
                                    <span>Steal 1 token from <PlayerInline p={people[opponentId]} size={20} /></span>
                                </div>
                                <div className="sd-btn-row">
                                    {STEALABLE_COLORS.map(color => {
                                        const count = opponentTokens[color] || 0;
                                        if (count <= 0) return null;
                                        return (
                                            <button
                                                key={color}
                                                type="button"
                                                className="sd-btn sd-btn-soft"
                                                onClick={() => { sfx.tap(); mp.resolveSteal(color); }}
                                            >
                                                <GemCoin color={color} size={20} />
                                                <span>Steal {gemName(color)}</span>
                                                <span className="sd-muted">({count})</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {isMyTurn && actionPhase === 'SelectRoyal' && (
                            <div className="sd-banner is-royal">
                                <SDIcon id="crown" size={18} />
                                <span>Crown milestone! Choose <strong>{pendingRoyalCount}</strong> Royal card{pendingRoyalCount === 1 ? '' : 's'} from the pool.</span>
                            </div>
                        )}

                        {isMyTurn && actionPhase === 'Discard' && (
                            <div className="sd-banner is-discard is-column">
                                <div className="sd-banner-lead">
                                    <SDIcon id="warning" size={18} color="#9f1d1d" bg="#fde3e3" />
                                    <span>You hold <strong>{totalTokens}</strong> tokens. Pick <strong>{excessTokens}</strong> to return to the bag.</span>
                                </div>
                                <div className="sd-btn-row">
                                    {TOKEN_ORDER.map(color => {
                                        const count = tokens[color] || 0;
                                        if (count <= 0) return null;
                                        const picked = this.state.discardSelections.filter(c => c === color).length;
                                        return (
                                            <button
                                                key={color}
                                                type="button"
                                                className={cx('sd-btn sd-btn-soft', picked > 0 && 'is-picked')}
                                                onClick={() => this.handleDiscardToggle(color, excessTokens)}
                                            >
                                                <GemCoin color={color} size={20} />
                                                <span>&times;{count - picked}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="sd-discard-tray">
                                    <span className="sd-eyebrow">Returning ({this.state.discardSelections.length}/{excessTokens})</span>
                                    <div className="sd-discard-picked">
                                        {this.state.discardSelections.length === 0 ? (
                                            <span className="sd-muted sd-small">Tap tokens above to select</span>
                                        ) : (
                                            this.state.discardSelections.map((color, idx) => (
                                                <button
                                                    key={`${color}-${idx}`}
                                                    type="button"
                                                    className="sd-discard-chip"
                                                    title={`Remove ${gemName(color)}`}
                                                    onClick={() => this.handleRemoveDiscard(idx)}
                                                >
                                                    <GemCoin color={color} size={26} />
                                                </button>
                                            ))
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        className="sd-btn sd-btn-primary"
                                        disabled={this.state.discardSelections.length !== excessTokens}
                                        onClick={() => {
                                            mp.discardTokens(this.state.discardSelections);
                                            this.setState({ discardSelections: [] });
                                        }}
                                    >
                                        {this.state.discardSelections.length === excessTokens
                                            ? `Discard ${excessTokens} token${excessTokens === 1 ? '' : 's'}`
                                            : `Select ${excessTokens - this.state.discardSelections.length} more`}
                                    </button>
                                </div>
                            </div>
                        )}

                        {isMyTurn && isStuck && actionPhase === 'Normal' && (
                            <div className="sd-banner is-stuck">
                                <SDIcon id="warning" size={18} color="#9a4a00" bg="#ffe8cf" />
                                <span>No legal moves remain. Replenish the board to continue (opponent gets 1 scroll).</span>
                            </div>
                        )}

                        {/* On-table move ticker (replaces toasts) */}
                        <Ticker lastMove={lastMove} currentPlayerId={currentPlayerId} people={people} myId={myId} />

                        <div className="sd-split-columns">
                            {/* Left column: Opponent, Board & Action Bar, You */}
                            <div className="sd-col-left">
                                {this.renderPlayerCard(false)}

                                {/* Shared pool controls */}
                                <div className="sd-panel sd-board-controls">
                                    <div className="sd-pool-stats">
                                        <span className="sd-pool-stat" title="Privilege scrolls above the board">
                                            <SDIcon id="scroll" size={18} />
                                            <span>Scrolls</span>
                                            <b key={privilegesAboveBoard} className="sd-bump">{privilegesAboveBoard}</b>
                                        </span>
                                        <span className="sd-pool-stat" title="Tokens waiting in the bag">
                                            <SDIcon id="bag" size={18} />
                                            <span>Bag</span>
                                            <b key={bagSize} className="sd-bump">{bagSize}</b>
                                        </span>
                                    </div>
                                    {isMyTurn && actionPhase === 'Normal' && (
                                        <div className="sd-pool-actions">
                                            <button
                                                type="button"
                                                className={cx('sd-btn sd-btn-sm', this.state.isPrivilegeMode ? 'sd-btn-amber' : 'sd-btn-soft')}
                                                disabled={privileges <= 0}
                                                title={privileges <= 0 ? 'You have no Privilege scrolls' : 'Spend 1 scroll to take a non-Gold token'}
                                                onClick={() => {
                                                    sfx.tap();
                                                    this.setState({
                                                        isPrivilegeMode: !this.state.isPrivilegeMode,
                                                        selectedCells: [],
                                                        selectedGoldCoord: null
                                                    });
                                                }}
                                            >
                                                <SDIcon id="scroll" size={16} />
                                                <span>{this.state.isPrivilegeMode ? 'Cancel scroll' : `Spend scroll (${privileges})`}</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="sd-btn sd-btn-sm sd-btn-soft"
                                                disabled={bagSize <= 0}
                                                title={bagSize <= 0 ? 'Bag is empty' : 'Refill empty board slots from the bag; opponent gains 1 scroll'}
                                                onClick={() => { sfx.tap(); mp.replenishBoard(isStuck); }}
                                            >
                                                <SDIcon id="replenish" size={15} color="#5b43c4" />
                                                <span>Replenish ({bagSize})</span>
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* 5x5 Central Board */}
                                <div className="sd-panel sd-board-panel">
                                    <div className="sd-grid-5x5">
                                        {board.map((row, r) =>
                                            row.map((token, c) => {
                                                const isSelected = this.state.selectedCells.some(cell => cell[0] === r && cell[1] === c);
                                                const isGoldSelected = !!(
                                                    this.state.selectedGoldCoord &&
                                                    this.state.selectedGoldCoord[0] === r &&
                                                    this.state.selectedGoldCoord[1] === c
                                                );
                                                const isMatching = isMyTurn && actionPhase === 'SelectMatchingToken' &&
                                                    token === pendingAbilityInfo?.targetColor;
                                                const isDimmed = isMyTurn && (
                                                    (this.state.isPrivilegeMode && (!token || token === 'gold')) ||
                                                    (actionPhase === 'SelectMatchingToken' && token !== pendingAbilityInfo?.targetColor)
                                                );

                                                return (
                                                    <BoardCell
                                                        key={`${r}-${c}`}
                                                        row={r}
                                                        col={c}
                                                        token={token}
                                                        selected={isSelected}
                                                        goldSelected={isGoldSelected}
                                                        matchingHighlight={isMatching}
                                                        dimmed={isDimmed}
                                                        interactive={isMyTurn && (actionPhase === 'Normal' || actionPhase === 'SelectMatchingToken')}
                                                        towards={moveTowards}
                                                        onClick={() => this.handleCellClick(r, c, token)}
                                                    />
                                                );
                                            })
                                        )}
                                    </div>

                                    {this.renderActionBar(isMyTurn, lineCheck, excessTokens)}

                                    {/* Compact privilege trigger reminder */}
                                    <div className="sd-rule-hints">
                                        <span className="sd-hint-lead">
                                            <SDIcon id="scroll" size={15} />
                                            <span>Opponent gains a scroll for:</span>
                                        </span>
                                        <span className="sd-hint-item">
                                            <span className="sd-coins">
                                                <GemCoin color="blue" size={14} />
                                                <GemCoin color="blue" size={14} />
                                                <GemCoin color="blue" size={14} />
                                            </span>
                                            <span>3 same colour</span>
                                        </span>
                                        <span className="sd-hint-item">
                                            <span className="sd-coins">
                                                <GemCoin color="pearl" size={14} />
                                                <GemCoin color="pearl" size={14} />
                                            </span>
                                            <span>2 pearls</span>
                                        </span>
                                    </div>
                                </div>

                                {this.renderPlayerCard(true)}
                            </div>

                            {/* Right column: Pyramid, Royals, Reserved */}
                            <div className="sd-col-right">
                                <div className="sd-panel sd-pyramid-panel">
                                    <h3>Jewel cards</h3>
                                    {[3, 2, 1].map(level => {
                                        const row = pyramid[level as 1 | 2 | 3] || [];
                                        const deckSize = deckSizes[String(level) as '1' | '2' | '3'] || 0;
                                        const canBlindReserve = isMyTurn && actionPhase === 'Normal' && !!this.state.selectedGoldCoord && deckSize > 0 && reserved.length < 3;
                                        return (
                                            <div key={level} className={`sd-pyramid-row level-${level}`}>
                                                <div className="sd-pyramid-cards">
                                                    {row.map((card, idx) => (
                                                        <PyramidSlot
                                                            key={`${level}-${idx}`}
                                                            card={card}
                                                            towards={moveTowards}
                                                            renderCard={(c) => this.renderCardComponent(c, true, isMyTurn && actionPhase === 'Normal')}
                                                        />
                                                    ))}
                                                </div>

                                                <div className="sd-deck-slot">
                                                    <PlayingCard
                                                        card={getDeckBackDefinition(level)}
                                                        width="100px"
                                                        height="140px"
                                                        customIcons={SPLENDOR_DUEL_ICONS}
                                                        isFlipped={true}
                                                    />
                                                    <div className="sd-deck-overlay">
                                                        <span className="sd-deck-count">&times;{deckSize}</span>
                                                        {canBlindReserve && (
                                                            <button
                                                                type="button"
                                                                className="sd-btn sd-btn-amber sd-btn-xs sd-reserve-blind-btn"
                                                                onClick={() => {
                                                                    sfx.tap();
                                                                    mp.reserveCard(null, level, this.state.selectedGoldCoord);
                                                                    this.setState({ selectedGoldCoord: null });
                                                                }}
                                                            >
                                                                Reserve blind
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="sd-panel sd-royals-panel">
                                    <h3>Royal cards</h3>
                                    <div className="sd-royals-row">
                                        {royalsPool.length === 0 ? (
                                            <p className="sd-muted">All Royal cards have been claimed.</p>
                                        ) : (
                                            royalsPool.map((royal: RoyalCard) => {
                                                const canClaim = isMyTurn && actionPhase === 'SelectRoyal';
                                                return (
                                                    <button
                                                        key={royal.id}
                                                        type="button"
                                                        disabled={!canClaim}
                                                        className={cx('sd-royal-pool-card sd-royal-card', canClaim && 'is-claimable')}
                                                        aria-label={`Claim Royal card worth ${royal.points} prestige`}
                                                        onClick={() => { if (canClaim) { sfx.tap(); mp.selectRoyal(royal.id); } }}
                                                    >
                                                        <PlayingCard
                                                            card={getRoyalCardDefinition(royal)}
                                                            width="88px"
                                                            customIcons={SPLENDOR_DUEL_ICONS}
                                                            hoverable={canClaim}
                                                        />
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                <div className="sd-panel sd-reserved-panel">
                                    <h3>Your reserved cards <small>({reserved.length}/3)</small></h3>
                                    <div className="sd-reserved-row">
                                        {reserved.length === 0 ? (
                                            <p className="sd-muted">No reserved cards. Select a Gold token on the board to reserve one.</p>
                                        ) : (
                                            reserved.map((card: Card) => {
                                                const isNew = fresh(myId, `${gameId}-res-${card.id}`, 900);
                                                return (
                                                    <div key={card.id} className={cx('sd-reserved-wrap', isNew && 'is-deal')}>
                                                        {this.renderCardComponent(card, false, isMyTurn && actionPhase === 'Normal')}
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Portaled Joker colour assignment modal (z-index > 9999) */}
                        {this.state.selectedJokerCardId && (
                            <Portal>
                                <div className="sd-modal-backdrop" role="dialog" aria-modal="true" aria-label="Assign Joker colour">
                                    <div className="sd-modal">
                                        <h3>Assign Joker colour</h3>
                                        <p className="sd-muted">Choose one of your owned bonus colours for this Joker to copy permanently:</p>
                                        <div className="sd-joker-choices">
                                            {GEM_COLORS.map(col => {
                                                const count = bonuses[col] || 0;
                                                if (count <= 0) return null;
                                                return (
                                                    <button
                                                        key={col}
                                                        type="button"
                                                        className="sd-btn sd-btn-soft sd-joker-btn"
                                                        onClick={() => {
                                                            sfx.tap();
                                                            mp.purchaseCard(this.state.selectedJokerCardId, col);
                                                            this.setState({ selectedJokerCardId: null });
                                                        }}
                                                    >
                                                        <GemCoin color={col} size={24} />
                                                        <span>{gemName(col)}</span>
                                                        <span className="sd-joker-owned">+{count} owned</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <button
                                            type="button"
                                            className="sd-btn sd-btn-ghost sd-btn-block"
                                            onClick={() => { sfx.tap(); this.setState({ selectedJokerCardId: null }); }}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            </Portal>
                        )}
                    </div>
                )
            },
            'tableau': {
                'icon': 'address-card',
                'label': 'Tableau',
                'view': (
                    <SplendorDuelTableauView
                        people={people}
                        myId={myId}
                        opponentId={opponentId}
                        cards={cards}
                        royals={royals}
                        prestige={prestige}
                        crowns={crowns}
                        privileges={privileges}
                        tokens={tokens}
                        opponentCards={opponentCards}
                        opponentRoyals={opponentRoyals}
                        opponentPrestige={opponentPrestige}
                        opponentCrowns={opponentCrowns}
                        opponentPrivileges={opponentPrivileges}
                        opponentReservedCount={opponentReservedCount}
                        opponentTokens={opponentTokens}
                    />
                )
            },
            'history': {
                'icon': 'scroll',
                'label': 'Log',
                'view': <SplendorDuelLogView log={log || []} people={people} myId={myId} />
            },
            'rules': {
                'icon': 'book',
                'label': 'Rules',
                'view': <SplendorDuelRulesView />
            },
            'settings': {
                'icon': 'cogs',
                'label': 'Settings',
                'view': <SplendorDuelSettingsView isHost={isHost} MP={mp} />
            }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': GAME_NAME,
            'topBarContent': (
                <span className="sd-topbar">
                    <span className="sd-topbar-stat" title="Your Prestige points">
                        <SDIcon id="star" size={15} />
                        <b key={prestige}>{prestige}</b>
                    </span>
                    <span className="sd-topbar-stat" title="Your Crowns">
                        <SDIcon id="crown" size={15} />
                        <b key={crowns}>{crowns}</b>
                    </span>
                    <span className="sd-topbar-stat" title="Your Privilege scrolls">
                        <SDIcon id="scroll" size={15} />
                        <b key={privileges}>{privileges}</b>
                    </span>
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': isMyTurn ? 'attention-bg' : ''
        });
    }
}
