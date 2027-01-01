/**
 * CoupTypes.ts — Core enums and data structures for Coup & Coup: Reformation.
 */

export enum CoupGameState {
    PlayAction = 1,        // Current player chooses an action.
    PlayReaction,          // Eligible players allow, challenge, or block.
    ChallengeReaction,     // Challenged player chooses a card to reveal (or proves No Duke on Embezzle).
    ChallengeResult,       // Loser of a challenge / Coup / Assassination picks a card to lose.
    AmbassadorCardChange,  // Ambassador (2 drawn) or Inquisitor (1 drawn) chooses cards to keep.
    GameOver,              // One player remains standing.
    ChooseAllegiance,      // Reformation setup: starting player picks Reformist or Loyalist.
    InquisitorChooseCard,  // Target of Inquisitor Examine picks which active card to show secretly.
    InquisitorDecide       // Inquisitor sees target's shown card and chooses Keep or Force Swap.
}

export enum CoupAction {
    Duke = 1,          // Tax: take 3 coins from the Bank
    Assassin,          // Assassinate: pay 3 coins to Bank, target loses 1 influence
    Captain,           // Steal: take up to 2 coins from another player
    Ambassador,        // Exchange: Ambassador draws 2 (or Inquisitor draws 1) and swaps
    Income,            // Take 1 coin from the Bank
    ForeignAid,        // Take 2 coins from the Bank (blockable by Duke)
    Coup,              // Pay 7 coins to Bank, target loses 1 influence (mandatory at 10+)
    Convert,           // Reformation: pay 1 coin (self) or 2 coins (other) to Treasury to flip allegiance
    Embezzle,          // Reformation: take all coins from Treasury claiming you do NOT hold Duke
    InquisitorExamine  // Inquisitor: secretly inspect one of a target's cards and optionally force swap
}

export enum CoupReaction {
    Challenge = 1,
    Block,
    Allow
}

export enum CoupCard {
    Duke = 1,
    Assassin,
    Contessa,
    Captain,
    Ambassador,
    Unknown,
    Inquisitor
}

export enum CoupCardState {
    Active = 1,
    Challenged,
    Assassinated,
    Couped
}

export enum CoupAllegiance {
    Reformist = 'reformist',
    Loyalist = 'loyalist'
}

export enum CoupVariant {
    Classic = 'classic',
    FairTwoPlayer = 'fair_2p'
}

export interface CoupConfig {
    reformation: boolean;
    useInquisitor: boolean;
    contessaBlocksInquisitor: boolean;
    fairTwoPlayer: boolean;
}

export const DEFAULT_COUP_CONFIG: CoupConfig = {
    reformation: false,
    useInquisitor: false,
    contessaBlocksInquisitor: false,
    fairTwoPlayer: false
};

export interface CoupCardSlot {
    card: CoupCard;
    state: CoupCardState;
}

export interface CoupPlayerState {
    id: string;
    coins: number;
    cards: CoupCardSlot[];
    isDead: boolean;
    eliminatedAtTurn: number | null;
    allegiance: CoupAllegiance | null;
}

export interface CoupPlayerStats {
    actionsTaken: number;
    coinsEarned: number;
    bluffsPulled: number;
    bluffsCaught: number;
    challengesWon: number;
    challengesLost: number;
    blocksSucceeded: number;
    coupsLaunched: number;
    assassinationsLanded: number;
    conversionsMade: number;
    embezzlesTaken: number;
    examinationsMade: number;
}

export type LoseInfluenceReason = 'challenge' | 'coup' | 'assassin';

export interface CoupPendingAction {
    id: number;
    action: CoupAction;
    actorId: string;
    targetId: string | null;
    /** Claimed blocker, if the action was blocked. */
    blockerId: string | null;
    /** Optional specific card claimed for a block (e.g. Captain vs Ambassador/Inquisitor). */
    blockCard: CoupCard | null;
    /** Active challenger for the current claim (action or block). */
    challengerId: string | null;
    /** True if the action itself already survived a challenge and can only be blocked now. */
    actionProven: boolean;
    /** Players who clicked Allow during the current reaction window. */
    passedIds: string[];
    /** Player currently forced to reveal/lose an influence card (in ChallengeResult). */
    loserId: string | null;
    loseReason: LoseInfluenceReason | null;
    /** Whether the original action still needs to execute after the current influence loss finishes. */
    executeAfterLoss: boolean;
    /** Whether the challenger won the challenge (true = bluff caught, false = claim proven). */
    challengeSucceeded: boolean | null;
    /** Cards drawn from deck during Exchange (only shown to actor). */
    drawnCards: CoupCard[] | null;
    /** Whether 3 coins were paid upfront for Assassinate (refunded if action challenge succeeds). */
    assassinPaid: boolean;
    /** Target's slot index secretly shown to Inquisitor during Examine. */
    examinedSlotIndex: number | null;
}

export type CoupEventKind =
    | 'allegiance_chosen'
    | 'income'
    | 'foreign_aid'
    | 'tax'
    | 'steal'
    | 'assassinate'
    | 'exchange'
    | 'coup'
    | 'convert'
    | 'embezzle'
    | 'examine'
    | 'examine_done'
    | 'block'
    | 'challenge'
    | 'challenge_win'
    | 'challenge_fail'
    | 'lose_influence'
    | 'eliminated'
    | 'exchange_done'
    | 'block_succeeded'
    | 'gameover';

export interface CoupMoveEvent {
    id: number;
    turn: number;
    kind: CoupEventKind;
    playerId: string;
    targetId?: string | null;
    action?: CoupAction;
    card?: CoupCard;
    coins?: number;
    reason?: LoseInfluenceReason;
    allegiance?: CoupAllegiance;
    forcedSwap?: boolean;
}

export interface CoupGameData {
    gameId: string;
    variant: CoupVariant;
    config: CoupConfig;
    seq: number;
    turnNumber: number;
    phase: CoupGameState;
    playerIds: string[];
    turnIndex: number;
    deck: CoupCard[];
    treasury: number;
    players: { [playerId: string]: CoupPlayerState };
    pending: CoupPendingAction | null;
    lastEvent: CoupMoveEvent | null;
    log: CoupMoveEvent[];
    stats: { [playerId: string]: CoupPlayerStats };
    eliminationOrder: string[];
    winnerId: string | null;
    startedAt: number;
    endedAt: number | null;
}

export interface CoupViewPlayer {
    id: string;
    coins: number;
    cards: CoupCardSlot[];
    activeCount: number;
    isDead: boolean;
    eliminatedAtTurn: number | null;
    allegiance: CoupAllegiance | null;
}

export interface CoupViewPending {
    id: number;
    action: CoupAction;
    actorId: string;
    targetId: string | null;
    blockerId: string | null;
    blockCard: CoupCard | null;
    challengerId: string | null;
    actionProven: boolean;
    passedIds: string[];
    eligibleReactors: string[];
    loserId: string | null;
    loseReason: LoseInfluenceReason | null;
    challengeSucceeded: boolean | null;
    requiredCards: CoupCard[];
    /** True when Embezzle is challenged and actor does NOT hold Duke (can prove No Duke). */
    canProveNoDuke: boolean;
    /** Only populated for the acting player during AmbassadorCardChange. */
    drawnCards: CoupCard[] | null;
    /** Only populated for the acting Inquisitor during InquisitorDecide. */
    examinedCard: CoupCard | null;
}

export interface CoupViewState {
    gameId: string;
    variant: CoupVariant;
    config: CoupConfig;
    seq: number;
    turnNumber: number;
    phase: CoupGameState;
    playerIds: string[];
    currentPlayerId: string;
    deckCount: number;
    treasury: number;
    allSameTeam: boolean;
    players: CoupViewPlayer[];
    pending: CoupViewPending | null;
    lastEvent: CoupMoveEvent | null;
    log: CoupMoveEvent[];
    eliminationOrder: string[];
    winnerId: string | null;
    startedAt: number;
    endedAt: number | null;
    /** Only populated at GameOver so bluff statistics never leak during play. */
    stats: { [playerId: string]: CoupPlayerStats } | null;
}
