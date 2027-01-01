/**
 * CoupViews.tsx — Lobby, Active Table (with Hide/Show card privacy + Reformation & Inquisitor),
 * Game Over + Post-Game Stats, Log, Settings, and Main Page wrapper.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import {
    actionCanBeBlockedBy,
    actionCanBeChallenged,
    actionIsOffensive,
    actionNeedsTarget,
    activeCharactersFor,
    copiesPerCharacter
} from '../CoupGameState';
import {
    CoupAction,
    CoupAllegiance,
    CoupCard,
    CoupCardSlot,
    CoupCardState,
    CoupConfig,
    CoupGameState,
    CoupReaction,
    CoupVariant,
    CoupViewPlayer,
    CoupViewState,
    DEFAULT_COUP_CONFIG
} from '../CoupTypes';
import { actionIconId, actionLabel, ALLEGIANCES, CP_PALETTE, roleFor, ROLES } from '../CoupAssets';
import sfx, { synth } from '../CoupSound';
import {
    AllegianceBadge,
    CharacterCard,
    CoinBadge,
    cx,
    EventLine,
    Icon,
    MoveTicker,
    PendingStage,
    PostGameStatsPanel,
    requiredRoleNames
} from './CoupBits';
import { CoupRulesView } from './CoupRules';

const GAME_NAME = 'Coup';

// ===========================================================================
// Lobby
// ===========================================================================

export interface CoupLobbyProps extends ViewPropsInterface {
    variant?: CoupVariant;
    config?: CoupConfig;
    playerCount?: number;
}

const LobbyHero: React.FC<{ config: CoupConfig }> = ({ config }) => {
    const roles = activeCharactersFor(config);
    return (
        <div className="cp-hero" aria-hidden="true">
            <div className="cp-hero-fan">
                {roles.map((card, i) => (
                    <span
                        key={card}
                        className="cp-hero-card"
                        style={{ '--r': `${(i - 2) * 8}deg`, '--y': `${Math.abs(i - 2) * 6}px` } as React.CSSProperties}
                    >
                        <CharacterCard slot={{ card, state: CoupCardState.Active }} size="mini" />
                    </span>
                ))}
            </div>
            <div className="cp-hero-copy">
                <h2>{config.reformation ? 'Coup: Reformation' : 'Coup'}</h2>
                <p className="cp-muted">
                    {config.reformation
                        ? 'Factions, shifting allegiances, Treasury embezzlement, and courtly betrayal.'
                        : 'Bluff, scheme, and outlast the court. Every player plays from their own device.'}
                </p>
            </div>
        </div>
    );
};

const ConfigPicker: React.FC<{
    config: CoupConfig;
    onPatch?: (patch: Partial<CoupConfig>) => void;
}> = ({ config, onPatch }) => (
    <div className="cp-panel cp-options">
        <h3>Game mode &amp; modules</h3>

        <div className="cp-variant-grid" role="radiogroup" aria-label="Coup expansion">
            <button
                type="button"
                role="radio"
                aria-checked={!config.reformation}
                className={cx('cp-variant-card', !config.reformation && 'on')}
                disabled={!onPatch}
                onClick={onPatch ? () => { sfx.tap(); onPatch({ reformation: false }); } : undefined}
            >
                <b>Base Coup</b>
                <small>Pure free-for-all bluffing and deduction.</small>
                {!config.reformation && <span className="cp-variant-tick" aria-hidden="true"><Icon id="check" size={11} color="#ffffff" /></span>}
            </button>
            <button
                type="button"
                role="radio"
                aria-checked={config.reformation}
                className={cx('cp-variant-card', config.reformation && 'on')}
                disabled={!onPatch}
                onClick={onPatch ? () => { sfx.tap(); onPatch({ reformation: true }); } : undefined}
            >
                <b>Coup: Reformation</b>
                <small>Reformist vs Loyalist teams, Treasury, Convert &amp; Embezzle.</small>
                {config.reformation && <span className="cp-variant-tick" aria-hidden="true"><Icon id="check" size={11} color="#ffffff" /></span>}
            </button>
        </div>

        <div className="cp-variant-grid" role="radiogroup" aria-label="Fifth court role">
            <button
                type="button"
                role="radio"
                aria-checked={!config.useInquisitor}
                className={cx('cp-variant-card', !config.useInquisitor && 'on')}
                disabled={!onPatch}
                onClick={onPatch ? () => { sfx.tap(); onPatch({ useInquisitor: false, contessaBlocksInquisitor: false }); } : undefined}
            >
                <span className="cp-opt-head"><Icon id="coin_ambassador" size={18} /><b>Ambassador</b></span>
                <small>Draw 2 cards to exchange with your hand. Blocks Steal.</small>
                {!config.useInquisitor && <span className="cp-variant-tick" aria-hidden="true"><Icon id="check" size={11} color="#ffffff" /></span>}
            </button>
            <button
                type="button"
                role="radio"
                aria-checked={config.useInquisitor}
                className={cx('cp-variant-card', config.useInquisitor && 'on')}
                disabled={!onPatch}
                onClick={onPatch ? () => { sfx.tap(); onPatch({ useInquisitor: true }); } : undefined}
            >
                <span className="cp-opt-head"><Icon id="coin_inquisitor" size={18} /><b>Inquisitor</b></span>
                <small>Exchange 1 card, OR examine an opponent&rsquo;s card and force a swap.</small>
                {config.useInquisitor && <span className="cp-variant-tick" aria-hidden="true"><Icon id="check" size={11} color="#ffffff" /></span>}
            </button>
        </div>

        <div className="cp-toggles">
            {config.useInquisitor && (
                <button
                    type="button"
                    role="switch"
                    aria-checked={config.contessaBlocksInquisitor}
                    className={cx('cp-switch-row', config.contessaBlocksInquisitor && 'on')}
                    disabled={!onPatch}
                    onClick={onPatch ? () => { sfx.tap(); onPatch({ contessaBlocksInquisitor: !config.contessaBlocksInquisitor }); } : undefined}
                >
                    <Icon id="coin_contessa" size={20} />
                    <span className="cp-switch-copy">
                        <b>Contessa blocks Inquisitor</b>
                        <small>Optional rule: target of Examine may block by claiming Contessa.</small>
                    </span>
                    <span className={cx('cp-switch-pill', config.contessaBlocksInquisitor && 'on')} aria-hidden="true"><i /></span>
                </button>
            )}

            <button
                type="button"
                role="switch"
                aria-checked={config.fairTwoPlayer}
                className={cx('cp-switch-row', config.fairTwoPlayer && 'on')}
                disabled={!onPatch}
                onClick={onPatch ? () => { sfx.tap(); onPatch({ fairTwoPlayer: !config.fairTwoPlayer }); } : undefined}
            >
                <Icon id="coin" size={20} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                <span className="cp-switch-copy">
                    <b>2-Player Balance</b>
                    <small>In a 2-player duel, the starting player begins with 1 coin instead of 2.</small>
                </span>
                <span className={cx('cp-switch-pill', config.fairTwoPlayer && 'on')} aria-hidden="true"><i /></span>
            </button>
        </div>
    </div>
);

const LobbyBody: React.FC<CoupLobbyProps & { host: boolean }> = ({ MP: mp, config, playerCount, host }) => {
    const cfg = config || DEFAULT_COUP_CONFIG;
    const n = playerCount || 1;
    const ok = n >= 2 && n <= 10;
    const copies = copiesPerCharacter(Math.max(2, n));
    return (
        <div className="cp-page cp-lobby">
            <LobbyHero config={cfg} />
            <div className="cp-panel cp-lobby-card">
                {mp.getPluginView('lobby', 'SetNameWithLobby')}
                <p className={cx('cp-lobby-note', ok && 'ready')}>
                    {n < 2
                        ? 'Coup needs 2 to 10 players. Waiting for more players to join.'
                        : n > 10
                            ? `Coup supports up to 10 players (${n} currently in room).`
                            : host
                                ? `${n} players ready · Deck: ${copies} of each character (${copies * 5} cards).`
                                : `${n} players in the court (${copies * 5}-card deck). Waiting for the host to start.`}
                </p>
            </div>
            <ConfigPicker config={cfg} onPatch={host ? (patch) => mp.setConfig(patch) : undefined} />
        </div>
    );
};

export class CoupHostLobby extends React.Component<CoupLobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
            'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <CoupRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

export class CoupClientLobby extends React.Component<CoupLobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <CoupRulesView /> }
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { 'gameName': GAME_NAME, 'links': links });
    }
}

// ===========================================================================
// Active Table
// ===========================================================================

export interface CoupMainProps extends ViewPropsInterface {
    game: CoupViewState;
    people: People;
    myId: string;
    isHost: boolean;
}

interface TableState {
    cardsHidden: boolean;
    draftAction: CoupAction | null;
    draftTarget: string | null;
    selectedCardIdx: number | null;
    keepIndices: number[];
}

function doesViewerNeedAttention(game: CoupViewState, myId: string): boolean {
    if (game.phase === CoupGameState.GameOver) return false;
    const me = game.players.find(p => p.id === myId);
    if (!me || me.isDead) return false;

    if (game.phase === CoupGameState.ChooseAllegiance || game.phase === CoupGameState.PlayAction) {
        return game.currentPlayerId === myId;
    }
    const p = game.pending;
    if (!p) return false;
    if (game.phase === CoupGameState.PlayReaction) {
        return p.eligibleReactors.indexOf(myId) !== -1 && p.passedIds.indexOf(myId) === -1;
    }
    if (game.phase === CoupGameState.ChallengeReaction) {
        return (p.blockerId || p.actorId) === myId;
    }
    if (game.phase === CoupGameState.ChallengeResult) {
        return p.loserId === myId;
    }
    if (game.phase === CoupGameState.AmbassadorCardChange) {
        return p.actorId === myId;
    }
    if (game.phase === CoupGameState.InquisitorChooseCard) {
        return p.targetId === myId;
    }
    if (game.phase === CoupGameState.InquisitorDecide) {
        return p.actorId === myId;
    }
    return false;
}

export class CoupTable extends React.Component<CoupMainProps, TableState> {
    constructor(props: CoupMainProps) {
        super(props);
        this.state = {
            cardsHidden: false,
            draftAction: null,
            draftTarget: null,
            selectedCardIdx: null,
            keepIndices: []
        };
    }

    public componentDidUpdate(prev: CoupMainProps) {
        if (prev.game.gameId !== this.props.game.gameId || prev.game.seq !== this.props.game.seq || prev.game.phase !== this.props.game.phase) {
            this.setState({
                draftAction: null,
                draftTarget: null,
                selectedCardIdx: null,
                keepIndices: []
            });
        }
    }

    private myPlayer(): CoupViewPlayer | undefined {
        return this.props.game.players.find(p => p.id === this.props.myId);
    }

    private legalTargetsFor(action: CoupAction): CoupViewPlayer[] {
        const { game, myId } = this.props;
        const me = this.myPlayer();
        if (!me) return [];

        if (action === CoupAction.Convert) {
            return game.players.filter((p) => {
                if (p.isDead) return false;
                const cost = p.id === myId ? 1 : 2;
                return me.coins >= cost;
            });
        }

        const offensive = actionIsOffensive(action);
        return game.players.filter((p) => {
            if (p.id === myId || p.isDead) return false;
            if (game.config.reformation && offensive && !game.allSameTeam && me.allegiance && p.allegiance === me.allegiance) {
                return false;
            }
            return true;
        });
    }

    private pickAction(action: CoupAction) {
        sfx.tap();
        if (!actionNeedsTarget(action)) {
            this.setState({ draftAction: action, draftTarget: null });
            return;
        }
        const targets = this.legalTargetsFor(action);
        const existingValid = this.state.draftTarget && targets.some(t => t.id === this.state.draftTarget);
        const autoTarget = existingValid
            ? this.state.draftTarget
            : (targets.length === 1 ? targets[0].id : null);
        this.setState({ draftAction: action, draftTarget: autoTarget });
    }

    private pickTarget(targetId: string) {
        sfx.tap();
        this.setState({ draftTarget: targetId });
    }

    private submitAction() {
        const { draftAction, draftTarget } = this.state;
        if (!draftAction) return;
        if (actionNeedsTarget(draftAction) && !draftTarget) return;
        this.props.MP.takeAction(draftAction, draftTarget);
        this.setState({ draftAction: null, draftTarget: null });
    }

    private toggleExchangePick(poolIdx: number, needed: number) {
        sfx.tap();
        const cur = this.state.keepIndices;
        if (cur.indexOf(poolIdx) !== -1) {
            this.setState({ keepIndices: cur.filter(i => i !== poolIdx) });
        } else if (cur.length < needed) {
            this.setState({ keepIndices: [...cur, poolIdx] });
        } else if (needed === 1) {
            this.setState({ keepIndices: [poolIdx] });
        } else {
            this.setState({ keepIndices: [...cur.slice(1), poolIdx] });
        }
    }

    private toggleHidden = () => {
        sfx.tap();
        this.setState((s) => ({ cardsHidden: !s.cardsHidden }));
    };

    private renderOpponent(opp: CoupViewPlayer) {
        const { game, people, myId } = this.props;
        const { draftAction, draftTarget } = this.state;
        const who = people[opp.id];
        const me = this.myPlayer();
        const isTurn = (game.phase === CoupGameState.PlayAction || game.phase === CoupGameState.ChooseAllegiance) &&
            game.currentPlayerId === opp.id;
        const pending = game.pending;
        const legalTargets = draftAction ? this.legalTargetsFor(draftAction) : [];
        const isTargetable = game.phase === CoupGameState.PlayAction &&
            game.currentPlayerId === myId &&
            !!draftAction &&
            actionNeedsTarget(draftAction) &&
            legalTargets.some(t => t.id === opp.id);
        const isSelectedTarget = isTargetable && draftTarget === opp.id;
        const isTeammateLocked = game.config.reformation &&
            !game.allSameTeam &&
            !!me && !!me.allegiance &&
            opp.allegiance === me.allegiance &&
            !opp.isDead;

        let statusTag: { text: string; tone: string } | null = null;
        if (opp.isDead) {
            statusTag = { text: 'Out', tone: 'dead' };
        } else if (pending) {
            if (game.phase === CoupGameState.PlayReaction && pending.passedIds.indexOf(opp.id) !== -1) {
                statusTag = { text: 'Allowed', tone: 'ok' };
            } else if (pending.blockerId === opp.id) {
                statusTag = { text: 'Blocking', tone: 'sky' };
            } else if (pending.challengerId === opp.id) {
                statusTag = { text: 'Challenging', tone: 'warn' };
            } else if (pending.loserId === opp.id && game.phase === CoupGameState.ChallengeResult) {
                statusTag = { text: 'Losing card', tone: 'danger' };
            } else if (pending.targetId === opp.id && game.phase === CoupGameState.InquisitorChooseCard) {
                statusTag = { text: 'Showing card', tone: 'warn' };
            } else if (pending.actorId === opp.id) {
                statusTag = { text: 'Acting', tone: 'house' };
            }
        } else if (isTurn) {
            statusTag = { text: 'Turn', tone: 'house' };
        }

        const Tag: any = isTargetable ? 'button' : 'div';
        return (
            <Tag
                key={opp.id}
                type={isTargetable ? 'button' : undefined}
                onClick={isTargetable ? () => this.pickTarget(opp.id) : undefined}
                className={cx(
                    'cp-seat cp-panel',
                    opp.isDead && 'is-dead',
                    isTurn && 'is-turn',
                    isTargetable && 'is-targetable',
                    isSelectedTarget && 'is-targeted',
                    isTeammateLocked && 'is-ally'
                )}
                style={{ '--acc': who ? who.accent : '#94a3b8' } as React.CSSProperties}
            >
                <div className="cp-seat-head">
                    <PlayerAvatar p={who} size={28} />
                    <div className="cp-seat-meta">
                        <span className="cp-seat-name">{who ? who.name : 'Player'}</span>
                        <div className="cp-seat-badges">
                            {opp.allegiance && <AllegianceBadge allegiance={opp.allegiance} compact={true} />}
                            {statusTag && <span className={cx('cp-seat-tag', statusTag.tone)}>{statusTag.text}</span>}
                        </div>
                    </div>
                    <CoinBadge coins={opp.coins} size="sm" warning={!opp.isDead && opp.coins >= 10} />
                </div>
                <div className="cp-seat-cards">
                    {opp.cards.map((slot, idx) => (
                        <CharacterCard key={idx} slot={slot} size="mini" />
                    ))}
                </div>
            </Tag>
        );
    }

    private renderActionControls(me: CoupViewPlayer) {
        const { game, people, myId, isHost, MP: mp } = this.props;
        const { cardsHidden, draftAction, draftTarget, selectedCardIdx, keepIndices } = this.state;
        const cfg = game.config;

        if (me.isDead) {
            return (
                <div className="cp-action-hint">
                    <Icon id="skull" size={18} color={CP_PALETTE.muted} />
                    <span>You have been eliminated &mdash; watching the rest of the court.</span>
                </div>
            );
        }

        // 0. Reformation setup: first player chooses starting allegiance
        if (game.phase === CoupGameState.ChooseAllegiance) {
            if (game.currentPlayerId !== myId) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[game.currentPlayerId]} size={22} />
                        <span>is choosing the opening allegiance</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }
            return (
                <div className="cp-allegiance-pick">
                    <p className="cp-hint-line">
                        <b>Reformation setup:</b> Choose your allegiance. All other seats will alternate clockwise after you.
                    </p>
                    <div className="cp-allegiance-grid">
                        {([CoupAllegiance.Reformist, CoupAllegiance.Loyalist] as CoupAllegiance[]).map((alg) => {
                            const meta = ALLEGIANCES[alg];
                            return (
                                <button
                                    key={alg}
                                    type="button"
                                    className="cp-alg-btn"
                                    style={{ background: meta.fill, color: meta.ink, borderColor: meta.border }}
                                    onClick={() => mp.chooseAllegiance(alg)}
                                >
                                    <Icon id={meta.icon} size={28} color={meta.ink} bg={meta.fill} />
                                    <b>{meta.name}</b>
                                </button>
                            );
                        })}
                    </div>
                </div>
            );
        }

        // 1. PlayAction — current player chooses an action
        if (game.phase === CoupGameState.PlayAction) {
            if (game.currentPlayerId !== myId) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[game.currentPlayerId]} size={22} />
                        <span>is deciding their move</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            const mustCoup = me.coins >= 10;
            // Hide the "In hand" indicators whenever cards are hidden so shoulder-surfers can't read them!
            const heldRoles = cardsHidden
                ? new Set<CoupCard>()
                : new Set(me.cards.filter(c => c.state === CoupCardState.Active).map(c => c.card));

            const hasOffensiveTargets = this.legalTargetsFor(CoupAction.Coup).length > 0;
            const canConvertAnyone = cfg.reformation && me.coins >= 1 && !mustCoup;
            const canEmbezzle = cfg.reformation && game.treasury > 0 && !mustCoup;

            const basicActions: Array<{ id: CoupAction; title: string; sub: string; disabled: boolean }> = [
                { id: CoupAction.Income, title: 'Income', sub: '+1 safe', disabled: mustCoup },
                { id: CoupAction.ForeignAid, title: 'Foreign Aid', sub: '+2', disabled: mustCoup },
                { id: CoupAction.Coup, title: 'Coup', sub: '−7 kill', disabled: me.coins < 7 || !hasOffensiveTargets }
            ];

            const fifthCard = cfg.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador;
            const charActions: Array<{ id: CoupAction; card: CoupCard; title: string; sub: string; disabled: boolean }> = [
                { id: CoupAction.Duke, card: CoupCard.Duke, title: 'Tax', sub: 'Duke +3', disabled: mustCoup },
                { id: CoupAction.Captain, card: CoupCard.Captain, title: 'Steal', sub: 'Captain +2', disabled: mustCoup || !hasOffensiveTargets },
                { id: CoupAction.Assassin, card: CoupCard.Assassin, title: 'Assassinate', sub: 'Assassin −3', disabled: mustCoup || me.coins < 3 || !hasOffensiveTargets },
                {
                    id: CoupAction.Ambassador,
                    card: fifthCard,
                    title: 'Exchange',
                    sub: cfg.useInquisitor ? 'Inquisitor (1)' : 'Ambassador (2)',
                    disabled: mustCoup
                }
            ];
            if (cfg.useInquisitor) {
                charActions.push({
                    id: CoupAction.InquisitorExamine,
                    card: CoupCard.Inquisitor,
                    title: 'Examine',
                    sub: 'Inquisitor inspect',
                    disabled: mustCoup || !hasOffensiveTargets
                });
            }

            const needsTarget = !!draftAction && actionNeedsTarget(draftAction);
            const legalTargets = draftAction ? this.legalTargetsFor(draftAction) : [];
            const targetPerson = draftTarget ? people[draftTarget] : undefined;
            const canConfirm = !!draftAction && (!needsTarget || !!draftTarget);

            const confirmLabel = () => {
                if (!draftAction) return mustCoup ? 'Pick Coup and choose a target' : 'Choose an action above';
                if (needsTarget && !draftTarget) {
                    return draftAction === CoupAction.Convert
                        ? 'Choose who to convert'
                        : `Pick a target for ${actionLabel(draftAction, cfg.useInquisitor)}`;
                }
                const tName = draftTarget === myId ? 'yourself' : (targetPerson ? targetPerson.name : 'target');
                switch (draftAction) {
                    case CoupAction.Income: return 'Take Income (+1 coin)';
                    case CoupAction.ForeignAid: return 'Take Foreign Aid (+2 coins)';
                    case CoupAction.Coup: return `Launch Coup on ${tName} (−7 coins)`;
                    case CoupAction.Duke: return 'Claim Duke: Tax (+3 coins)';
                    case CoupAction.Captain: return `Claim Captain: Steal from ${tName}`;
                    case CoupAction.Assassin: return `Claim Assassin: Assassinate ${tName} (−3 coins)`;
                    case CoupAction.Ambassador: return cfg.useInquisitor ? 'Claim Inquisitor: Exchange 1 card' : 'Claim Ambassador: Exchange 2 cards';
                    case CoupAction.InquisitorExamine: return `Claim Inquisitor: Examine ${tName}`;
                    case CoupAction.Convert:
                        return draftTarget === myId
                            ? 'Convert yourself (−1 to Treasury)'
                            : `Convert ${tName} (−2 to Treasury)`;
                    case CoupAction.Embezzle:
                        return `Embezzle Treasury (+${game.treasury}, claim No Duke)`;
                    default: return 'Confirm action';
                }
            };

            return (
                <div className="cp-act-builder">
                    {mustCoup && (
                        <div className="cp-mandatory-note">
                            <Icon id="coup" size={15} color={CP_PALETTE.dangerInk} bg={CP_PALETTE.dangerFill} />
                            <span>You have {me.coins} coins &mdash; you must launch a Coup.</span>
                        </div>
                    )}

                    <div className="cp-act-grid basic">
                        {basicActions.map((a) => {
                            const on = draftAction === a.id;
                            return (
                                <button
                                    key={a.id}
                                    type="button"
                                    disabled={a.disabled}
                                    aria-pressed={on}
                                    className={cx('cp-act-btn', a.id === CoupAction.Coup && 'is-coup', on && 'on')}
                                    onClick={() => this.pickAction(a.id)}
                                >
                                    <Icon
                                        id={actionIconId(a.id, cfg.useInquisitor)}
                                        size={20}
                                        color={a.id === CoupAction.Coup ? CP_PALETTE.dangerInk : CP_PALETTE.goldInk}
                                        bg={a.id === CoupAction.Coup ? CP_PALETTE.dangerFill : CP_PALETTE.goldFill}
                                    />
                                    <span className="cp-act-copy">
                                        <b>{a.title}</b>
                                        <small>{a.sub}</small>
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {cfg.reformation && (
                        <div className="cp-act-grid reform">
                            <button
                                type="button"
                                disabled={!canConvertAnyone}
                                aria-pressed={draftAction === CoupAction.Convert}
                                className={cx('cp-act-btn is-reform', draftAction === CoupAction.Convert && 'on')}
                                onClick={() => this.pickAction(CoupAction.Convert)}
                            >
                                <Icon id="convert" size={20} color="#075985" bg="#daf1ff" />
                                <span className="cp-act-copy">
                                    <b>Convert</b>
                                    <small>−1 self · −2 other</small>
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={!canEmbezzle}
                                aria-pressed={draftAction === CoupAction.Embezzle}
                                className={cx('cp-act-btn is-embezzle', draftAction === CoupAction.Embezzle && 'on')}
                                onClick={() => this.pickAction(CoupAction.Embezzle)}
                            >
                                <Icon id="embezzle" size={20} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                                <span className="cp-act-copy">
                                    <b>Embezzle</b>
                                    <small>{game.treasury > 0 ? `+${game.treasury} Treasury (No Duke)` : 'Treasury empty'}</small>
                                </span>
                            </button>
                        </div>
                    )}

                    <div className="cp-act-grid chars">
                        {charActions.map((a) => {
                            const on = draftAction === a.id;
                            const role = ROLES[a.card];
                            const owned = heldRoles.has(a.card);
                            return (
                                <button
                                    key={a.id}
                                    type="button"
                                    disabled={a.disabled}
                                    aria-pressed={on}
                                    className={cx('cp-act-btn char', on && 'on')}
                                    style={{ '--fill': role.fill, '--deep': role.deep, '--ink': role.ink } as React.CSSProperties}
                                    onClick={() => this.pickAction(a.id)}
                                >
                                    <Icon id={`coin_${role.key}`} size={22} />
                                    <span className="cp-act-copy">
                                        <b>{a.title}</b>
                                        <small>{a.sub}</small>
                                    </span>
                                    {owned && <span className="cp-held-dot" title={`You hold ${role.name}`} />}
                                </button>
                            );
                        })}
                    </div>

                    {needsTarget && (
                        <div className="cp-target-row">
                            <span className="cp-target-label">
                                {draftAction === CoupAction.Convert ? 'Convert who:' : 'Target:'}
                            </span>
                            <div className="cp-target-chips">
                                {legalTargets.map((o) => {
                                    const on = draftTarget === o.id;
                                    const isSelf = o.id === myId;
                                    return (
                                        <button
                                            key={o.id}
                                            type="button"
                                            className={cx('cp-target-chip', on && 'on')}
                                            aria-pressed={on}
                                            onClick={() => this.pickTarget(o.id)}
                                        >
                                            <PlayerAvatar p={people[o.id]} size={20} />
                                            <span>{isSelf ? 'Yourself (−1)' : (people[o.id] ? people[o.id].name : 'Player')}</span>
                                            {draftAction === CoupAction.Convert && o.allegiance
                                                ? <AllegianceBadge allegiance={o.allegiance} compact={true} />
                                                : <CoinBadge coins={o.coins} size="sm" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <button
                        type="button"
                        className={cx('cp-btn block', draftAction === CoupAction.Coup ? 'danger' : 'primary')}
                        disabled={!canConfirm}
                        onClick={() => this.submitAction()}
                    >
                        {confirmLabel()}
                    </button>
                </div>
            );
        }

        // 2. PlayReaction — Allow, Challenge, or Block
        if (game.phase === CoupGameState.PlayReaction && game.pending) {
            const p = game.pending;
            const eligible = p.eligibleReactors.indexOf(myId) !== -1;
            const alreadyPassed = p.passedIds.indexOf(myId) !== -1;

            if (!eligible || alreadyPassed) {
                const waitingOn = p.eligibleReactors.filter(id => p.passedIds.indexOf(id) === -1);
                return (
                    <div className="cp-reaction-wait">
                        <div className="cp-action-hint">
                            <span>
                                {alreadyPassed ? 'You allowed this. ' : ''}
                                Waiting on {waitingOn.length} {waitingOn.length === 1 ? 'player' : 'players'}
                            </span>
                            <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                        </div>
                        {isHost && (
                            <button
                                type="button"
                                className="cp-btn ghost small"
                                onClick={() => mp.endChallengePhase()}
                            >
                                Skip wait &amp; resolve now
                            </button>
                        )}
                    </div>
                );
            }

            const canChallenge = p.blockerId
                ? true
                : (!p.actionProven && actionCanBeChallenged(p.action));
            const actorPlayer = game.players.find(pl => pl.id === p.actorId);
            const canBlock = !p.blockerId && actionCanBeBlockedBy(
                p.action,
                p.actorId,
                p.targetId,
                myId,
                {
                    contessaBlocksInquisitor: cfg.contessaBlocksInquisitor,
                    actorAllegiance: actorPlayer ? actorPlayer.allegiance : null,
                    candidateAllegiance: me.allegiance,
                    allSameTeam: game.allSameTeam
                }
            );
            const isEmbezzleClaim = p.action === CoupAction.Embezzle && !p.blockerId;
            const claimName = requiredRoleNames(p.requiredCards, isEmbezzleClaim);
            const stealerBlockAlt = cfg.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador;
            const altMeta = ROLES[stealerBlockAlt];

            return (
                <div className="cp-react-bar">
                    <div className="cp-react-btns">
                        <button
                            type="button"
                            className="cp-btn mint grow"
                            onClick={() => { sfx.tap(); mp.passReaction(); }}
                        >
                            <Icon id="check" size={16} color="#ffffff" />
                            <span>Allow</span>
                        </button>

                        {canChallenge && (
                            <button
                                type="button"
                                className="cp-btn danger grow"
                                onClick={() => mp.takeReaction(CoupReaction.Challenge)}
                            >
                                <Icon id="challenge" size={16} color="#ffffff" bg={CP_PALETTE.dangerDeep} />
                                <span>{isEmbezzleClaim ? 'Challenge (Has Duke!)' : `Challenge ${claimName}`}</span>
                            </button>
                        )}

                        {canBlock && p.action === CoupAction.ForeignAid && (
                            <button
                                type="button"
                                className="cp-btn primary grow"
                                onClick={() => mp.takeReaction(CoupReaction.Block, CoupCard.Duke)}
                            >
                                <Icon id="block" size={16} color="#ffffff" bg={CP_PALETTE.house} />
                                <span>Block (Duke)</span>
                            </button>
                        )}

                        {canBlock && (p.action === CoupAction.Assassin || p.action === CoupAction.InquisitorExamine) && (
                            <button
                                type="button"
                                className="cp-btn primary grow"
                                onClick={() => mp.takeReaction(CoupReaction.Block, CoupCard.Contessa)}
                            >
                                <Icon id="block" size={16} color="#ffffff" bg={CP_PALETTE.house} />
                                <span>Block (Contessa)</span>
                            </button>
                        )}

                        {canBlock && p.action === CoupAction.Captain && (
                            <>
                                <button
                                    type="button"
                                    className="cp-btn primary grow"
                                    onClick={() => mp.takeReaction(CoupReaction.Block, CoupCard.Captain)}
                                >
                                    <Icon id="coin_captain" size={18} />
                                    <span>Block (Captain)</span>
                                </button>
                                <button
                                    type="button"
                                    className="cp-btn primary grow"
                                    onClick={() => mp.takeReaction(CoupReaction.Block, stealerBlockAlt)}
                                >
                                    <Icon id={`coin_${altMeta.key}`} size={18} />
                                    <span>Block ({altMeta.name})</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            );
        }

        // 3. ChallengeReaction — challenged player proves claim (or proves No Duke on Embezzle)
        if (game.phase === CoupGameState.ChallengeReaction && game.pending) {
            const p = game.pending;
            const challengeeId = p.blockerId || p.actorId;
            if (challengeeId !== myId) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[challengeeId]} size={22} />
                        <span>is responding to the challenge</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            if (p.action === CoupAction.Embezzle && !p.blockerId) {
                if (p.canProveNoDuke) {
                    return (
                        <div className="cp-reveal-bar">
                            <p className="cp-hint-line">
                                <b>Embezzle challenged!</b> You don&rsquo;t hold a Duke &mdash; reveal your hand to prove it, draw replacements, and take the Treasury.
                            </p>
                            <button
                                type="button"
                                className="cp-btn mint block"
                                onClick={() => mp.proveNoDuke()}
                            >
                                Prove No Duke &amp; take Treasury (+{game.treasury})
                            </button>
                        </div>
                    );
                }

                if (cardsHidden) {
                    return (
                        <div className="cp-reveal-bar">
                            <p className="cp-hint-line"><b>You hold the Duke!</b> Show your cards privately to choose which card to lose.</p>
                            <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                                <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                                <span>Show cards to choose</span>
                            </button>
                        </div>
                    );
                }
                const chosenSlot = selectedCardIdx !== null ? me.cards[selectedCardIdx] : null;
                const chosenRole = chosenSlot ? roleFor(chosenSlot.card) : null;
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line">
                            <b>Bluff caught!</b> You hold the Duke &mdash; choose any active card to lose (you don&rsquo;t have to reveal the Duke).
                        </p>
                        <button
                            type="button"
                            className="cp-btn danger block"
                            disabled={selectedCardIdx === null}
                            onClick={() => selectedCardIdx !== null && mp.revealCard(selectedCardIdx)}
                        >
                            {chosenRole ? `Lose ${chosenRole.name}` : 'Tap a card above to lose'}
                        </button>
                    </div>
                );
            }

            if (cardsHidden) {
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line"><b>You were challenged!</b> Show your cards privately to pick one to reveal.</p>
                        <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                            <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                            <span>Show cards to respond</span>
                        </button>
                    </div>
                );
            }

            const chosenSlot = selectedCardIdx !== null ? me.cards[selectedCardIdx] : null;
            const chosenRole = chosenSlot ? roleFor(chosenSlot.card) : null;
            const chosenProves = !!chosenSlot && p.requiredCards.indexOf(chosenSlot.card) !== -1;

            return (
                <div className="cp-reveal-bar">
                    <p className="cp-hint-line">
                        <b>You were challenged!</b> Tap a card above to reveal {requiredRoleNames(p.requiredCards)}, or concede a card.
                    </p>
                    <button
                        type="button"
                        className={cx('cp-btn block', chosenProves ? 'mint' : 'danger')}
                        disabled={selectedCardIdx === null}
                        onClick={() => selectedCardIdx !== null && mp.revealCard(selectedCardIdx)}
                    >
                        {chosenRole
                            ? (chosenProves
                                ? `Reveal ${chosenRole.name} (Prove claim & swap)`
                                : `Concede & lose ${chosenRole.name}`)
                            : 'Tap a card above to reveal'}
                    </button>
                </div>
            );
        }

        // 4. ChallengeResult — player must choose which influence card to lose
        if (game.phase === CoupGameState.ChallengeResult && game.pending) {
            const p = game.pending;
            if (p.loserId !== myId) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[p.loserId || '']} size={22} />
                        <span>is choosing an influence card to lose</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            if (cardsHidden) {
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line"><b>Lose an influence.</b> Show your cards privately to pick which one to flip.</p>
                        <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                            <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                            <span>Show cards to choose</span>
                        </button>
                    </div>
                );
            }

            const chosenSlot = selectedCardIdx !== null ? me.cards[selectedCardIdx] : null;
            const chosenRole = chosenSlot ? roleFor(chosenSlot.card) : null;
            return (
                <div className="cp-reveal-bar">
                    <p className="cp-hint-line">
                        <b>Lose an influence.</b> Tap one of your active cards above to flip it face-up.
                    </p>
                    <button
                        type="button"
                        className="cp-btn danger block"
                        disabled={selectedCardIdx === null}
                        onClick={() => selectedCardIdx !== null && mp.revealCard(selectedCardIdx)}
                    >
                        {chosenRole ? `Lose ${chosenRole.name}` : 'Select a card to lose'}
                    </button>
                </div>
            );
        }

        // 5. AmbassadorCardChange — pick activeCount cards to keep (Ambassador 2 drawn / Inquisitor 1 drawn)
        if (game.phase === CoupGameState.AmbassadorCardChange && game.pending) {
            const p = game.pending;
            if (p.actorId !== myId || !p.drawnCards) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[p.actorId]} size={22} />
                        <span>is choosing cards to keep</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            if (cardsHidden) {
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line"><b>Card Exchange ready.</b> Show your cards privately to view the drawn cards.</p>
                        <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                            <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                            <span>Show cards &amp; exchange</span>
                        </button>
                    </div>
                );
            }

            const activeCards = me.cards.filter(c => c.state === CoupCardState.Active).map(c => c.card);
            const needed = activeCards.length;
            const pool: CoupCard[] = [...activeCards, ...p.drawnCards];
            const ready = keepIndices.length === needed;
            const keptNames = keepIndices.map(i => roleFor(pool[i])?.name || '').filter(Boolean).join(' & ');

            return (
                <div className="cp-exchange-panel">
                    <p className="cp-hint-line">
                        <b>{cfg.useInquisitor ? 'Inquisitor' : 'Ambassador'} Exchange:</b> Pick <b>{needed}</b> {needed === 1 ? 'card' : 'cards'} to keep (the rest return to the deck).
                    </p>
                    <div className="cp-exchange-grid">
                        {pool.map((card, idx) => {
                            const isKept = keepIndices.indexOf(idx) !== -1;
                            const isDrawn = idx >= activeCards.length;
                            return (
                                <CharacterCard
                                    key={idx}
                                    slot={{ card, state: CoupCardState.Active }}
                                    size="normal"
                                    selectable={true}
                                    selected={isKept}
                                    badge={isKept
                                        ? { text: 'Keep', tone: 'good' }
                                        : (isDrawn ? { text: 'Drawn', tone: 'neutral' } : null)}
                                    onClick={() => this.toggleExchangePick(idx, needed)}
                                />
                            );
                        })}
                    </div>
                    <button
                        type="button"
                        className="cp-btn primary block"
                        disabled={!ready}
                        onClick={() => ready && mp.ambassadorAction(keepIndices)}
                    >
                        {ready ? `Keep ${keptNames}` : `Select ${needed - keepIndices.length} more`}
                    </button>
                </div>
            );
        }

        // 6. InquisitorChooseCard — target picks which active card to show secretly
        if (game.phase === CoupGameState.InquisitorChooseCard && game.pending) {
            const p = game.pending;
            if (p.targetId !== myId) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[p.targetId || '']} size={22} />
                        <span>is choosing a card to show secretly</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            if (cardsHidden) {
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line"><b>You are being examined!</b> Show your cards privately to choose which one to reveal.</p>
                        <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                            <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                            <span>Show cards to choose</span>
                        </button>
                    </div>
                );
            }

            const chosenSlot = selectedCardIdx !== null ? me.cards[selectedCardIdx] : null;
            const chosenRole = chosenSlot ? roleFor(chosenSlot.card) : null;
            return (
                <div className="cp-reveal-bar">
                    <p className="cp-hint-line">
                        <b>Inquisitor Examine:</b> Tap one of your active cards above to show privately to {people[p.actorId] ? people[p.actorId].name : 'the Inquisitor'}.
                    </p>
                    <button
                        type="button"
                        className="cp-btn primary block"
                        disabled={selectedCardIdx === null}
                        onClick={() => selectedCardIdx !== null && mp.inquisitorShowCard(selectedCardIdx)}
                    >
                        {chosenRole ? `Show ${chosenRole.name} secretly` : 'Select a card to show'}
                    </button>
                </div>
            );
        }

        // 7. InquisitorDecide — Inquisitor sees target's card and chooses Keep or Force Swap
        if (game.phase === CoupGameState.InquisitorDecide && game.pending) {
            const p = game.pending;
            if (p.actorId !== myId || !p.examinedCard) {
                return (
                    <div className="cp-action-hint">
                        <PlayerInline p={people[p.actorId]} size={22} />
                        <span>is deciding whether to force a card swap</span>
                        <span className="cp-dots" aria-hidden="true"><i /><i /><i /></span>
                    </div>
                );
            }

            if (cardsHidden) {
                return (
                    <div className="cp-reveal-bar">
                        <p className="cp-hint-line"><b>Target&rsquo;s card is ready to inspect.</b> Tap Show to view it privately.</p>
                        <button type="button" className="cp-btn tint block" onClick={this.toggleHidden}>
                            <Icon id="eye" size={16} color="#4c1d95" bg="#efe5ff" />
                            <span>Show examined card</span>
                        </button>
                    </div>
                );
            }

            const role = roleFor(p.examinedCard);
            const targetName = p.targetId && people[p.targetId] ? people[p.targetId].name : 'Target';
            return (
                <div className="cp-examine-decide">
                    <p className="cp-hint-line">
                        <b>Secretly examined {targetName}:</b> They showed <b>{role ? role.name : 'a card'}</b>.
                    </p>
                    <div className="cp-examine-preview">
                        <CharacterCard slot={{ card: p.examinedCard, state: CoupCardState.Active }} size="large" />
                    </div>
                    <div className="cp-react-btns">
                        <button
                            type="button"
                            className="cp-btn mint grow"
                            onClick={() => mp.inquisitorDecide(false)}
                        >
                            Let them keep it
                        </button>
                        <button
                            type="button"
                            className="cp-btn danger grow"
                            onClick={() => mp.inquisitorDecide(true)}
                        >
                            Force swap with deck
                        </button>
                    </div>
                </div>
            );
        }

        return null;
    }

    public render() {
        const { game, people, myId } = this.props;
        const { cardsHidden, selectedCardIdx } = this.state;
        const me = this.myPlayer();
        const myIdx = game.players.findIndex(p => p.id === myId);
        const opponents = myIdx === -1
            ? game.players
            : [...game.players.slice(myIdx + 1), ...game.players.slice(0, myIdx)];

        const myAttention = doesViewerNeedAttention(game, myId);
        const pending = game.pending;
        const isChallengeDefense = game.phase === CoupGameState.ChallengeReaction &&
            !!pending &&
            (pending.blockerId || pending.actorId) === myId &&
            !pending.canProveNoDuke;
        const isLoseChoice = game.phase === CoupGameState.ChallengeResult && !!pending && pending.loserId === myId;
        const isInquisitorShow = game.phase === CoupGameState.InquisitorChooseCard && !!pending && pending.targetId === myId;
        const cardsSelectable = !cardsHidden && (isChallengeDefense || isLoseChoice || isInquisitorShow);
        const isExchanging = game.phase === CoupGameState.AmbassadorCardChange && !!pending && pending.actorId === myId && !cardsHidden;

        return (
            <div className="cp-page cp-table">
                <div className="cp-table-grid">
                    <div className="cp-court-col">
                        <div className="cp-court-meta">
                            <span className="cp-meta-chip">Turn {game.turnNumber}</span>
                            {game.config.reformation && (
                                <span
                                    className={cx('cp-meta-chip treasury', game.treasury > 0 && 'has-pot')}
                                    title="Reformation Treasury Reserve (from Convert actions — claimable via Embezzle)"
                                >
                                    <Icon id="treasury" size={14} color={game.treasury > 0 ? CP_PALETTE.goldInk : CP_PALETTE.muted} bg={game.treasury > 0 ? CP_PALETTE.goldFill : CP_PALETTE.panel} />
                                    Treasury: <b>{game.treasury}</b>
                                </span>
                            )}
                            {game.config.reformation && game.allSameTeam && game.phase !== CoupGameState.ChooseAllegiance && (
                                <span className="cp-meta-chip unlocked" title="All living players share one allegiance — everyone can target anyone">
                                    Free-for-all
                                </span>
                            )}
                            <span className="cp-meta-chip">
                                <Icon id="deck" size={14} color={CP_PALETTE.muted} bg={CP_PALETTE.panel} />
                                {game.deckCount} in deck
                            </span>
                        </div>

                        <div className="cp-seats">
                            {opponents.map(opp => this.renderOpponent(opp))}
                        </div>

                        <PendingStage game={game} people={people} myId={myId} />
                        <MoveTicker game={game} people={people} myId={myId} />
                    </div>

                    {me && (
                        <div className="cp-my-col">
                            <div
                                className={cx('cp-panel cp-mine', myAttention && 'is-acting', me.isDead && 'is-dead')}
                                style={{ '--acc': people[myId] ? people[myId].accent : CP_PALETTE.house } as React.CSSProperties}
                            >
                                <div className="cp-mine-head">
                                    <div className="cp-mine-id">
                                        <PlayerInline p={people[myId]} me={true} size={28}>Your influence</PlayerInline>
                                        {me.allegiance && <AllegianceBadge allegiance={me.allegiance} compact={true} />}
                                    </div>
                                    <div className="cp-mine-tools">
                                        {!me.isDead && (
                                            <button
                                                type="button"
                                                className={cx('cp-hide-btn', cardsHidden && 'is-hidden')}
                                                aria-pressed={cardsHidden}
                                                onClick={this.toggleHidden}
                                                title={cardsHidden ? 'Show your hidden influence cards' : 'Hide your influence cards from nearby players'}
                                            >
                                                <Icon
                                                    id={cardsHidden ? 'eye' : 'eye_off'}
                                                    size={15}
                                                    color={cardsHidden ? '#ffffff' : CP_PALETTE.ink}
                                                    bg={cardsHidden ? CP_PALETTE.house : CP_PALETTE.soft}
                                                />
                                                <span>{cardsHidden ? 'Show' : 'Hide'}</span>
                                            </button>
                                        )}
                                        <CoinBadge coins={me.coins} warning={!me.isDead && me.coins >= 10} />
                                    </div>
                                </div>

                                {!isExchanging && (
                                    <div className="cp-my-cards">
                                        {me.cards.map((slot: CoupCardSlot, idx: number) => {
                                            const active = slot.state === CoupCardState.Active;
                                            let badge: { text: string; tone: 'good' | 'danger' | 'neutral' } | null = null;
                                            if (active && !cardsHidden) {
                                                if (isChallengeDefense && pending) {
                                                    const proves = pending.requiredCards.indexOf(slot.card) !== -1;
                                                    badge = proves
                                                        ? { text: 'Proves claim', tone: 'good' }
                                                        : { text: 'Lose card', tone: 'danger' };
                                                } else if (isLoseChoice) {
                                                    badge = { text: 'Tap to lose', tone: 'danger' };
                                                } else if (isInquisitorShow) {
                                                    badge = { text: 'Tap to show', tone: 'neutral' };
                                                }
                                            }
                                            return (
                                                <CharacterCard
                                                    key={idx}
                                                    slot={slot}
                                                    size="large"
                                                    hidden={cardsHidden}
                                                    selectable={cardsSelectable && active}
                                                    selected={cardsSelectable && selectedCardIdx === idx}
                                                    badge={badge}
                                                    freshKey={fresh(myId, `${game.gameId}-c${idx}-${slot.card}-${slot.state}`, 900)}
                                                    onClick={cardsHidden && active
                                                        ? this.toggleHidden
                                                        : (cardsSelectable && active
                                                            ? () => { sfx.tap(); this.setState({ selectedCardIdx: selectedCardIdx === idx ? null : idx }); }
                                                            : undefined)}
                                                />
                                            );
                                        })}
                                    </div>
                                )}

                                <div className="cp-action-area">
                                    {this.renderActionControls(me)}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }
}

// ===========================================================================
// Game Over
// ===========================================================================

export const CoupGameOverView: React.FC<CoupMainProps> = ({ game, people, myId, isHost, MP: mp }) => {
    const winner = game.winnerId ? people[game.winnerId] : undefined;
    const iWon = game.winnerId === myId;
    return (
        <div className="cp-page cp-over">
            <div
                className="cp-panel cp-victory"
                style={{ '--acc': winner ? winner.accent : CP_PALETTE.house } as React.CSSProperties}
            >
                <span className="cp-victory-cup">
                    <Icon id="trophy" size={30} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} />
                </span>
                <h2>{iWon ? 'You rule the court!' : `${winner ? winner.name : 'Winner'} rules the court`}</h2>
                <div className="cp-victory-who">
                    <PlayerAvatar p={winner} size={26} />
                    <span>Last influence standing after {game.turnNumber} turns</span>
                </div>
                {isHost ? (
                    <div className="cp-btns">
                        <button type="button" className="cp-btn primary" onClick={() => mp.restartGame()}>Play again</button>
                        <button type="button" className="cp-btn ghost" onClick={() => mp.backToLobby()}>Back to lobby</button>
                    </div>
                ) : (
                    <p className="cp-muted">Waiting for the host to start another match.</p>
                )}
            </div>

            <PostGameStatsPanel game={game} people={people} myId={myId} />
        </div>
    );
};

// ===========================================================================
// Log & Settings
// ===========================================================================

export const CoupLogView: React.FC<CoupMainProps> = ({ game, people, myId }) => (
    <div className="cp-page">
        <div className="cp-panel">
            <h3>Court log <small>({game.log.length})</small></h3>
            {game.log.length === 0 ? (
                <p className="cp-muted">No moves yet.</p>
            ) : (
                <ol className="cp-log">
                    {[...game.log].reverse().map((ev) => (
                        <li key={ev.id} className={ev.kind}>
                            <span className="cp-log-turn">T{ev.turn}</span>
                            <span className="cp-log-body">
                                <EventLine ev={ev} people={people} myId={myId} />
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    </div>
);

const CoupSettingsView: React.FC<CoupMainProps> = ({ game, isHost, MP: mp }) => {
    const cfg = game.config;
    return (
        <div className="cp-page cp-settings">
            <div className="cp-panel">
                <h3>Sound</h3>
                <MuteToggle synth={synth} className="cp-btn tint" label={true} />
            </div>
            <div className="cp-panel">
                <h3>Active ruleset</h3>
                <p><b>{cfg.reformation ? 'Coup: Reformation' : 'Base Coup'}</b></p>
                <p className="cp-muted">
                    Fifth role: <b>{cfg.useInquisitor ? 'Inquisitor' : 'Ambassador'}</b>
                    {cfg.useInquisitor && ` · Contessa blocks Inquisitor: ${cfg.contessaBlocksInquisitor ? 'On' : 'Off'}`}
                    {cfg.fairTwoPlayer && ' · 2-Player Balance active'}
                </p>
            </div>
            {isHost && (
                <div className="cp-panel">
                    <h3>Host controls</h3>
                    <div className="cp-btns">
                        <button
                            type="button"
                            className="cp-btn"
                            onClick={() => { if (window.confirm('Deal a fresh game of Coup with the same players?')) mp.restartGame(); }}
                        >
                            Restart game
                        </button>
                        <button
                            type="button"
                            className="cp-btn ghost"
                            onClick={() => { if (window.confirm('End this match and return to the lobby?')) mp.backToLobby(); }}
                        >
                            Back to lobby
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

// ===========================================================================
// Main Page (gameshell wrapper + prop-diff sound cues)
// ===========================================================================

export class CoupMainPage extends React.Component<CoupMainProps, {}> {
    private timers: any[] = [];

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentDidUpdate(prev: CoupMainProps) {
        const a = prev.game;
        const b = this.props.game;
        if (!a || !b) return;
        const me = this.props.myId;

        if (a.gameId !== b.gameId) {
            if (doesViewerNeedAttention(b, me)) {
                this.later(() => sfx.turn(), 500);
            }
            return;
        }

        const ev = b.lastEvent;
        if (ev && (!a.lastEvent || a.lastEvent.id !== ev.id)) {
            switch (ev.kind) {
                case 'allegiance_chosen': case 'convert': sfx.claim(); break;
                case 'income': sfx.coins(1); break;
                case 'foreign_aid': sfx.coins(ev.coins ? 2 : 1); break;
                case 'tax': sfx.coins(ev.coins ? 3 : 1); break;
                case 'embezzle': sfx.coins(ev.coins ? Math.min(3, ev.coins) : 1); break;
                case 'steal': sfx.coins(ev.coins || 1); break;
                case 'assassinate': case 'examine': sfx.claim(); break;
                case 'coup': sfx.coup(); break;
                case 'block': case 'block_succeeded': sfx.block(); break;
                case 'challenge': sfx.challenge(); break;
                case 'challenge_fail': sfx.proven(); break;
                case 'challenge_win': case 'lose_influence': case 'eliminated': sfx.loseCard(); break;
                case 'exchange': case 'exchange_done': case 'examine_done': sfx.exchange(); break;
                case 'gameover':
                    this.later(() => (b.winnerId === me ? sfx.win() : sfx.lose()), 350);
                    return;
            }
        }

        if (!doesViewerNeedAttention(a, me) && doesViewerNeedAttention(b, me)) {
            this.later(() => sfx.turn(), 420);
        }
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    public render() {
        const { MP: mp, game, people, myId } = this.props;
        if (!game || !people) return null;

        const isOver = game.phase === CoupGameState.GameOver;
        const myAttention = doesViewerNeedAttention(game, myId);
        const me = game.players.find(p => p.id === myId);
        const myCoins = me ? me.coins : 0;
        const myCardsLeft = me ? me.activeCount : 0;

        const links: any = {
            'home': {
                'icon': isOver ? 'trophy' : 'crown',
                'label': isOver ? 'Result' : 'Court',
                'view': isOver ? <CoupGameOverView {...this.props} /> : <CoupTable {...this.props} />
            },
            'log': { 'icon': 'scroll', 'label': 'Log', 'view': <CoupLogView {...this.props} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <CoupRulesView /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <CoupSettingsView {...this.props} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': game.config.reformation ? 'Coup: Reformation' : GAME_NAME,
            'topBarContent': (
                <span className="cp-topbar">
                    {!isOver && (
                        <>
                            {game.config.reformation && (
                                <span title={`Treasury Reserve: ${game.treasury} coins`}>
                                    <Icon id="treasury" size={15} color="#ffffff" bg="#353535" />
                                    {game.treasury}
                                </span>
                            )}
                            <span title={`${myCoins} coins`}>
                                <Icon id="coin" size={15} color="#ffffff" bg="#353535" />
                                {myCoins}
                            </span>
                            <span title={`${myCardsLeft} active influence`}>
                                <Icon id="card_back" size={15} color="#ffffff" bg="#353535" />
                                {myCardsLeft}
                            </span>
                        </>
                    )}
                    <MuteToggle synth={synth} />
                </span>
            ),
            'roomClassName': myAttention ? 'attention-bg' : ''
        });
    }
}
