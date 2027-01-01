/**
 * CoupGameState.ts — Pure, decoupled game engine for Coup & Coup: Reformation (2–10 players).
 *
 * Implements full base Coup plus Coup: Reformation:
 * - Scaled court deck (3 copies each up to 6p, 4 copies for 7–8p, 5 copies for 9–10p).
 * - Optional Reformation mode: Reformist / Loyalist allegiances, teammate targeting locks
 *   (lifted when all living players share one team), separate Treasury reserve,
 *   Convert (1 coin self / 2 coins other -> Treasury), and Embezzle (claim NO Duke to
 *   take Treasury, with reverse-challenge proof & swap semantics).
 * - Optional Inquisitor role (replaces Ambassador): Exchange 1 card, Examine an opponent's
 *   card with secret keep/force-swap decision, blocks Steal, plus optional Contessa block.
 */

import { shuffle } from '../../common/utils';
import {
    CoupAction,
    CoupAllegiance,
    CoupCard,
    CoupCardSlot,
    CoupCardState,
    CoupConfig,
    CoupEventKind,
    CoupGameData,
    CoupGameState,
    CoupMoveEvent,
    CoupPendingAction,
    CoupPlayerState,
    CoupPlayerStats,
    CoupReaction,
    CoupVariant,
    CoupViewPending,
    CoupViewPlayer,
    CoupViewState,
    DEFAULT_COUP_CONFIG,
    LoseInfluenceReason
} from './CoupTypes';

export const BASE_CHARACTERS: CoupCard[] = [
    CoupCard.Duke,
    CoupCard.Assassin,
    CoupCard.Contessa,
    CoupCard.Captain,
    CoupCard.Ambassador
];

export const ALL_CHARACTERS: CoupCard[] = [
    CoupCard.Duke,
    CoupCard.Assassin,
    CoupCard.Contessa,
    CoupCard.Captain,
    CoupCard.Ambassador,
    CoupCard.Inquisitor
];

export function activeCharactersFor(config?: Partial<CoupConfig>): CoupCard[] {
    return [
        CoupCard.Duke,
        CoupCard.Assassin,
        CoupCard.Contessa,
        CoupCard.Captain,
        config && config.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador
    ];
}

export function copiesPerCharacter(playerCount: number): number {
    if (playerCount <= 6) return 3;
    if (playerCount <= 8) return 4;
    return 5;
}

export const VARIANT_INFO: Record<CoupVariant, { name: string; blurb: string }> = {
    [CoupVariant.Classic]: {
        name: 'Classic',
        blurb: 'Every player starts with 2 coins and 2 hidden influence cards.'
    },
    [CoupVariant.FairTwoPlayer]: {
        name: '2-Player Balance',
        blurb: 'In a 2-player duel, the first player starts with 1 coin to offset first-turn advantage.'
    }
};

function makeGameId(): string {
    return `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptyStats(): CoupPlayerStats {
    return {
        actionsTaken: 0,
        coinsEarned: 0,
        bluffsPulled: 0,
        bluffsCaught: 0,
        challengesWon: 0,
        challengesLost: 0,
        blocksSucceeded: 0,
        coupsLaunched: 0,
        assassinationsLanded: 0,
        conversionsMade: 0,
        embezzlesTaken: 0,
        examinationsMade: 0
    };
}

function cloneStats(s?: Partial<CoupPlayerStats>): CoupPlayerStats {
    return s ? { ...emptyStats(), ...s } : emptyStats();
}

function cloneCard(c: CoupCardSlot): CoupCardSlot {
    return { card: c.card, state: c.state };
}

function clonePlayer(p: CoupPlayerState): CoupPlayerState {
    return {
        id: p.id,
        coins: p.coins,
        cards: (p.cards || []).map(cloneCard),
        isDead: !!p.isDead,
        eliminatedAtTurn: typeof p.eliminatedAtTurn === 'number' ? p.eliminatedAtTurn : null,
        allegiance: p.allegiance || null
    };
}

function clonePending(p: CoupPendingAction | null): CoupPendingAction | null {
    if (!p) return null;
    return {
        ...p,
        passedIds: [...(p.passedIds || [])],
        drawnCards: p.drawnCards ? [...p.drawnCards] : null,
        examinedSlotIndex: typeof p.examinedSlotIndex === 'number' ? p.examinedSlotIndex : null
    };
}

function cloneEvent(e: CoupMoveEvent): CoupMoveEvent {
    return { ...e };
}

export function normalizeConfig(input?: Partial<CoupConfig> | CoupVariant): CoupConfig {
    if (typeof input === 'string') {
        return {
            ...DEFAULT_COUP_CONFIG,
            fairTwoPlayer: input === CoupVariant.FairTwoPlayer
        };
    }
    const base = { ...DEFAULT_COUP_CONFIG, ...(input || {}) };
    return {
        reformation: !!base.reformation,
        useInquisitor: !!base.useInquisitor,
        contessaBlocksInquisitor: !!base.useInquisitor && !!base.contessaBlocksInquisitor,
        fairTwoPlayer: !!base.fairTwoPlayer
    };
}

export function buildFreshDeck(playerCount = 4, useInquisitor = false): CoupCard[] {
    const copies = copiesPerCharacter(playerCount);
    const roles = activeCharactersFor({ useInquisitor });
    const deck: CoupCard[] = [];
    for (let i = 0; i < copies; i += 1) {
        roles.forEach((role) => deck.push(role));
    }
    shuffle(deck);
    return deck;
}

/** Which card(s) legally prove a claim (either an action or a block). */
export function requiredCardsForClaim(
    action: CoupAction,
    isBlock: boolean,
    blockCard?: CoupCard | null,
    useInquisitor = false
): CoupCard[] {
    if (isBlock) {
        if (action === CoupAction.ForeignAid) return [CoupCard.Duke];
        if (action === CoupAction.Assassin) return [CoupCard.Contessa];
        if (action === CoupAction.InquisitorExamine) return [CoupCard.Contessa];
        if (action === CoupAction.Captain) {
            const alt = useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador;
            if (blockCard === CoupCard.Captain) return [CoupCard.Captain];
            if (blockCard === alt) return [alt];
            return [CoupCard.Captain, alt];
        }
        return [];
    }
    if (action === CoupAction.Duke) return [CoupCard.Duke];
    if (action === CoupAction.Assassin) return [CoupCard.Assassin];
    if (action === CoupAction.Captain) return [CoupCard.Captain];
    if (action === CoupAction.Ambassador) return [useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador];
    if (action === CoupAction.InquisitorExamine) return [CoupCard.Inquisitor];
    // Embezzle is a reverse claim (NO Duke) handled specially
    return [];
}

export function actionNeedsTarget(action: CoupAction): boolean {
    return action === CoupAction.Coup ||
        action === CoupAction.Assassin ||
        action === CoupAction.Captain ||
        action === CoupAction.Convert ||
        action === CoupAction.InquisitorExamine;
}

export function actionIsOffensive(action: CoupAction): boolean {
    return action === CoupAction.Coup ||
        action === CoupAction.Assassin ||
        action === CoupAction.Captain ||
        action === CoupAction.InquisitorExamine;
}

export function actionCanBeChallenged(action: CoupAction): boolean {
    return action === CoupAction.Duke ||
        action === CoupAction.Assassin ||
        action === CoupAction.Captain ||
        action === CoupAction.Ambassador ||
        action === CoupAction.Embezzle ||
        action === CoupAction.InquisitorExamine;
}

export function oppositeAllegiance(a: CoupAllegiance): CoupAllegiance {
    return a === CoupAllegiance.Reformist ? CoupAllegiance.Loyalist : CoupAllegiance.Reformist;
}

export function actionCanBeBlockedBy(
    action: CoupAction,
    actorId: string,
    targetId: string | null,
    candidateId: string,
    options?: {
        contessaBlocksInquisitor?: boolean;
        actorAllegiance?: CoupAllegiance | null;
        candidateAllegiance?: CoupAllegiance | null;
        allSameTeam?: boolean;
    }
): boolean {
    if (candidateId === actorId) return false;
    if (action === CoupAction.ForeignAid) {
        // In Reformation, teammates cannot block each other's Foreign Aid unless all alive players share one team
        if (options && !options.allSameTeam && options.actorAllegiance && options.candidateAllegiance &&
            options.actorAllegiance === options.candidateAllegiance) {
            return false;
        }
        return true;
    }
    if (action === CoupAction.Assassin || action === CoupAction.Captain) {
        return targetId === candidateId;
    }
    if (action === CoupAction.InquisitorExamine) {
        return !!(options && options.contessaBlocksInquisitor) && targetId === candidateId;
    }
    return false;
}

export function activeCardCount(cards: CoupCardSlot[]): number {
    return cards.filter(c => c.state === CoupCardState.Active).length;
}

export function playerHoldsAny(cards: CoupCardSlot[], required: CoupCard[]): boolean {
    return cards.some(c => c.state === CoupCardState.Active && required.indexOf(c.card) !== -1);
}

export class CoupEngine {
    private data: CoupGameData;
    private readonly playerIds: string[];

    constructor(playerIds: string[], configOrVariant?: Partial<CoupConfig> | CoupVariant) {
        if (!Array.isArray(playerIds) || playerIds.length < 2 || playerIds.length > 10) {
            throw new Error('Coup requires 2 to 10 players.');
        }
        this.playerIds = [...playerIds];
        const cfg = normalizeConfig(configOrVariant);
        this.data = this.createInitialData(cfg);
    }

    private createInitialData(config: CoupConfig): CoupGameData {
        const players: { [id: string]: CoupPlayerState } = {};
        const stats: { [id: string]: CoupPlayerStats } = {};
        this.playerIds.forEach((id) => {
            players[id] = { id, coins: 2, cards: [], isDead: false, eliminatedAtTurn: null, allegiance: null };
            stats[id] = emptyStats();
        });
        return {
            gameId: makeGameId(),
            variant: config.fairTwoPlayer ? CoupVariant.FairTwoPlayer : CoupVariant.Classic,
            config: { ...config },
            seq: 0,
            turnNumber: 1,
            phase: config.reformation ? CoupGameState.ChooseAllegiance : CoupGameState.PlayAction,
            playerIds: [...this.playerIds],
            turnIndex: 0,
            deck: [],
            treasury: 0,
            players,
            pending: null,
            lastEvent: null,
            log: [],
            stats,
            eliminationOrder: [],
            winnerId: null,
            startedAt: Date.now(),
            endedAt: null
        };
    }

    public static from_data(raw: Partial<CoupGameData>, playerIds?: string[]): CoupEngine {
        const ids = Array.isArray(raw.playerIds) && raw.playerIds.length >= 2
            ? [...raw.playerIds]
            : (playerIds && playerIds.length >= 2 ? [...playerIds] : ['p0', 'p1']);
        const cfg = raw.config
            ? normalizeConfig(raw.config)
            : normalizeConfig(raw.variant || CoupVariant.Classic);
        const engine = new CoupEngine(ids, cfg);
        const players: { [id: string]: CoupPlayerState } = {};
        const stats: { [id: string]: CoupPlayerStats } = {};
        ids.forEach((id) => {
            players[id] = raw.players && raw.players[id]
                ? clonePlayer(raw.players[id])
                : { id, coins: 2, cards: [], isDead: false, eliminatedAtTurn: null, allegiance: null };
            stats[id] = cloneStats(raw.stats && raw.stats[id]);
        });
        engine.data = {
            gameId: raw.gameId || makeGameId(),
            variant: cfg.fairTwoPlayer ? CoupVariant.FairTwoPlayer : CoupVariant.Classic,
            config: cfg,
            seq: typeof raw.seq === 'number' ? raw.seq : 0,
            turnNumber: typeof raw.turnNumber === 'number' ? raw.turnNumber : 1,
            phase: typeof raw.phase === 'number' ? raw.phase : CoupGameState.PlayAction,
            playerIds: [...ids],
            turnIndex: typeof raw.turnIndex === 'number' ? raw.turnIndex : 0,
            deck: Array.isArray(raw.deck) ? [...raw.deck] : [],
            treasury: typeof raw.treasury === 'number' ? raw.treasury : 0,
            players,
            pending: clonePending(raw.pending || null),
            lastEvent: raw.lastEvent ? cloneEvent(raw.lastEvent) : null,
            log: Array.isArray(raw.log) ? raw.log.map(cloneEvent) : [],
            stats,
            eliminationOrder: Array.isArray(raw.eliminationOrder) ? [...raw.eliminationOrder] : [],
            winnerId: raw.winnerId || null,
            startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : Date.now(),
            endedAt: typeof raw.endedAt === 'number' ? raw.endedAt : null
        };
        return engine;
    }

    public get_data(): CoupGameData {
        const players: { [id: string]: CoupPlayerState } = {};
        const stats: { [id: string]: CoupPlayerStats } = {};
        this.data.playerIds.forEach((id) => {
            players[id] = clonePlayer(this.data.players[id]);
            stats[id] = cloneStats(this.data.stats[id]);
        });
        return {
            ...this.data,
            config: { ...this.data.config },
            playerIds: [...this.data.playerIds],
            deck: [...this.data.deck],
            players,
            pending: clonePending(this.data.pending),
            lastEvent: this.data.lastEvent ? cloneEvent(this.data.lastEvent) : null,
            log: this.data.log.map(cloneEvent),
            stats,
            eliminationOrder: [...this.data.eliminationOrder]
        };
    }

    public start_game(startingTurnIndex?: number) {
        const cfg = this.data.config;
        const deck = buildFreshDeck(this.playerIds.length, cfg.useInquisitor);
        const startIdx = typeof startingTurnIndex === 'number'
            ? ((startingTurnIndex % this.playerIds.length) + this.playerIds.length) % this.playerIds.length
            : Math.floor(Math.random() * this.playerIds.length);

        const players: { [id: string]: CoupPlayerState } = {};
        const stats: { [id: string]: CoupPlayerStats } = {};

        this.playerIds.forEach((id, idx) => {
            const c0 = deck.splice(0, 1)[0];
            const c1 = deck.splice(0, 1)[0];
            const startingCoins = (cfg.fairTwoPlayer && this.playerIds.length === 2 && idx === startIdx)
                ? 1
                : 2;
            players[id] = {
                id,
                coins: startingCoins,
                cards: [
                    { card: c0, state: CoupCardState.Active },
                    { card: c1, state: CoupCardState.Active }
                ],
                isDead: false,
                eliminatedAtTurn: null,
                allegiance: null
            };
            stats[id] = emptyStats();
        });

        this.data = {
            gameId: makeGameId(),
            variant: cfg.fairTwoPlayer ? CoupVariant.FairTwoPlayer : CoupVariant.Classic,
            config: { ...cfg },
            seq: 0,
            turnNumber: 1,
            phase: cfg.reformation ? CoupGameState.ChooseAllegiance : CoupGameState.PlayAction,
            playerIds: [...this.playerIds],
            turnIndex: startIdx,
            deck,
            treasury: 0,
            players,
            pending: null,
            lastEvent: null,
            log: [],
            stats,
            eliminationOrder: [],
            winnerId: null,
            startedAt: Date.now(),
            endedAt: null
        };
    }

    public get_current_player_id(): string {
        return this.data.playerIds[this.data.turnIndex];
    }

    public get_alive_player_ids(): string[] {
        return this.data.playerIds.filter(id => !this.data.players[id].isDead);
    }

    public is_all_same_team(): boolean {
        if (!this.data.config.reformation) return true;
        const alive = this.get_alive_player_ids();
        if (alive.length <= 1) return true;
        const first = this.data.players[alive[0]].allegiance;
        if (!first) return true;
        return alive.every(id => this.data.players[id].allegiance === first);
    }

    public get_eligible_reactors(): string[] {
        const pending = this.data.pending;
        if (this.data.phase !== CoupGameState.PlayReaction || !pending) {
            return [];
        }
        const alive = this.get_alive_player_ids();
        const cfg = this.data.config;
        const sameTeam = this.is_all_same_team();

        if (pending.blockerId) {
            // Anyone alive except the blocker may challenge or allow the block (teammates may still challenge)
            return alive.filter(id => id !== pending.blockerId);
        }
        if (pending.actionProven) {
            // Action survived a challenge; only target can still block if action is blockable
            const blockable = pending.action === CoupAction.Assassin ||
                pending.action === CoupAction.Captain ||
                (pending.action === CoupAction.InquisitorExamine && cfg.contessaBlocksInquisitor);
            if (blockable && pending.targetId && !this.data.players[pending.targetId].isDead) {
                return [pending.targetId];
            }
            return [];
        }
        if (pending.action === CoupAction.ForeignAid) {
            // Foreign Aid cannot be challenged; only players who can legally Block need to react
            const actorAlg = this.data.players[pending.actorId].allegiance;
            return alive.filter(id => actionCanBeBlockedBy(
                CoupAction.ForeignAid,
                pending.actorId,
                null,
                id,
                {
                    actorAllegiance: actorAlg,
                    candidateAllegiance: this.data.players[id].allegiance,
                    allSameTeam: sameTeam
                }
            ));
        }
        // Any alive player except the actor may challenge (even teammates!) or allow
        return alive.filter(id => id !== pending.actorId);
    }

    private emit(kind: CoupEventKind, playerId: string, extra?: Partial<CoupMoveEvent>): CoupMoveEvent {
        this.data.seq += 1;
        const ev: CoupMoveEvent = {
            id: this.data.seq,
            turn: this.data.turnNumber,
            kind,
            playerId,
            ...(extra || {})
        };
        this.data.lastEvent = ev;
        this.data.log.push(ev);
        if (this.data.log.length > 160) {
            this.data.log = this.data.log.slice(-160);
        }
        return ev;
    }

    private cardStateForReason(reason: LoseInfluenceReason | null): CoupCardState {
        if (reason === 'coup') return CoupCardState.Couped;
        if (reason === 'assassin') return CoupCardState.Assassinated;
        return CoupCardState.Challenged;
    }

    private markEliminatedIfDead(playerId: string): boolean {
        const p = this.data.players[playerId];
        if (!p.isDead && activeCardCount(p.cards) === 0) {
            p.isDead = true;
            p.eliminatedAtTurn = this.data.turnNumber;
            if (this.data.eliminationOrder.indexOf(playerId) === -1) {
                this.data.eliminationOrder.push(playerId);
            }
            this.emit('eliminated', playerId);
            return true;
        }
        return false;
    }

    private checkGameOver(): boolean {
        const alive = this.get_alive_player_ids();
        if (alive.length <= 1) {
            this.data.phase = CoupGameState.GameOver;
            this.data.winnerId = alive.length === 1 ? alive[0] : null;
            this.data.pending = null;
            this.data.endedAt = Date.now();
            if (this.data.winnerId) {
                this.emit('gameover', this.data.winnerId);
            }
            return true;
        }
        return false;
    }

    private advanceTurn() {
        this.data.pending = null;
        if (this.checkGameOver()) return;

        const n = this.data.playerIds.length;
        for (let step = 1; step <= n; step += 1) {
            const idx = (this.data.turnIndex + step) % n;
            const pid = this.data.playerIds[idx];
            if (!this.data.players[pid].isDead) {
                this.data.turnIndex = idx;
                this.data.turnNumber += 1;
                this.data.phase = CoupGameState.PlayAction;
                return;
            }
        }
        this.checkGameOver();
    }

    private triggerInfluenceLoss(playerId: string, reason: LoseInfluenceReason, executeAfterLoss: boolean): boolean {
        const p = this.data.players[playerId];
        const activeIndices = p.cards
            .map((c, idx) => (c.state === CoupCardState.Active ? idx : -1))
            .filter(idx => idx !== -1);

        if (activeIndices.length === 0) {
            this.markEliminatedIfDead(playerId);
            return true;
        }

        if (activeIndices.length === 1) {
            const slot = p.cards[activeIndices[0]];
            slot.state = this.cardStateForReason(reason);
            this.emit('lose_influence', playerId, { card: slot.card, reason });
            this.markEliminatedIfDead(playerId);
            return true;
        }

        if (this.data.pending) {
            this.data.pending.loserId = playerId;
            this.data.pending.loseReason = reason;
            this.data.pending.executeAfterLoss = executeAfterLoss;
        }
        this.data.phase = CoupGameState.ChallengeResult;
        return false;
    }

    private replaceProvenCard(playerId: string, cardIndex: number) {
        const p = this.data.players[playerId];
        const oldCard = p.cards[cardIndex].card;
        this.data.deck.push(oldCard);
        shuffle(this.data.deck);
        p.cards[cardIndex].card = this.data.deck.splice(0, 1)[0];
    }

    private replaceAllActiveCards(playerId: string) {
        const p = this.data.players[playerId];
        const activeIndices: number[] = [];
        p.cards.forEach((slot, idx) => {
            if (slot.state === CoupCardState.Active) {
                activeIndices.push(idx);
                this.data.deck.push(slot.card);
            }
        });
        shuffle(this.data.deck);
        activeIndices.forEach((idx) => {
            p.cards[idx].card = this.data.deck.splice(0, 1)[0];
        });
    }

    private executePendingAction() {
        const pending = this.data.pending;
        if (!pending) {
            this.advanceTurn();
            return;
        }
        if (this.checkGameOver()) return;

        const actor = this.data.players[pending.actorId];
        const actorStats = this.data.stats[pending.actorId];
        const cfg = this.data.config;

        switch (pending.action) {
            case CoupAction.ForeignAid:
                actor.coins += 2;
                actorStats.coinsEarned += 2;
                this.emit('foreign_aid', pending.actorId, { action: CoupAction.ForeignAid, coins: 2 });
                this.advanceTurn();
                break;

            case CoupAction.Duke:
                actor.coins += 3;
                actorStats.coinsEarned += 3;
                this.emit('tax', pending.actorId, { action: CoupAction.Duke, card: CoupCard.Duke, coins: 3 });
                this.advanceTurn();
                break;

            case CoupAction.Captain: {
                const target = pending.targetId ? this.data.players[pending.targetId] : null;
                if (target && !target.isDead) {
                    const stolen = Math.min(2, target.coins);
                    target.coins -= stolen;
                    actor.coins += stolen;
                    actorStats.coinsEarned += stolen;
                    this.emit('steal', pending.actorId, {
                        action: CoupAction.Captain,
                        card: CoupCard.Captain,
                        targetId: target.id,
                        coins: stolen
                    });
                }
                this.advanceTurn();
                break;
            }

            case CoupAction.Assassin: {
                const target = pending.targetId ? this.data.players[pending.targetId] : null;
                if (!target || target.isDead) {
                    this.advanceTurn();
                    break;
                }
                actorStats.assassinationsLanded += 1;
                this.emit('assassinate', pending.actorId, {
                    action: CoupAction.Assassin,
                    card: CoupCard.Assassin,
                    targetId: target.id
                });
                const resolvedImmediately = this.triggerInfluenceLoss(target.id, 'assassin', false);
                if (resolvedImmediately) {
                    this.advanceTurn();
                }
                break;
            }

            case CoupAction.Ambassador: {
                if (actor.isDead) {
                    this.advanceTurn();
                    break;
                }
                const want = cfg.useInquisitor ? 1 : 2;
                const drawCount = Math.min(want, this.data.deck.length);
                const drawn = this.data.deck.splice(0, drawCount);
                pending.drawnCards = drawn;
                pending.loserId = null;
                pending.loseReason = null;
                pending.executeAfterLoss = false;
                this.data.phase = CoupGameState.AmbassadorCardChange;
                this.emit('exchange', pending.actorId, {
                    action: CoupAction.Ambassador,
                    card: cfg.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador
                });
                break;
            }

            case CoupAction.Embezzle: {
                const pot = this.data.treasury;
                this.data.treasury = 0;
                actor.coins += pot;
                actorStats.coinsEarned += pot;
                actorStats.embezzlesTaken += 1;
                this.emit('embezzle', pending.actorId, {
                    action: CoupAction.Embezzle,
                    coins: pot
                });
                this.advanceTurn();
                break;
            }

            case CoupAction.InquisitorExamine: {
                const target = pending.targetId ? this.data.players[pending.targetId] : null;
                if (!target || target.isDead || actor.isDead) {
                    this.advanceTurn();
                    break;
                }
                actorStats.examinationsMade += 1;
                const activeIndices = target.cards
                    .map((c, idx) => (c.state === CoupCardState.Active ? idx : -1))
                    .filter(idx => idx !== -1);

                pending.loserId = null;
                pending.loseReason = null;
                pending.executeAfterLoss = false;

                if (activeIndices.length === 1) {
                    pending.examinedSlotIndex = activeIndices[0];
                    this.data.phase = CoupGameState.InquisitorDecide;
                } else {
                    pending.examinedSlotIndex = null;
                    this.data.phase = CoupGameState.InquisitorChooseCard;
                }
                break;
            }

            default:
                this.advanceTurn();
                break;
        }
    }

    // -----------------------------------------------------------------------
    // Public Actions (RPC targets)
    // -----------------------------------------------------------------------

    /** Reformation setup: first player selects Reformist or Loyalist; seats alternate clockwise. */
    public choose_allegiance(clientId: string, allegiance: CoupAllegiance) {
        if (this.data.phase !== CoupGameState.ChooseAllegiance) {
            throw new Error('Allegiance can only be chosen during Reformation setup.');
        }
        if (clientId !== this.get_current_player_id()) {
            throw new Error('Only the starting player chooses the initial allegiance.');
        }
        if (allegiance !== CoupAllegiance.Reformist && allegiance !== CoupAllegiance.Loyalist) {
            throw new Error('Invalid allegiance.');
        }

        const n = this.data.playerIds.length;
        for (let step = 0; step < n; step += 1) {
            const pid = this.data.playerIds[(this.data.turnIndex + step) % n];
            this.data.players[pid].allegiance = step % 2 === 0
                ? allegiance
                : oppositeAllegiance(allegiance);
        }

        this.data.phase = CoupGameState.PlayAction;
        this.emit('allegiance_chosen', clientId, { allegiance });
    }

    public take_action(clientId: string, action: CoupAction, targetId?: string | null) {
        if (this.data.phase !== CoupGameState.PlayAction) {
            throw new Error('Actions can only be taken during the action phase.');
        }
        if (clientId !== this.get_current_player_id()) {
            throw new Error('It is not your turn.');
        }
        const actor = this.data.players[clientId];
        if (!actor || actor.isDead) {
            throw new Error('Eliminated players cannot act.');
        }
        const cfg = this.data.config;
        if (actor.coins >= 10 && action !== CoupAction.Coup) {
            throw new Error('With 10 or more coins, you must launch a Coup.');
        }
        if (action === CoupAction.Convert && !cfg.reformation) {
            throw new Error('Convert is only available in Coup: Reformation.');
        }
        if (action === CoupAction.Embezzle && !cfg.reformation) {
            throw new Error('Embezzle is only available in Coup: Reformation.');
        }
        if (action === CoupAction.Embezzle && this.data.treasury <= 0) {
            throw new Error('There are no coins in the Treasury to embezzle.');
        }
        if (action === CoupAction.InquisitorExamine && !cfg.useInquisitor) {
            throw new Error('Examine requires the Inquisitor role.');
        }
        if (action === CoupAction.Coup && actor.coins < 7) {
            throw new Error('You need 7 coins to launch a Coup.');
        }
        if (action === CoupAction.Assassin && actor.coins < 3) {
            throw new Error('You need 3 coins to Assassinate.');
        }

        let resolvedTarget: string | null = null;
        if (action === CoupAction.Convert) {
            const target = targetId || clientId;
            if (!this.data.players[target] || this.data.players[target].isDead) {
                throw new Error('Please choose a valid player to convert.');
            }
            const cost = target === clientId ? 1 : 2;
            if (actor.coins < cost) {
                throw new Error(`You need ${cost} ${cost === 1 ? 'coin' : 'coins'} to convert ${target === clientId ? 'yourself' : 'another player'}.`);
            }
            resolvedTarget = target;
        } else if (actionNeedsTarget(action)) {
            if (!targetId || !this.data.players[targetId]) {
                throw new Error('Please choose a valid target.');
            }
            if (targetId === clientId) {
                throw new Error('You cannot target yourself.');
            }
            if (this.data.players[targetId].isDead) {
                throw new Error('Cannot target an eliminated player.');
            }
            if (cfg.reformation && actionIsOffensive(action) && !this.is_all_same_team()) {
                if (this.data.players[targetId].allegiance === actor.allegiance) {
                    throw new Error('Cannot target a teammate unless everyone is on the same team.');
                }
            }
            resolvedTarget = targetId;
        }

        this.data.stats[clientId].actionsTaken += 1;

        if (action === CoupAction.Income) {
            actor.coins += 1;
            this.data.stats[clientId].coinsEarned += 1;
            this.emit('income', clientId, { action: CoupAction.Income, coins: 1 });
            this.advanceTurn();
            return;
        }

        if (action === CoupAction.Convert) {
            const tPlayer = this.data.players[resolvedTarget!];
            const cost = resolvedTarget === clientId ? 1 : 2;
            actor.coins -= cost;
            this.data.treasury += cost;
            const nextAlg = oppositeAllegiance(tPlayer.allegiance || CoupAllegiance.Reformist);
            tPlayer.allegiance = nextAlg;
            this.data.stats[clientId].conversionsMade += 1;
            this.emit('convert', clientId, {
                action: CoupAction.Convert,
                targetId: resolvedTarget,
                coins: -cost,
                allegiance: nextAlg
            });
            this.advanceTurn();
            return;
        }

        if (action === CoupAction.Coup) {
            actor.coins -= 7;
            this.data.stats[clientId].coupsLaunched += 1;
            this.data.pending = {
                id: this.data.seq + 1,
                action: CoupAction.Coup,
                actorId: clientId,
                targetId: resolvedTarget,
                blockerId: null,
                blockCard: null,
                challengerId: null,
                actionProven: true,
                passedIds: [],
                loserId: resolvedTarget,
                loseReason: 'coup',
                executeAfterLoss: false,
                challengeSucceeded: null,
                drawnCards: null,
                assassinPaid: false,
                examinedSlotIndex: null
            };
            this.emit('coup', clientId, { action: CoupAction.Coup, targetId: resolvedTarget, coins: -7 });
            const resolvedImmediately = this.triggerInfluenceLoss(resolvedTarget!, 'coup', false);
            if (resolvedImmediately) {
                this.advanceTurn();
            }
            return;
        }

        // Foreign Aid with nobody able to block (e.g. everyone on same team? No, allSameTeam allows blocking;
        // only if 2 players on same team -> allSameTeam is true! So check eligible reactors just in case.)
        let assassinPaid = false;
        if (action === CoupAction.Assassin) {
            actor.coins -= 3;
            assassinPaid = true;
        }

        const pendingId = this.data.seq + 1;
        this.data.pending = {
            id: pendingId,
            action,
            actorId: clientId,
            targetId: resolvedTarget,
            blockerId: null,
            blockCard: null,
            challengerId: null,
            actionProven: false,
            passedIds: [],
            loserId: null,
            loseReason: null,
            executeAfterLoss: false,
            challengeSucceeded: null,
            drawnCards: null,
            assassinPaid,
            examinedSlotIndex: null
        };
        this.data.phase = CoupGameState.PlayReaction;

        const kindMap: Partial<Record<CoupAction, CoupEventKind>> = {
            [CoupAction.ForeignAid]: 'foreign_aid',
            [CoupAction.Duke]: 'tax',
            [CoupAction.Captain]: 'steal',
            [CoupAction.Assassin]: 'assassinate',
            [CoupAction.Ambassador]: 'exchange',
            [CoupAction.Embezzle]: 'embezzle',
            [CoupAction.InquisitorExamine]: 'examine'
        };
        const claimCard = requiredCardsForClaim(action, false, null, cfg.useInquisitor)[0];
        this.emit(kindMap[action] || 'tax', clientId, {
            action,
            targetId: resolvedTarget,
            card: claimCard,
            coins: assassinPaid ? -3 : undefined
        });

        // If nobody is eligible to react (e.g. edge case where no enemy can block Foreign Aid), resolve immediately
        if (this.get_eligible_reactors().length === 0) {
            this.resolveUnchallengedWindow();
        }
    }

    public take_reaction(clientId: string, reaction: CoupReaction, blockCard?: CoupCard | null) {
        if (this.data.phase !== CoupGameState.PlayReaction || !this.data.pending) {
            throw new Error('Reactions can only be taken during the reaction phase.');
        }
        const player = this.data.players[clientId];
        if (!player || player.isDead) {
            throw new Error('Eliminated players cannot react.');
        }
        const pending = this.data.pending;
        const cfg = this.data.config;
        const eligible = this.get_eligible_reactors();
        if (eligible.indexOf(clientId) === -1) {
            throw new Error('You cannot react to this claim.');
        }

        if (reaction === CoupReaction.Allow) {
            if (pending.passedIds.indexOf(clientId) === -1) {
                pending.passedIds.push(clientId);
            }
            if (eligible.every(id => pending.passedIds.indexOf(id) !== -1)) {
                this.resolveUnchallengedWindow();
            }
            return;
        }

        if (reaction === CoupReaction.Block) {
            if (pending.blockerId) {
                throw new Error('This action has already been blocked.');
            }
            const canBlock = actionCanBeBlockedBy(
                pending.action,
                pending.actorId,
                pending.targetId,
                clientId,
                {
                    contessaBlocksInquisitor: cfg.contessaBlocksInquisitor,
                    actorAllegiance: this.data.players[pending.actorId].allegiance,
                    candidateAllegiance: player.allegiance,
                    allSameTeam: this.is_all_same_team()
                }
            );
            if (!canBlock) {
                throw new Error('You cannot block this action.');
            }
            let chosenBlockCard: CoupCard | null = null;
            if (pending.action === CoupAction.ForeignAid) chosenBlockCard = CoupCard.Duke;
            else if (pending.action === CoupAction.Assassin || pending.action === CoupAction.InquisitorExamine) {
                chosenBlockCard = CoupCard.Contessa;
            } else if (pending.action === CoupAction.Captain) {
                const alt = cfg.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador;
                chosenBlockCard = (blockCard === CoupCard.Captain || blockCard === alt) ? blockCard : null;
            }
            pending.blockerId = clientId;
            pending.blockCard = chosenBlockCard;
            pending.passedIds = [];
            this.emit('block', clientId, {
                action: pending.action,
                targetId: pending.actorId,
                card: chosenBlockCard || requiredCardsForClaim(pending.action, true, null, cfg.useInquisitor)[0]
            });
            return;
        }

        if (reaction === CoupReaction.Challenge) {
            if (pending.challengerId) {
                throw new Error('A challenge is already underway.');
            }
            if (!pending.blockerId) {
                if (pending.actionProven || !actionCanBeChallenged(pending.action)) {
                    throw new Error('This action cannot be challenged.');
                }
            }
            const challengeeId = pending.blockerId || pending.actorId;
            pending.challengerId = clientId;
            pending.passedIds = [];
            this.data.phase = CoupGameState.ChallengeReaction;
            this.emit('challenge', clientId, {
                action: pending.action,
                targetId: challengeeId,
                card: requiredCardsForClaim(pending.action, !!pending.blockerId, pending.blockCard, cfg.useInquisitor)[0]
            });
            return;
        }

        throw new Error('Unknown reaction.');
    }

    public end_challenge_phase() {
        if (this.data.phase !== CoupGameState.PlayReaction || !this.data.pending) {
            throw new Error('Reaction phase is not active.');
        }
        this.resolveUnchallengedWindow();
    }

    private resolveUnchallengedWindow() {
        const pending = this.data.pending;
        if (!pending) return;
        const cfg = this.data.config;

        if (pending.blockerId) {
            const blocker = this.data.players[pending.blockerId];
            const req = requiredCardsForClaim(pending.action, true, pending.blockCard, cfg.useInquisitor);
            if (req.length > 0 && !playerHoldsAny(blocker.cards, req)) {
                this.data.stats[pending.blockerId].bluffsPulled += 1;
            }
            this.data.stats[pending.blockerId].blocksSucceeded += 1;
            this.emit('block_succeeded', pending.blockerId, {
                action: pending.action,
                targetId: pending.actorId,
                card: pending.blockCard || req[0]
            });
            this.advanceTurn();
            return;
        }

        if (!pending.actionProven) {
            const actor = this.data.players[pending.actorId];
            if (pending.action === CoupAction.Embezzle) {
                if (playerHoldsAny(actor.cards, [CoupCard.Duke])) {
                    this.data.stats[pending.actorId].bluffsPulled += 1;
                }
            } else {
                const req = requiredCardsForClaim(pending.action, false, null, cfg.useInquisitor);
                if (req.length > 0 && !playerHoldsAny(actor.cards, req)) {
                    this.data.stats[pending.actorId].bluffsPulled += 1;
                }
            }
        }
        this.executePendingAction();
    }

    /**
     * Embezzle reverse-challenge proof: reveal all active cards showing NO Duke,
     * shuffle them into the deck, draw replacements, challenger loses 1 influence,
     * and actor takes the Treasury!
     */
    public prove_no_duke(clientId: string) {
        const pending = this.data.pending;
        if (this.data.phase !== CoupGameState.ChallengeReaction || !pending) {
            throw new Error('No challenge is active.');
        }
        if (pending.action !== CoupAction.Embezzle || pending.blockerId) {
            throw new Error('No-Duke proof only applies to challenged Embezzle.');
        }
        if (clientId !== pending.actorId) {
            throw new Error('Only the challenged embezzler can prove they have no Duke.');
        }
        const actor = this.data.players[clientId];
        if (playerHoldsAny(actor.cards, [CoupCard.Duke])) {
            throw new Error('You hold a Duke and cannot prove No Duke — choose an influence card to lose instead.');
        }

        const challengerId = pending.challengerId!;
        pending.challengeSucceeded = false;
        pending.actionProven = true;
        this.data.stats[challengerId].challengesLost += 1;

        // Shuffle all active non-Duke cards back into deck and draw replacements
        const shownCard = actor.cards.find(c => c.state === CoupCardState.Active)?.card;
        this.replaceAllActiveCards(clientId);

        this.emit('challenge_fail', challengerId, {
            action: CoupAction.Embezzle,
            targetId: clientId,
            card: shownCard
        });

        const resolvedNow = this.triggerInfluenceLoss(challengerId, 'challenge', true);
        if (resolvedNow) {
            this.afterChallengeLossResolved(challengerId, false);
        }
    }

    public reveal_card(clientId: string, cardIndex: number) {
        const pending = this.data.pending;
        if (!pending) {
            throw new Error('No pending reveal.');
        }
        const player = this.data.players[clientId];
        if (!player || player.isDead) {
            throw new Error('Invalid player.');
        }
        if (cardIndex < 0 || cardIndex >= player.cards.length) {
            throw new Error('Invalid card index.');
        }
        if (player.cards[cardIndex].state !== CoupCardState.Active) {
            throw new Error('That influence card is already revealed.');
        }

        if (this.data.phase === CoupGameState.ChallengeReaction) {
            const isBlockChallenge = !!pending.blockerId;
            const challengeeId = isBlockChallenge ? pending.blockerId! : pending.actorId;
            const challengerId = pending.challengerId!;
            if (clientId !== challengeeId) {
                throw new Error('Only the challenged player can reveal a card.');
            }

            // Embezzle challenge: revealing a single card means conceding/losing the challenge
            // (PDF: "you don't have to reveal the Duke and may reveal your other card")
            if (pending.action === CoupAction.Embezzle && !isBlockChallenge) {
                const pickedCard = player.cards[cardIndex].card;
                pending.challengeSucceeded = true;
                this.data.stats[challengerId].challengesWon += 1;
                this.data.stats[challengeeId].bluffsCaught += 1;

                player.cards[cardIndex].state = CoupCardState.Challenged;
                this.emit('challenge_win', challengerId, {
                    action: CoupAction.Embezzle,
                    targetId: challengeeId,
                    card: pickedCard
                });
                this.markEliminatedIfDead(challengeeId);
                if (!this.checkGameOver()) {
                    this.advanceTurn();
                }
                return;
            }

            const pickedCard = player.cards[cardIndex].card;
            const required = requiredCardsForClaim(
                pending.action,
                isBlockChallenge,
                pending.blockCard,
                this.data.config.useInquisitor
            );
            const proved = required.indexOf(pickedCard) !== -1;

            if (proved) {
                pending.challengeSucceeded = false;
                this.data.stats[challengerId].challengesLost += 1;
                this.replaceProvenCard(challengeeId, cardIndex);

                this.emit('challenge_fail', challengerId, {
                    action: pending.action,
                    targetId: challengeeId,
                    card: pickedCard
                });

                const shouldExecuteAfter = !isBlockChallenge;
                if (isBlockChallenge) {
                    this.data.stats[challengeeId].blocksSucceeded += 1;
                } else {
                    pending.actionProven = true;
                }

                const resolvedNow = this.triggerInfluenceLoss(challengerId, 'challenge', shouldExecuteAfter);
                if (resolvedNow) {
                    this.afterChallengeLossResolved(challengerId, isBlockChallenge);
                }
            } else {
                pending.challengeSucceeded = true;
                this.data.stats[challengerId].challengesWon += 1;
                this.data.stats[challengeeId].bluffsCaught += 1;

                player.cards[cardIndex].state = CoupCardState.Challenged;
                this.emit('challenge_win', challengerId, {
                    action: pending.action,
                    targetId: challengeeId,
                    card: pickedCard
                });
                this.markEliminatedIfDead(challengeeId);

                if (this.checkGameOver()) return;

                if (isBlockChallenge) {
                    pending.blockerId = null;
                    pending.blockCard = null;
                    pending.challengerId = null;
                    this.executePendingAction();
                } else {
                    if (pending.assassinPaid) {
                        this.data.players[pending.actorId].coins += 3;
                        pending.assassinPaid = false;
                    }
                    this.advanceTurn();
                }
            }
            return;
        }

        if (this.data.phase === CoupGameState.ChallengeResult) {
            if (pending.loserId !== clientId) {
                throw new Error('Only the losing player can choose an influence card to reveal.');
            }
            const reason = pending.loseReason || 'challenge';
            const slot = player.cards[cardIndex];
            slot.state = this.cardStateForReason(reason);
            this.emit('lose_influence', clientId, { card: slot.card, reason });
            this.markEliminatedIfDead(clientId);

            if (this.checkGameOver()) return;

            if (reason === 'challenge') {
                const isBlockChallenge = !!pending.blockerId;
                const challengerId = pending.challengerId || clientId;
                this.afterChallengeLossResolved(challengerId, isBlockChallenge);
            } else {
                this.advanceTurn();
            }
            return;
        }

        throw new Error('Cannot reveal a card in the current phase.');
    }

    private afterChallengeLossResolved(challengerId: string, isBlockChallenge: boolean) {
        const pending = this.data.pending;
        if (!pending || this.checkGameOver()) return;

        if (isBlockChallenge) {
            this.advanceTurn();
            return;
        }

        pending.challengerId = null;
        pending.loserId = null;
        pending.loseReason = null;
        pending.executeAfterLoss = false;

        const blockableByTarget = pending.action === CoupAction.Assassin ||
            pending.action === CoupAction.Captain ||
            (pending.action === CoupAction.InquisitorExamine && this.data.config.contessaBlocksInquisitor);

        if (blockableByTarget &&
            pending.targetId &&
            pending.targetId !== challengerId &&
            !this.data.players[pending.targetId].isDead) {
            pending.passedIds = [];
            this.data.phase = CoupGameState.PlayReaction;
            return;
        }

        this.executePendingAction();
    }

    public ambassador_exchange(clientId: string, keepIndices: number[]) {
        const pending = this.data.pending;
        if (this.data.phase !== CoupGameState.AmbassadorCardChange || !pending || !pending.drawnCards) {
            throw new Error('Card exchange is not active.');
        }
        if (clientId !== pending.actorId) {
            throw new Error('Only the acting player can choose exchange cards.');
        }

        const actor = this.data.players[clientId];
        const activeSlots = actor.cards.filter(c => c.state === CoupCardState.Active);
        const deadSlots = actor.cards.filter(c => c.state !== CoupCardState.Active).map(cloneCard);
        const needed = activeSlots.length;
        const pool: CoupCard[] = [...activeSlots.map(s => s.card), ...pending.drawnCards];

        if (!Array.isArray(keepIndices) || keepIndices.length !== needed) {
            throw new Error(`Choose exactly ${needed} ${needed === 1 ? 'card' : 'cards'} to keep.`);
        }
        const unique = new Set(keepIndices);
        if (unique.size !== needed) {
            throw new Error('Selected cards must be distinct.');
        }
        keepIndices.forEach((idx) => {
            if (typeof idx !== 'number' || idx < 0 || idx >= pool.length) {
                throw new Error('Invalid card selection.');
            }
        });

        const keptCards: CoupCardSlot[] = keepIndices.map(idx => ({
            card: pool[idx],
            state: CoupCardState.Active
        }));
        pool.forEach((card, idx) => {
            if (!unique.has(idx)) {
                this.data.deck.push(card);
            }
        });
        shuffle(this.data.deck);

        actor.cards = [...keptCards, ...deadSlots];
        this.emit('exchange_done', clientId, {
            action: CoupAction.Ambassador,
            card: this.data.config.useInquisitor ? CoupCard.Inquisitor : CoupCard.Ambassador
        });
        this.advanceTurn();
    }

    /** Target of Inquisitor Examine picks which active card to reveal privately to the Inquisitor. */
    public inquisitor_show_card(clientId: string, cardIndex: number) {
        const pending = this.data.pending;
        if (this.data.phase !== CoupGameState.InquisitorChooseCard || !pending) {
            throw new Error('Not waiting for a card to examine.');
        }
        if (clientId !== pending.targetId) {
            throw new Error('Only the target player chooses which card to show.');
        }
        const target = this.data.players[clientId];
        if (cardIndex < 0 || cardIndex >= target.cards.length || target.cards[cardIndex].state !== CoupCardState.Active) {
            throw new Error('Choose one of your active influence cards.');
        }
        pending.examinedSlotIndex = cardIndex;
        this.data.phase = CoupGameState.InquisitorDecide;
    }

    /** Inquisitor inspects the secretly shown card and decides whether to force a deck swap. */
    public inquisitor_decide(clientId: string, forceSwap: boolean) {
        const pending = this.data.pending;
        if (this.data.phase !== CoupGameState.InquisitorDecide || !pending || pending.examinedSlotIndex === null) {
            throw new Error('No examined card awaiting decision.');
        }
        if (clientId !== pending.actorId) {
            throw new Error('Only the acting Inquisitor can decide.');
        }
        const target = pending.targetId ? this.data.players[pending.targetId] : null;
        if (target && forceSwap) {
            const slot = target.cards[pending.examinedSlotIndex];
            if (slot && slot.state === CoupCardState.Active) {
                this.data.deck.push(slot.card);
                shuffle(this.data.deck);
                slot.card = this.data.deck.splice(0, 1)[0];
            }
        }
        this.emit('examine_done', clientId, {
            action: CoupAction.InquisitorExamine,
            card: CoupCard.Inquisitor,
            targetId: pending.targetId,
            forcedSwap: !!forceSwap
        });
        this.advanceTurn();
    }

    // -----------------------------------------------------------------------
    // Per-Viewer Projection (strictly masks hidden cards, drawn & examined cards)
    // -----------------------------------------------------------------------

    public view_for(viewerId: string): CoupViewState {
        const isOver = this.data.phase === CoupGameState.GameOver;
        const cfg = this.data.config;

        const players: CoupViewPlayer[] = this.data.playerIds.map((pid) => {
            const p = this.data.players[pid];
            const revealAll = isOver || pid === viewerId;
            return {
                id: p.id,
                coins: p.coins,
                cards: p.cards.map(slot => ({
                    card: (revealAll || slot.state !== CoupCardState.Active) ? slot.card : CoupCard.Unknown,
                    state: slot.state
                })),
                activeCount: activeCardCount(p.cards),
                isDead: p.isDead,
                eliminatedAtTurn: p.eliminatedAtTurn,
                allegiance: p.allegiance
            };
        });

        let viewPending: CoupViewPending | null = null;
        if (this.data.pending) {
            const p = this.data.pending;
            const isBlock = !!p.blockerId;
            const isEmbezzleDefense = this.data.phase === CoupGameState.ChallengeReaction &&
                p.action === CoupAction.Embezzle && !isBlock && viewerId === p.actorId;
            const actorPlayer = this.data.players[p.actorId];
            const canProveNoDuke = isEmbezzleDefense && !!actorPlayer && !playerHoldsAny(actorPlayer.cards, [CoupCard.Duke]);

            let examinedCard: CoupCard | null = null;
            if (this.data.phase === CoupGameState.InquisitorDecide &&
                viewerId === p.actorId &&
                p.targetId &&
                p.examinedSlotIndex !== null) {
                const tPlayer = this.data.players[p.targetId];
                if (tPlayer && tPlayer.cards[p.examinedSlotIndex]) {
                    examinedCard = tPlayer.cards[p.examinedSlotIndex].card;
                }
            }

            viewPending = {
                id: p.id,
                action: p.action,
                actorId: p.actorId,
                targetId: p.targetId,
                blockerId: p.blockerId,
                blockCard: p.blockCard,
                challengerId: p.challengerId,
                actionProven: p.actionProven,
                passedIds: [...p.passedIds],
                eligibleReactors: this.get_eligible_reactors(),
                loserId: p.loserId,
                loseReason: p.loseReason,
                challengeSucceeded: p.challengeSucceeded,
                requiredCards: requiredCardsForClaim(p.action, isBlock, p.blockCard, cfg.useInquisitor),
                canProveNoDuke,
                drawnCards: (this.data.phase === CoupGameState.AmbassadorCardChange && viewerId === p.actorId && p.drawnCards)
                    ? [...p.drawnCards]
                    : null,
                examinedCard
            };
        }

        let statsCopy: { [id: string]: CoupPlayerStats } | null = null;
        if (isOver) {
            statsCopy = {};
            this.data.playerIds.forEach((pid) => {
                statsCopy![pid] = cloneStats(this.data.stats[pid]);
            });
        }

        return {
            gameId: this.data.gameId,
            variant: this.data.variant,
            config: { ...cfg },
            seq: this.data.seq,
            turnNumber: this.data.turnNumber,
            phase: this.data.phase,
            playerIds: [...this.data.playerIds],
            currentPlayerId: this.get_current_player_id(),
            deckCount: this.data.deck.length,
            treasury: this.data.treasury,
            allSameTeam: this.is_all_same_team(),
            players,
            pending: viewPending,
            lastEvent: this.data.lastEvent ? cloneEvent(this.data.lastEvent) : null,
            log: this.data.log.slice(-80).map(cloneEvent),
            eliminationOrder: [...this.data.eliminationOrder],
            winnerId: this.data.winnerId,
            startedAt: this.data.startedAt,
            endedAt: this.data.endedAt,
            stats: statsCopy
        };
    }

    public get_rankings(): Array<{ clientId: string; rank: number; won: boolean }> {
        if (this.data.phase !== CoupGameState.GameOver || !this.data.winnerId) return [];
        const ordered: string[] = [this.data.winnerId];
        for (let i = this.data.eliminationOrder.length - 1; i >= 0; i -= 1) {
            const id = this.data.eliminationOrder[i];
            if (ordered.indexOf(id) === -1) ordered.push(id);
        }
        this.data.playerIds.forEach((id) => {
            if (ordered.indexOf(id) === -1) ordered.push(id);
        });
        return ordered.map((clientId, idx) => ({
            clientId,
            rank: idx + 1,
            won: idx === 0
        }));
    }
}
