/**
 * WhitehallGameState.ts - Pure, framework-independent game engine for Whitehall Mystery.
 *
 * Implements the full 2-4 player hidden-movement rules:
 *  - 1 Jack vs 1-3 cooperative Investigators controlling Yellow, Blue, and Red in priority order
 *  - 4 secret Discovery Locations (1 white circle per quadrant), 3 Rounds of up to 15 moves
 *  - Special Movements: 2 Coach, 2 Alley, 2 Boat across the entire game
 *  - Optional Rules: Murderer at Large, Newspaper Fabrication, Roll Up Your Sleeves, Smoker's Nose
 *  - Strict per-viewer projection (`view_for`) ensuring Jack's secrets never leave the host
 */

import {
    ADJACENT_CIRCLES_OF_CROSSING,
    CIRCLE_BY_ID,
    CROSSING_BY_ID,
    CROSSING_NEIGHBORS,
    INVESTIGATOR_ORDER,
    InvestigatorColor,
    MAX_MOVES,
    QUADRANTS,
    Quadrant,
    STARTING_CROSSINGS,
    SpecialMoveType,
    WHITE_CIRCLES_BY_QUADRANT,
    circleGraphDistance,
    investigatorAlleyTargets,
    investigatorBoatTargets,
    investigatorReachableCrossings,
    jackAdjacentCircles,
    jackAlleyTargets,
    jackBoatTargets,
} from './WhitehallData';

// ---------------------------------------------------------------------------
// Types & Enums
// ---------------------------------------------------------------------------

export enum Phase {
    SetupDiscoveries = 'setup_discoveries',
    SetupInvestigators = 'setup_investigators',
    SetupJackStart = 'setup_jack_start',
    ReclaimTile = 'reclaim_tile',
    JackMove = 'jack_move',
    InvestigatorMove = 'investigator_move',
    InvestigatorInvestigate = 'investigator_investigate',
    GameOver = 'game_over',
}

export type Winner = 'jack' | 'investigators';
export type WinReason = 'all_discoveries' | 'arrested' | 'out_of_moves' | 'trapped';

export interface WhitehallOptions {
    murdererAtLarge: boolean;
    newspaperFabrication: boolean;
    rollUpSleeves: boolean;
    smokersNose: boolean;
}

export const DEFAULT_OPTIONS: WhitehallOptions = {
    murdererAtLarge: false,
    newspaperFabrication: false,
    rollUpSleeves: false,
    smokersNose: false,
};

export interface TrackTileEntry {
    /** True type of tile used. */
    type: SpecialMoveType;
    /** Move track numbers covered (e.g. [4, 5] for coach, [7] for alley/boat). */
    turns: number[];
    /** True when Murderer at Large kept it face-down during the round. */
    faceDown: boolean;
}

export interface PublicTrackTile {
    type: SpecialMoveType | 'hidden';
    turns: number[];
}

export interface RoundHistory {
    round: number;
    steps: number[];
    discoveryReached: number | null;
    tiles: TrackTileEntry[];
}

export interface ClueMarker {
    circleId: number;
    foundOnTurn: number;
    by: InvestigatorColor;
}

export type ActionEventKind =
    | 'game_start'
    | 'discoveries_chosen'
    | 'investigator_placed'
    | 'jack_started'
    | 'tile_reclaimed'
    | 'jack_move'
    | 'investigator_move'
    | 'investigator_ability'
    | 'clue_found'
    | 'clue_miss'
    | 'arrest_miss'
    | 'arrest_success'
    | 'investigator_pass'
    | 'discovery_revealed'
    | 'jack_trapped'
    | 'jack_out_of_moves';

export interface ActionRecord {
    id: number;
    kind: ActionEventKind;
    playerId: string;
    round: number;
    turn: number;
    investigator?: InvestigatorColor;
    moveType?: 'normal' | SpecialMoveType | 'hidden';
    fromCrossing?: string;
    toCrossing?: string;
    crossingPath?: string[];
    circleId?: number;
    ability?: 'summon' | 'boat' | 'alley' | 'smoker_move' | 'smoker_clues';
    pulledInvestigator?: InvestigatorColor;
    reclaimedTile?: 'alley' | 'boat' | 'none';
    discoveryIndex?: number;
    stepsMoved?: number;
}

export interface GameStateData {
    gameId: number;
    seq: number;
    playerIds: string[];
    options: WhitehallOptions;
    phase: Phase;

    // Roles
    jackId: string;
    investigatorOwners: Record<InvestigatorColor, string>;

    // Round & Turn progression
    round: number; // 1..3
    moveTrack: number; // 0..15
    activeInvestigatorIndex: number; // 0=yellow, 1=blue, 2=red

    // Secret Jack state (stripped from Investigator projections until GameOver)
    secretDiscoveries: number[]; // 4 white circles, 1 per quadrant
    currentRoundSteps: number[]; // index 0 = starting circle of round, index k = move k
    pendingDiscovery: number | null;
    completedRounds: RoundHistory[];

    // Public board state
    revealedDiscoveries: number[]; // ordered list of publicly revealed red Discovery circles (1..4)
    investigatorPositions: Record<InvestigatorColor, string | null>;
    roundClues: ClueMarker[];
    trackTiles: TrackTileEntry[];
    tilesRemaining: Record<SpecialMoveType, number>;

    // Per-turn investigator bookkeeping
    checkedThisTurn: Record<InvestigatorColor, number[]>;
    investigatingMode: 'none' | 'clues';
    skippedThisTurn: Record<InvestigatorColor, boolean>;
    forfeitInvestigate: Record<InvestigatorColor, boolean>;
    smokerKeepSearching: boolean;

    // Once-per-game optional investigator abilities
    abilityUsed: Record<InvestigatorColor, boolean>;
    smokerUsed: boolean;

    // Outcome & history
    winner: Winner | null;
    winReason: WinReason | null;
    lastAction: ActionRecord | null;
    log: ActionRecord[];
}

/** Per-viewer safe projection sent over DXC to a specific client. */
export interface ViewState {
    gameId: number;
    seq: number;
    playerIds: string[];
    options: WhitehallOptions;
    phase: Phase;
    myRole: 'jack' | 'investigator';
    myInvestigators: InvestigatorColor[];
    jackId: string;
    investigatorOwners: Record<InvestigatorColor, string>;

    round: number;
    moveTrack: number;
    activeInvestigator: InvestigatorColor | null;
    activePlayerId: string | null;

    // Public board state
    revealedDiscoveries: number[];
    investigatorPositions: Record<InvestigatorColor, string | null>;
    roundClues: ClueMarker[];
    trackTiles: PublicTrackTile[];
    tilesRemaining: Record<SpecialMoveType, number>;
    checkedThisTurn: Record<InvestigatorColor, number[]>;
    investigatingMode: 'none' | 'clues';
    skippedThisTurn: Record<InvestigatorColor, boolean>;
    forfeitInvestigate: Record<InvestigatorColor, boolean>;
    smokerKeepSearching: boolean;
    abilityUsed: Record<InvestigatorColor, boolean>;
    smokerUsed: boolean;

    // Jack-only (or revealed on GameOver)
    secretDiscoveries: number[] | null;
    jackCircle: number | null;
    currentRoundSteps: number[] | null;
    pendingDiscovery: boolean;
    allRoundTrails: RoundHistory[] | null;

    // Legal moves precomputed for the viewer if it's their turn (pure convenience)
    canReclaimTypes: ('alley' | 'boat')[];

    winner: Winner | null;
    winReason: WinReason | null;
    lastAction: ActionRecord | null;
    log: ActionRecord[];
}

// ---------------------------------------------------------------------------
// Seeded PRNG & Pure Helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Pick 4 balanced white circles (1 per quadrant) for Jack's optional Random button. */
export function pickBalancedDiscoveries(seed = Date.now()): number[] {
    const rng = mulberry32(seed);
    let best: number[] = [];
    let bestScore = -1;

    for (let attempt = 0; attempt < 24; attempt++) {
        const pick = QUADRANTS.map(q => {
            const list = WHITE_CIRCLES_BY_QUADRANT[q];
            return list[Math.floor(rng() * list.length)];
        });
        // Score by minimum pairwise graph distance (aiming for engaging 6-12 move runs)
        let minDist = 999;
        for (let i = 0; i < pick.length; i++) {
            for (let j = i + 1; j < pick.length; j++) {
                const d = circleGraphDistance(pick[i], pick[j]);
                if (d < minDist) minDist = d;
            }
        }
        const score = minDist <= 13 ? minDist : 13 - (minDist - 13) * 0.5;
        if (score > bestScore) {
            bestScore = score;
            best = pick;
        }
    }
    return best;
}

export function assignRoles(
    playerIds: string[],
    preferredJackId?: string | null,
    seed = 1
): { jackId: string; investigatorOwners: Record<InvestigatorColor, string> } {
    if (playerIds.length < 2 || playerIds.length > 4) {
        throw new Error('Whitehall Mystery requires 2 to 4 players.');
    }
    const rng = mulberry32(seed);
    const jackId =
        preferredJackId && playerIds.indexOf(preferredJackId) !== -1
            ? preferredJackId
            : playerIds[Math.floor(rng() * playerIds.length)];

    const invPlayers = playerIds.filter(id => id !== jackId);
    const investigatorOwners: Record<InvestigatorColor, string> = {
        yellow: invPlayers[0 % invPlayers.length],
        blue: invPlayers[1 % invPlayers.length],
        red: invPlayers[2 % invPlayers.length],
    };
    return { jackId, investigatorOwners };
}

/** Pure helper shared by engine and view: compute all legal Jack moves in the current state. */
export interface LegalJackMoves {
    normal: number[];
    coachMid: number[];
    coachEndByMid: Record<number, number[]>;
    alley: number[];
    boat: number[];
}

export function computeLegalJackMoves(
    fromCircle: number,
    moveTrack: number,
    investigatorPositions: Record<InvestigatorColor, string | null>,
    tilesRemaining: Record<SpecialMoveType, number>,
    unvisitedDiscoveries: Set<number>
): LegalJackMoves {
    const blocked = new Set<string>();
    INVESTIGATOR_ORDER.forEach(col => {
        const pos = investigatorPositions[col];
        if (pos) blocked.add(pos);
    });

    const normal = jackAdjacentCircles(fromCircle, blocked);

    const coachEndByMid: Record<number, number[]> = {};
    const coachMid: number[] = [];
    if (tilesRemaining.coach > 0 && moveTrack + 2 <= MAX_MOVES) {
        const empty = new Set<string>();
        const mids = jackAdjacentCircles(fromCircle, empty);
        mids.forEach(mid => {
            const ends = jackAdjacentCircles(mid, empty).filter(
                end => end !== fromCircle && end !== mid && !unvisitedDiscoveries.has(end)
            );
            if (ends.length > 0) {
                coachMid.push(mid);
                coachEndByMid[mid] = ends;
            }
        });
    }

    const alley =
        tilesRemaining.alley > 0 && moveTrack + 1 <= MAX_MOVES
            ? jackAlleyTargets(fromCircle).filter(c => !unvisitedDiscoveries.has(c))
            : [];

    const boat =
        tilesRemaining.boat > 0 && moveTrack + 1 <= MAX_MOVES
            ? jackBoatTargets(fromCircle).filter(c => !unvisitedDiscoveries.has(c))
            : [];

    return { normal, coachMid, coachEndByMid, alley, boat };
}

/** Pure helper shared by engine and view: inspectable adjacent circles for Look for Clues. */
export function inspectableCirclesFor(
    crossingId: string,
    roundClues: ClueMarker[],
    checkedByInv: number[]
): number[] {
    const adj = ADJACENT_CIRCLES_OF_CROSSING[crossingId] || [];
    const cluedSet = new Set(roundClues.map(c => c.circleId));
    const checkedSet = new Set(checkedByInv);
    return adj.filter(cid => !cluedSet.has(cid) && !checkedSet.has(cid));
}

// ---------------------------------------------------------------------------
// Main Engine Class
// ---------------------------------------------------------------------------

export class WhitehallGameState {
    private data: GameStateData;
    public readonly playerIds: string[];

    constructor(
        playerIds: string[],
        options: Partial<WhitehallOptions> = {},
        preferredJackId?: string | null,
        seed = Date.now(),
        gameId = Date.now()
    ) {
        if (playerIds.length < 2 || playerIds.length > 4) {
            throw new Error('Whitehall Mystery requires 2 to 4 players.');
        }
        this.playerIds = [...playerIds];
        const mergedOptions: WhitehallOptions = { ...DEFAULT_OPTIONS, ...options };
        const { jackId, investigatorOwners } = assignRoles(this.playerIds, preferredJackId, seed);

        this.data = {
            gameId,
            seq: 1,
            playerIds: [...this.playerIds],
            options: mergedOptions,
            phase: Phase.SetupDiscoveries,
            jackId,
            investigatorOwners,
            round: 1,
            moveTrack: 0,
            activeInvestigatorIndex: 0,
            secretDiscoveries: [],
            currentRoundSteps: [],
            pendingDiscovery: null,
            completedRounds: [],
            revealedDiscoveries: [],
            investigatorPositions: { yellow: null, blue: null, red: null },
            roundClues: [],
            trackTiles: [],
            tilesRemaining: { coach: 2, alley: 2, boat: 2 },
            checkedThisTurn: { yellow: [], blue: [], red: [] },
            investigatingMode: 'none',
            skippedThisTurn: { yellow: false, blue: false, red: false },
            forfeitInvestigate: { yellow: false, blue: false, red: false },
            smokerKeepSearching: false,
            abilityUsed: { yellow: false, blue: false, red: false },
            smokerUsed: false,
            winner: null,
            winReason: null,
            lastAction: null,
            log: [],
        };

        this.recordAction({
            kind: 'game_start',
            playerId: jackId,
        });
    }

    public static from_data(raw: Partial<GameStateData>, playerIds?: string[]): WhitehallGameState {
        const ids = playerIds && playerIds.length >= 2 ? playerIds : (raw.playerIds || ['p1', 'p2']);
        const g = new WhitehallGameState(ids, raw.options || DEFAULT_OPTIONS, raw.jackId || ids[0], 1, raw.gameId || 1);
        g.data = {
            ...g.data,
            ...raw,
            playerIds: [...ids],
            options: { ...DEFAULT_OPTIONS, ...(raw.options || {}) },
            investigatorOwners: { ...g.data.investigatorOwners, ...(raw.investigatorOwners || {}) },
            investigatorPositions: { ...g.data.investigatorPositions, ...(raw.investigatorPositions || {}) },
            tilesRemaining: { ...g.data.tilesRemaining, ...(raw.tilesRemaining || {}) },
            checkedThisTurn: {
                yellow: [...(raw.checkedThisTurn?.yellow || [])],
                blue: [...(raw.checkedThisTurn?.blue || [])],
                red: [...(raw.checkedThisTurn?.red || [])],
            },
            skippedThisTurn: { ...g.data.skippedThisTurn, ...(raw.skippedThisTurn || {}) },
            forfeitInvestigate: { ...g.data.forfeitInvestigate, ...(raw.forfeitInvestigate || {}) },
            abilityUsed: { ...g.data.abilityUsed, ...(raw.abilityUsed || {}) },
            secretDiscoveries: [...(raw.secretDiscoveries || [])],
            currentRoundSteps: [...(raw.currentRoundSteps || [])],
            completedRounds: (raw.completedRounds || []).map(r => ({
                ...r,
                steps: [...r.steps],
                tiles: r.tiles.map(t => ({ ...t, turns: [...t.turns] })),
            })),
            revealedDiscoveries: [...(raw.revealedDiscoveries || [])],
            roundClues: (raw.roundClues || []).map(c => ({ ...c })),
            trackTiles: (raw.trackTiles || []).map(t => ({ ...t, turns: [...t.turns] })),
            log: (raw.log || []).map(l => ({ ...l })),
        };
        return g;
    }

    public get_data(): GameStateData {
        return JSON.parse(JSON.stringify(this.data));
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    private recordAction(partial: Omit<ActionRecord, 'id' | 'round' | 'turn'>): void {
        const rec: ActionRecord = {
            ...partial,
            id: this.data.seq++,
            round: this.data.round,
            turn: this.data.moveTrack,
        };
        this.data.lastAction = rec;
        this.data.log.push(rec);
    }

    private requirePhase(expected: Phase): void {
        if (this.data.phase !== expected) {
            throw new Error(`Invalid action during phase '${this.data.phase}' (expected '${expected}').`);
        }
    }

    private requireJack(playerId: string): void {
        if (playerId !== this.data.jackId) {
            throw new Error('Only Jack may perform this action.');
        }
    }

    private activeInvestigator(): InvestigatorColor {
        return INVESTIGATOR_ORDER[this.data.activeInvestigatorIndex];
    }

    private requireActiveInvestigator(playerId: string): InvestigatorColor {
        const col = this.activeInvestigator();
        if (this.data.investigatorOwners[col] !== playerId) {
            throw new Error(`It is currently ${col} investigator's turn.`);
        }
        return col;
    }

    private occupiedCrossings(except?: InvestigatorColor): Set<string> {
        const set = new Set<string>();
        INVESTIGATOR_ORDER.forEach(c => {
            if (c !== except && this.data.investigatorPositions[c]) {
                set.add(this.data.investigatorPositions[c]!);
            }
        });
        return set;
    }

    private unvisitedDiscoverySet(): Set<number> {
        const revealed = new Set(this.data.revealedDiscoveries);
        return new Set(this.data.secretDiscoveries.filter(c => !revealed.has(c)));
    }

    public jackCurrentCircle(): number | null {
        const steps = this.data.currentRoundSteps;
        return steps.length > 0 ? steps[steps.length - 1] : null;
    }

    private resetTurnFlags(): void {
        this.data.checkedThisTurn = { yellow: [], blue: [], red: [] };
        this.data.investigatingMode = 'none';
        this.data.skippedThisTurn = { yellow: false, blue: false, red: false };
        this.data.forfeitInvestigate = { yellow: false, blue: false, red: false };
        this.data.smokerKeepSearching = false;
    }

    private enterJackMoveOrTrap(): void {
        this.data.phase = Phase.JackMove;
        const cur = this.jackCurrentCircle();
        if (cur === null) return;

        const legal = computeLegalJackMoves(
            cur,
            this.data.moveTrack,
            this.data.investigatorPositions,
            this.data.tilesRemaining,
            this.unvisitedDiscoverySet()
        );
        const hasAny =
            legal.normal.length > 0 ||
            legal.coachMid.length > 0 ||
            legal.alley.length > 0 ||
            legal.boat.length > 0;

        if (!hasAny) {
            this.data.phase = Phase.GameOver;
            this.data.winner = 'investigators';
            this.data.winReason = 'trapped';
            this.recordAction({
                kind: 'jack_trapped',
                playerId: this.data.jackId,
                circleId: cur,
            });
        }
    }

    private advanceInvestigatorMove(): void {
        let idx = this.data.activeInvestigatorIndex + 1;
        while (idx < INVESTIGATOR_ORDER.length && this.data.skippedThisTurn[INVESTIGATOR_ORDER[idx]]) {
            idx++;
        }
        if (idx < INVESTIGATOR_ORDER.length) {
            this.data.activeInvestigatorIndex = idx;
            return;
        }
        // Enter Phase 3: Investigator Investigate
        this.data.phase = Phase.InvestigatorInvestigate;
        this.data.investigatingMode = 'none';
        this.data.activeInvestigatorIndex = -1;
        this.advanceInvestigatorInvestigate();
    }

    private advanceInvestigatorInvestigate(): void {
        this.data.investigatingMode = 'none';
        let idx = this.data.activeInvestigatorIndex + 1;
        while (idx < INVESTIGATOR_ORDER.length) {
            const col = INVESTIGATOR_ORDER[idx];
            if (!this.data.skippedThisTurn[col] && !this.data.forfeitInvestigate[col]) {
                break;
            }
            idx++;
        }
        if (idx < INVESTIGATOR_ORDER.length) {
            this.data.activeInvestigatorIndex = idx;
            return;
        }

        // All Investigators finished Phase 3!
        this.finishTurn();
    }

    private finishTurn(): void {
        // Check if Jack reached an unvisited Discovery Location this turn
        if (this.data.pendingDiscovery !== null) {
            const disc = this.data.pendingDiscovery;
            this.data.revealedDiscoveries.push(disc);
            this.data.completedRounds.push({
                round: this.data.round,
                steps: [...this.data.currentRoundSteps],
                discoveryReached: disc,
                tiles: this.data.trackTiles.map(t => ({ ...t, turns: [...t.turns], faceDown: false })),
            });
            this.data.pendingDiscovery = null;

            this.recordAction({
                kind: 'discovery_revealed',
                playerId: this.data.jackId,
                circleId: disc,
                discoveryIndex: this.data.revealedDiscoveries.length,
            });

            if (this.data.revealedDiscoveries.length >= 4) {
                this.data.phase = Phase.GameOver;
                this.data.winner = 'jack';
                this.data.winReason = 'all_discoveries';
                return;
            }

            // Start next round
            this.data.round += 1;
            this.data.moveTrack = 0;
            this.data.roundClues = [];
            this.data.trackTiles = [];
            this.data.currentRoundSteps = [disc];
            this.resetTurnFlags();

            // Optional rule: Newspaper Fabrication — reclaim 1 spent Alley or Boat tile
            const canReclaim =
                this.data.options.newspaperFabrication &&
                (this.data.tilesRemaining.alley < 2 || this.data.tilesRemaining.boat < 2);
            if (canReclaim) {
                this.data.phase = Phase.ReclaimTile;
                return;
            }

            this.enterJackMoveOrTrap();
            return;
        }

        // Normal turn end -> next Jack move
        this.resetTurnFlags();
        this.enterJackMoveOrTrap();
    }

    // -----------------------------------------------------------------------
    // Setup Actions
    // -----------------------------------------------------------------------

    /** Jack secretly chooses 4 white circles, one from each quadrant (bA, bB, aA, aB). */
    public choose_discoveries(playerId: string, circles: number[]): void {
        this.requirePhase(Phase.SetupDiscoveries);
        this.requireJack(playerId);

        if (!Array.isArray(circles) || circles.length !== 4) {
            throw new Error('Jack must choose exactly 4 Discovery Locations.');
        }
        const seenQuads = new Set<Quadrant>();
        const cleaned: number[] = [];
        circles.forEach(cid => {
            const node = CIRCLE_BY_ID[cid];
            if (!node) throw new Error(`Unknown circle ${cid}.`);
            if (node.color !== 'white' || !node.quadrant) {
                throw new Error(`Circle ${cid} is not a white Discovery Location.`);
            }
            if (seenQuads.has(node.quadrant)) {
                throw new Error(`Duplicate quadrant ${node.quadrant}: pick one white circle per quadrant.`);
            }
            seenQuads.add(node.quadrant);
            cleaned.push(cid);
        });
        if (seenQuads.size !== 4) {
            throw new Error('Must cover all 4 quadrants.');
        }

        this.data.secretDiscoveries = cleaned;
        this.data.phase = Phase.SetupInvestigators;
        this.data.activeInvestigatorIndex = 0;

        this.recordAction({
            kind: 'discoveries_chosen',
            playerId,
        });
    }

    /** Investigators place Yellow, Blue, Red figures on distinct yellow-bordered starting crossings. */
    public place_investigator(playerId: string, crossingId: string): void {
        this.requirePhase(Phase.SetupInvestigators);
        const col = this.requireActiveInvestigator(playerId);

        if (STARTING_CROSSINGS.indexOf(crossingId) === -1) {
            throw new Error(`Crossing ${crossingId} is not a yellow-bordered starting crossing.`);
        }
        if (this.occupiedCrossings().has(crossingId)) {
            throw new Error(`Crossing ${crossingId} is already occupied by another investigator.`);
        }

        this.data.investigatorPositions[col] = crossingId;
        this.recordAction({
            kind: 'investigator_placed',
            playerId,
            investigator: col,
            toCrossing: crossingId,
        });

        if (this.data.activeInvestigatorIndex < INVESTIGATOR_ORDER.length - 1) {
            this.data.activeInvestigatorIndex += 1;
        } else {
            this.data.phase = Phase.SetupJackStart;
            this.data.activeInvestigatorIndex = 0;
        }
    }

    /** Jack picks 1 of his 4 Discovery Locations as the public starting point of Round 1. */
    public choose_jack_start(playerId: string, circleId: number): void {
        this.requirePhase(Phase.SetupJackStart);
        this.requireJack(playerId);

        if (this.data.secretDiscoveries.indexOf(circleId) === -1) {
            throw new Error(`Circle ${circleId} is not one of Jack's Discovery Locations.`);
        }

        this.data.revealedDiscoveries = [circleId];
        this.data.currentRoundSteps = [circleId];
        this.data.moveTrack = 0;

        this.recordAction({
            kind: 'jack_started',
            playerId,
            circleId,
            discoveryIndex: 1,
        });

        this.enterJackMoveOrTrap();
    }

    /** Optional Rule: Newspaper Fabrication — reclaim 1 spent Alley or Boat tile at start of Round 2/3. */
    public reclaim_tile(playerId: string, tile: 'alley' | 'boat' | 'none'): void {
        this.requirePhase(Phase.ReclaimTile);
        this.requireJack(playerId);

        if (tile === 'alley') {
            if (this.data.tilesRemaining.alley >= 2) {
                throw new Error('No spent Alley tile to reclaim.');
            }
            this.data.tilesRemaining.alley += 1;
        } else if (tile === 'boat') {
            if (this.data.tilesRemaining.boat >= 2) {
                throw new Error('No spent Boat tile to reclaim.');
            }
            this.data.tilesRemaining.boat += 1;
        } else if (tile !== 'none') {
            throw new Error('Invalid reclaim choice.');
        }

        this.recordAction({
            kind: 'tile_reclaimed',
            playerId,
            reclaimedTile: tile,
        });

        this.enterJackMoveOrTrap();
    }

    // -----------------------------------------------------------------------
    // Phase 1: Jack Moves
    // -----------------------------------------------------------------------

    /**
     * Jack performs a normal move or Special Movement (Coach, Alley, Boat).
     * For Coach, `midCircle` is required and `destCircle` is the second circle.
     */
    public jack_move(
        playerId: string,
        moveType: 'normal' | SpecialMoveType,
        destCircle: number,
        midCircle?: number
    ): void {
        this.requirePhase(Phase.JackMove);
        this.requireJack(playerId);

        const cur = this.jackCurrentCircle();
        if (cur === null) throw new Error('Jack has no current position.');
        if (!CIRCLE_BY_ID[destCircle]) throw new Error(`Unknown circle ${destCircle}.`);

        const unvisited = this.unvisitedDiscoverySet();
        const legal = computeLegalJackMoves(
            cur,
            this.data.moveTrack,
            this.data.investigatorPositions,
            this.data.tilesRemaining,
            unvisited
        );

        let movedSteps = 1;
        let usedSpecial: SpecialMoveType | null = null;

        if (moveType === 'normal') {
            if (legal.normal.indexOf(destCircle) === -1) {
                throw new Error(`Circle ${destCircle} is not a legal normal move from ${cur}.`);
            }
            this.data.currentRoundSteps.push(destCircle);
            this.data.moveTrack += 1;
        } else if (moveType === 'coach') {
            if (this.data.tilesRemaining.coach <= 0) {
                throw new Error('No Coach tiles remaining.');
            }
            if (this.data.moveTrack + 2 > MAX_MOVES) {
                throw new Error('Not enough moves left on the track for a Coach.');
            }
            if (midCircle === undefined || legal.coachMid.indexOf(midCircle) === -1) {
                throw new Error(`Invalid Coach intermediate circle ${midCircle}.`);
            }
            const validEnds = legal.coachEndByMid[midCircle] || [];
            if (validEnds.indexOf(destCircle) === -1) {
                throw new Error(`Invalid Coach destination circle ${destCircle} via ${midCircle}.`);
            }
            this.data.tilesRemaining.coach -= 1;
            const turn1 = this.data.moveTrack + 1;
            const turn2 = this.data.moveTrack + 2;
            this.data.currentRoundSteps.push(midCircle, destCircle);
            this.data.moveTrack += 2;
            this.data.trackTiles.push({
                type: 'coach',
                turns: [turn1, turn2],
                faceDown: this.data.options.murdererAtLarge,
            });
            movedSteps = 2;
            usedSpecial = 'coach';
        } else if (moveType === 'alley') {
            if (this.data.tilesRemaining.alley <= 0) {
                throw new Error('No Alley tiles remaining.');
            }
            if (legal.alley.indexOf(destCircle) === -1) {
                throw new Error(`Circle ${destCircle} is not a legal Alley move from ${cur}.`);
            }
            this.data.tilesRemaining.alley -= 1;
            const turn = this.data.moveTrack + 1;
            this.data.currentRoundSteps.push(destCircle);
            this.data.moveTrack += 1;
            this.data.trackTiles.push({
                type: 'alley',
                turns: [turn],
                faceDown: this.data.options.murdererAtLarge,
            });
            usedSpecial = 'alley';
        } else if (moveType === 'boat') {
            if (this.data.tilesRemaining.boat <= 0) {
                throw new Error('No Boat tiles remaining.');
            }
            if (legal.boat.indexOf(destCircle) === -1) {
                throw new Error(`Circle ${destCircle} is not a legal Boat move from ${cur}.`);
            }
            this.data.tilesRemaining.boat -= 1;
            const turn = this.data.moveTrack + 1;
            this.data.currentRoundSteps.push(destCircle);
            this.data.moveTrack += 1;
            this.data.trackTiles.push({
                type: 'boat',
                turns: [turn],
                faceDown: this.data.options.murdererAtLarge,
            });
            usedSpecial = 'boat';
        } else {
            throw new Error(`Unknown move type ${moveType}.`);
        }

        // Did Jack reach a new Discovery Location? (Only legal via normal move!)
        const reachedDiscovery = moveType === 'normal' && unvisited.has(destCircle);
        if (reachedDiscovery) {
            this.data.pendingDiscovery = destCircle;
        }

        const publicMoveType: 'normal' | SpecialMoveType | 'hidden' =
            usedSpecial && this.data.options.murdererAtLarge ? 'hidden' : moveType;

        this.recordAction({
            kind: 'jack_move',
            playerId,
            moveType: publicMoveType,
            stepsMoved: movedSteps,
        });

        // If Jack reached move 15 without reaching an unvisited Discovery Location, Jack loses immediately!
        if (this.data.moveTrack >= MAX_MOVES && !reachedDiscovery) {
            this.data.phase = Phase.GameOver;
            this.data.winner = 'investigators';
            this.data.winReason = 'out_of_moves';
            this.recordAction({
                kind: 'jack_out_of_moves',
                playerId,
            });
            return;
        }

        // Advance to Phase 2: Investigator Move
        this.resetTurnFlags();
        this.data.phase = Phase.InvestigatorMove;
        this.data.activeInvestigatorIndex = 0;
    }

    // -----------------------------------------------------------------------
    // Phase 2: Investigator Movement & Optional Movement Abilities
    // -----------------------------------------------------------------------

    /**
     * Move the active Investigator 0, 1, or 2 crossings (or up to 3 if Yellow uses Smoker's Nose).
     */
    public move_investigator(playerId: string, targetCrossing: string, useSmokerExtraStep = false): void {
        this.requirePhase(Phase.InvestigatorMove);
        const col = this.requireActiveInvestigator(playerId);
        const from = this.data.investigatorPositions[col];
        if (!from || !CROSSING_BY_ID[targetCrossing]) {
            throw new Error(`Invalid crossing ${targetCrossing}.`);
        }

        let maxSteps = 2;
        if (useSmokerExtraStep) {
            if (!this.data.options.smokersNose || col !== 'yellow' || this.data.smokerUsed) {
                throw new Error("Smoker's extra step is not available.");
            }
            maxSteps = 3;
        }

        const occ = this.occupiedCrossings(col);
        const { targets, paths } = investigatorReachableCrossings(from, occ, maxSteps);
        if (targets.indexOf(targetCrossing) === -1) {
            throw new Error(`Crossing ${targetCrossing} is not reachable for ${col}.`);
        }

        const path = paths[targetCrossing] || [from, targetCrossing];
        const steps = path.length - 1;

        if (useSmokerExtraStep) {
            this.data.smokerUsed = true;
            this.data.forfeitInvestigate[col] = true;
        }

        this.data.investigatorPositions[col] = targetCrossing;
        this.recordAction({
            kind: useSmokerExtraStep ? 'investigator_ability' : 'investigator_move',
            playerId,
            investigator: col,
            fromCrossing: from,
            toCrossing: targetCrossing,
            crossingPath: path,
            stepsMoved: steps,
            ...(useSmokerExtraStep ? { ability: 'smoker_move' as const } : {}),
        });

        this.advanceInvestigatorMove();
    }

    /** Optional (Roll Up Your Sleeves): Yellow pulls Blue or Red to a crossing adjacent to Yellow. */
    public use_yellow_summon(playerId: string, targetColor: InvestigatorColor, destCrossing: string): void {
        this.requirePhase(Phase.InvestigatorMove);
        const col = this.requireActiveInvestigator(playerId);
        if (col !== 'yellow' || !this.data.options.rollUpSleeves || this.data.abilityUsed.yellow) {
            throw new Error("Jasper T.C. Waring's ability is not available.");
        }
        if (targetColor === 'yellow') {
            throw new Error('Cannot summon Yellow with its own ability.');
        }
        const yellowPos = this.data.investigatorPositions.yellow;
        if (!yellowPos) throw new Error('Yellow has no position.');

        const adjCrossings = CROSSING_NEIGHBORS[yellowPos] || [];
        if (adjCrossings.indexOf(destCrossing) === -1) {
            throw new Error(`Crossing ${destCrossing} is not adjacent to Yellow.`);
        }
        const occ = this.occupiedCrossings();
        if (occ.has(destCrossing)) {
            throw new Error(`Crossing ${destCrossing} is occupied.`);
        }

        const from = this.data.investigatorPositions[targetColor] || destCrossing;
        this.data.investigatorPositions[targetColor] = destCrossing;
        this.data.abilityUsed.yellow = true;
        this.data.skippedThisTurn[targetColor] = true;

        this.recordAction({
            kind: 'investigator_ability',
            playerId,
            investigator: 'yellow',
            ability: 'summon',
            pulledInvestigator: targetColor,
            fromCrossing: from,
            toCrossing: destCrossing,
        });
    }

    /** Optional (Roll Up Your Sleeves): Blue crosses a water block (forfeits Phase 3). */
    public use_blue_boat(playerId: string, destCrossing: string): void {
        this.requirePhase(Phase.InvestigatorMove);
        const col = this.requireActiveInvestigator(playerId);
        if (col !== 'blue' || !this.data.options.rollUpSleeves || this.data.abilityUsed.blue) {
            throw new Error("Sgt. Arthur Ferris's Boat ability is not available.");
        }
        const from = this.data.investigatorPositions.blue;
        if (!from) throw new Error('Blue has no position.');
        const targets = investigatorBoatTargets(from, this.occupiedCrossings('blue'));
        if (targets.indexOf(destCrossing) === -1) {
            throw new Error(`Crossing ${destCrossing} is not a valid Boat crossing for Blue.`);
        }

        this.data.investigatorPositions.blue = destCrossing;
        this.data.abilityUsed.blue = true;
        this.data.forfeitInvestigate.blue = true;

        this.recordAction({
            kind: 'investigator_ability',
            playerId,
            investigator: 'blue',
            ability: 'boat',
            fromCrossing: from,
            toCrossing: destCrossing,
        });

        this.advanceInvestigatorMove();
    }

    /** Optional (Roll Up Your Sleeves): Red cuts across a house block (forfeits Phase 3). */
    public use_red_alley(playerId: string, destCrossing: string): void {
        this.requirePhase(Phase.InvestigatorMove);
        const col = this.requireActiveInvestigator(playerId);
        if (col !== 'red' || !this.data.options.rollUpSleeves || this.data.abilityUsed.red) {
            throw new Error("Dr. Thomas Bond's Alley ability is not available.");
        }
        const from = this.data.investigatorPositions.red;
        if (!from) throw new Error('Red has no position.');
        const targets = investigatorAlleyTargets(from, this.occupiedCrossings('red'));
        if (targets.indexOf(destCrossing) === -1) {
            throw new Error(`Crossing ${destCrossing} is not a valid Alley crossing for Red.`);
        }

        this.data.investigatorPositions.red = destCrossing;
        this.data.abilityUsed.red = true;
        this.data.forfeitInvestigate.red = true;

        this.recordAction({
            kind: 'investigator_ability',
            playerId,
            investigator: 'red',
            ability: 'alley',
            fromCrossing: from,
            toCrossing: destCrossing,
        });

        this.advanceInvestigatorMove();
    }

    // -----------------------------------------------------------------------
    // Phase 3: Investigator Investigate (Look for Clues / Execute an Arrest)
    // -----------------------------------------------------------------------

    /** Optional (Smoker's Nose): Yellow activates Smoker to keep searching even after finding a clue. */
    public activate_smoker_clues(playerId: string): void {
        this.requirePhase(Phase.InvestigatorInvestigate);
        const col = this.requireActiveInvestigator(playerId);
        if (col !== 'yellow' || !this.data.options.smokersNose || this.data.smokerUsed) {
            throw new Error("Smoker's Nose is not available.");
        }
        this.data.smokerUsed = true;
        this.data.smokerKeepSearching = true;
        this.data.investigatingMode = 'clues';

        this.recordAction({
            kind: 'investigator_ability',
            playerId,
            investigator: 'yellow',
            ability: 'smoker_clues',
        });
    }

    /** Look for Clues in one adjacent numbered circle. */
    public look_for_clues(playerId: string, circleId: number): void {
        this.requirePhase(Phase.InvestigatorInvestigate);
        const col = this.requireActiveInvestigator(playerId);
        const pos = this.data.investigatorPositions[col];
        if (!pos) throw new Error('Investigator has no position.');

        const inspectable = inspectableCirclesFor(pos, this.data.roundClues, this.data.checkedThisTurn[col]);
        if (inspectable.indexOf(circleId) === -1) {
            throw new Error(`Circle ${circleId} cannot be inspected by ${col} right now.`);
        }

        this.data.investigatingMode = 'clues';
        this.data.checkedThisTurn[col].push(circleId);

        // Did Jack move onto this circle during the current round (steps 1..currentMove)?
        const visitedThisRound = this.data.currentRoundSteps.slice(1).indexOf(circleId) !== -1;

        if (visitedThisRound) {
            this.data.roundClues.push({
                circleId,
                foundOnTurn: this.data.moveTrack,
                by: col,
            });
            this.recordAction({
                kind: 'clue_found',
                playerId,
                investigator: col,
                circleId,
            });

            // Smoker's Nose lets Yellow keep inspecting remaining adjacent circles
            const keepGoing = col === 'yellow' && this.data.smokerKeepSearching;
            const remaining = inspectableCirclesFor(pos, this.data.roundClues, this.data.checkedThisTurn[col]);
            if (!keepGoing || remaining.length === 0) {
                this.advanceInvestigatorInvestigate();
            }
        } else {
            this.recordAction({
                kind: 'clue_miss',
                playerId,
                investigator: col,
                circleId,
            });

            const remaining = inspectableCirclesFor(pos, this.data.roundClues, this.data.checkedThisTurn[col]);
            if (remaining.length === 0) {
                this.advanceInvestigatorInvestigate();
            }
        }
    }

    /** Execute an Arrest on one (and only one!) adjacent numbered circle. */
    public execute_arrest(playerId: string, circleId: number): void {
        this.requirePhase(Phase.InvestigatorInvestigate);
        const col = this.requireActiveInvestigator(playerId);
        if (this.data.investigatingMode === 'clues') {
            throw new Error('Cannot execute an arrest after already looking for clues this turn.');
        }

        const pos = this.data.investigatorPositions[col];
        if (!pos) throw new Error('Investigator has no position.');
        const adj = ADJACENT_CIRCLES_OF_CROSSING[pos] || [];
        if (adj.indexOf(circleId) === -1) {
            throw new Error(`Circle ${circleId} is not adjacent to ${col}.`);
        }

        const jackAt = this.jackCurrentCircle();
        if (jackAt === circleId) {
            this.data.phase = Phase.GameOver;
            this.data.winner = 'investigators';
            this.data.winReason = 'arrested';
            this.recordAction({
                kind: 'arrest_success',
                playerId,
                investigator: col,
                circleId,
            });
            return;
        }

        this.recordAction({
            kind: 'arrest_miss',
            playerId,
            investigator: col,
            circleId,
        });

        this.advanceInvestigatorInvestigate();
    }

    /** Skip or end the active Investigator's Phase 3 action early. */
    public pass_investigate(playerId: string): void {
        this.requirePhase(Phase.InvestigatorInvestigate);
        const col = this.requireActiveInvestigator(playerId);
        this.recordAction({
            kind: 'investigator_pass',
            playerId,
            investigator: col,
        });
        this.advanceInvestigatorInvestigate();
    }

    // -----------------------------------------------------------------------
    // Per-Viewer Safe Projection
    // -----------------------------------------------------------------------

    public activePlayerId(): string | null {
        const d = this.data;
        if (d.phase === Phase.GameOver) return null;
        if (
            d.phase === Phase.SetupDiscoveries ||
            d.phase === Phase.SetupJackStart ||
            d.phase === Phase.ReclaimTile ||
            d.phase === Phase.JackMove
        ) {
            return d.jackId;
        }
        const col = INVESTIGATOR_ORDER[d.activeInvestigatorIndex];
        return col ? d.investigatorOwners[col] : null;
    }

    public view_for(clientId: string): ViewState {
        const d = this.data;
        const isJack = clientId === d.jackId;
        const isOver = d.phase === Phase.GameOver;
        const revealSecrets = isJack || isOver;

        const myInvestigators = INVESTIGATOR_ORDER.filter(c => d.investigatorOwners[c] === clientId);

        const activeInv =
            d.phase === Phase.SetupInvestigators ||
            d.phase === Phase.InvestigatorMove ||
            d.phase === Phase.InvestigatorInvestigate
                ? INVESTIGATOR_ORDER[d.activeInvestigatorIndex] || null
                : null;

        const trackTiles: PublicTrackTile[] = d.trackTiles.map(t => ({
            type: t.faceDown && !revealSecrets ? 'hidden' : t.type,
            turns: [...t.turns],
        }));

        const canReclaimTypes: ('alley' | 'boat')[] = [];
        if (d.phase === Phase.ReclaimTile && isJack) {
            if (d.tilesRemaining.alley < 2) canReclaimTypes.push('alley');
            if (d.tilesRemaining.boat < 2) canReclaimTypes.push('boat');
        }

        // Build allRoundTrails on GameOver (including the active round if game ended mid-round!)
        let allRoundTrails: RoundHistory[] | null = null;
        if (isOver) {
            allRoundTrails = d.completedRounds.map(r => ({
                ...r,
                steps: [...r.steps],
                tiles: r.tiles.map(t => ({ ...t, turns: [...t.turns], faceDown: false })),
            }));
            const alreadySaved = allRoundTrails.some(r => r.round === d.round);
            if (!alreadySaved && d.currentRoundSteps.length > 0) {
                allRoundTrails.push({
                    round: d.round,
                    steps: [...d.currentRoundSteps],
                    discoveryReached: null,
                    tiles: d.trackTiles.map(t => ({ ...t, turns: [...t.turns], faceDown: false })),
                });
            }
        }

        return {
            gameId: d.gameId,
            seq: d.seq,
            playerIds: [...d.playerIds],
            options: { ...d.options },
            phase: d.phase,
            myRole: isJack ? 'jack' : 'investigator',
            myInvestigators,
            jackId: d.jackId,
            investigatorOwners: { ...d.investigatorOwners },

            round: d.round,
            moveTrack: d.moveTrack,
            activeInvestigator: activeInv,
            activePlayerId: this.activePlayerId(),

            revealedDiscoveries: [...d.revealedDiscoveries],
            investigatorPositions: { ...d.investigatorPositions },
            roundClues: d.roundClues.map(c => ({ ...c })),
            trackTiles,
            tilesRemaining: { ...d.tilesRemaining },
            checkedThisTurn: {
                yellow: [...d.checkedThisTurn.yellow],
                blue: [...d.checkedThisTurn.blue],
                red: [...d.checkedThisTurn.red],
            },
            investigatingMode: d.investigatingMode,
            skippedThisTurn: { ...d.skippedThisTurn },
            forfeitInvestigate: { ...d.forfeitInvestigate },
            smokerKeepSearching: d.smokerKeepSearching,
            abilityUsed: { ...d.abilityUsed },
            smokerUsed: d.smokerUsed,

            secretDiscoveries: revealSecrets ? [...d.secretDiscoveries] : null,
            jackCircle: revealSecrets ? this.jackCurrentCircle() : null,
            currentRoundSteps: revealSecrets ? [...d.currentRoundSteps] : null,
            pendingDiscovery: revealSecrets ? d.pendingDiscovery !== null : false,
            allRoundTrails,
            canReclaimTypes,

            winner: d.winner,
            winReason: d.winReason,
            lastAction: d.lastAction ? { ...d.lastAction } : null,
            log: d.log.slice(-80).map(l => ({ ...l })),
        };
    }
}
