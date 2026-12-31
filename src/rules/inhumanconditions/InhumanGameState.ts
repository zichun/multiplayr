/**
 * InhumanGameState.ts — Pure, frame-independent state machine for Inhuman Conditions.
 *
 * No React, no Multiplayr core, no display names. All secret information
 * (the Suspect's Inducer identity, Fault/Tasks, private tracker, and the
 * Investigator's private prompt checklist & notes) is stripped in `view_for`
 * until `Phase.GameOver`.
 */

import {
    BACKGROUNDS,
    BACKGROUND_BY_ID,
    MODULES,
    MODULE_BY_ID,
    PENALTIES,
    PENALTY_BY_ID,
    PatientRobotCard,
    SuspectIdentity,
    ViolentRobotCard,
} from './InhumanData';

export enum Phase {
    PenaltyInvestigator = 'penalty_investigator',
    PenaltySuspect = 'penalty_suspect',
    Intake = 'intake',
    Interview = 'interview',
    Verdict = 'verdict',
    GameOver = 'game_over',
}

export type Role = 'investigator' | 'suspect';
export type VerdictStamp = 'human' | 'robot';

export type GameOutcome =
    | 'certified_human'
    | 'wrongful_termination'
    | 'robot_caught'
    | 'robot_escaped'
    | 'investigator_killed';

export interface InhumanOptions {
    /** Module packet id, or 'random' to draw from MODULES at game start. */
    moduleId: string;
    /** Interview countdown length in seconds (default 300 = 5:00). */
    durationSeconds: number;
}

export const DEFAULT_OPTIONS: InhumanOptions = {
    moduleId: 'small_talk',
    durationSeconds: 300,
};

export interface SecretInducer {
    /** Opaque post-shuffle serial (never encodes identity). */
    serial: string;
    identity: SuspectIdentity;
    /** Present for patient_robot or violent_robot; null for human. */
    robotCardId: string | null;
}

export interface SuspectTracker {
    violations: number;
    penaltiesPerformed: number;
    completedTasks: [boolean, boolean, boolean];
    /** Wall-clock ms when the 2nd Violent Robot drive was checked (10s rule helper). */
    killArmedAtMs: number | null;
}

export interface InvestigatorProgress {
    askedPromptIds: string[];
    notes: string;
}

export interface TimerState {
    durationMs: number;
    remainingMs: number;
    anchorMs: number | null;
    paused: boolean;
    expired: boolean;
    /** Monotonic counter bumped only on timer state transitions (start/pause/resume/expire). */
    syncSeq: number;
}

export type ActionType =
    | 'game_start'
    | 'penalty_discarded'
    | 'penalty_chosen'
    | 'background_chosen'
    | 'calibration_updated'
    | 'inducer_drawn'
    | 'interference_checked'
    | 'interview_started'
    | 'timer_paused'
    | 'timer_resumed'
    | 'timer_expired'
    | 'verdict_stamped'
    | 'investigator_killed';

export interface ActionRecord {
    id: number;
    type: ActionType;
    playerId: string;
    penaltyId?: string;
    backgroundId?: string;
    calibrationCount?: number;
    verdict?: VerdictStamp;
    outcome?: GameOutcome;
}

export interface GameStateData {
    gameId: number;
    caseNumber: string;
    /** Monotonic counter for all state changes. */
    seq: number;
    /** Monotonic counter bumped only on public events visible to both players. */
    publicSeq: number;
    phase: Phase;
    playerIds: string[];
    investigatorId: string;
    suspectId: string;
    options: InhumanOptions;
    moduleId: string;
    penaltyOfferIds: string[];
    discardedPenaltyId: string | null;
    activePenaltyId: string | null;
    backgroundOfferIds: string[];
    activeBackgroundId: string | null;
    suspectAlias: string;
    calibrationChecks: [boolean, boolean, boolean];
    inducerDrawn: boolean;
    interferenceDone: boolean;
    secretInducer: SecretInducer;
    suspectTracker: SuspectTracker;
    investigatorProgress: InvestigatorProgress;
    timer: TimerState;
    verdict: VerdictStamp | null;
    killedByViolentRobot: boolean;
    outcome: GameOutcome | null;
    endedRemainingMs: number | null;
    lastAction: ActionRecord | null;
    log: ActionRecord[];
}

export interface ViewTimer {
    durationMs: number;
    /** Remaining ms computed at the moment the view was projected (or when paused/stopped). */
    remainingMs: number;
    paused: boolean;
    expired: boolean;
    syncSeq: number;
}

export interface ViewSuspectInducer {
    serial: string;
    identity: SuspectIdentity;
    patientCard: PatientRobotCard | null;
    violentCard: ViolentRobotCard | null;
}

export interface ViewReveal {
    inducer: ViewSuspectInducer;
    tracker: SuspectTracker;
    askedPromptCount: number;
    investigatorNotes: string;
    discardedPenaltyId: string | null;
}

export interface ViewState {
    gameId: number;
    caseNumber: string;
    publicSeq: number;
    phase: Phase;
    playerIds: string[];
    investigatorId: string;
    suspectId: string;
    myRole: Role;
    options: InhumanOptions;
    moduleId: string;
    /** Only populated when this viewer is allowed to see the current penalty choices. */
    penaltyOfferIds: string[];
    activePenaltyId: string | null;
    backgroundOfferIds: string[];
    activeBackgroundId: string | null;
    suspectAlias: string;
    calibrationChecks: [boolean, boolean, boolean];
    inducerDrawn: boolean;
    interferenceDone: boolean;
    /** Non-null ONLY for Suspect (after drawing) or for both players at GameOver. */
    suspectInducer: ViewSuspectInducer | null;
    /** Non-null ONLY for Suspect (or in reveal at GameOver). */
    suspectTracker: SuspectTracker | null;
    /** Non-null ONLY for Investigator (or in reveal at GameOver). */
    investigatorProgress: InvestigatorProgress | null;
    timer: ViewTimer;
    verdict: VerdictStamp | null;
    killedByViolentRobot: boolean;
    outcome: GameOutcome | null;
    endedRemainingMs: number | null;
    /** Populated ONLY at Phase.GameOver. */
    reveal: ViewReveal | null;
    lastAction: ActionRecord | null;
    log: ActionRecord[];
}

// ===========================================================================
// Pure Helpers (shared by engine and views)
// ===========================================================================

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

function shuffleWith<T>(items: T[], rng: () => number): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

/** Build the official 12-card Inducer deck: 6 Human (50%), 3 Patient (25%), 3 Violent (25%). */
export function buildInducerDeck(moduleId: string): Omit<SecretInducer, 'serial'>[] {
    const mod = MODULE_BY_ID[moduleId] || MODULES[0];
    const deck: Omit<SecretInducer, 'serial'>[] = [];
    for (let i = 0; i < 6; i++) {
        deck.push({ identity: 'human', robotCardId: null });
    }
    mod.patientRobots.forEach(pr => {
        deck.push({ identity: 'patient_robot', robotCardId: pr.id });
    });
    mod.violentRobots.forEach(vr => {
        deck.push({ identity: 'violent_robot', robotCardId: vr.id });
    });
    return deck;
}

export function resolveInducerCards(moduleId: string, inducer: SecretInducer): ViewSuspectInducer {
    const mod = MODULE_BY_ID[moduleId] || MODULES[0];
    const patientCard =
        inducer.identity === 'patient_robot'
            ? mod.patientRobots.find(c => c.id === inducer.robotCardId) || mod.patientRobots[0]
            : null;
    const violentCard =
        inducer.identity === 'violent_robot'
            ? mod.violentRobots.find(c => c.id === inducer.robotCardId) || mod.violentRobots[0]
            : null;
    return {
        serial: inducer.serial,
        identity: inducer.identity,
        patientCard: patientCard ? { ...patientCard } : null,
        violentCard: violentCard ? { ...violentCard, tasks: [...violentCard.tasks] as [string, string, string] } : null,
    };
}

export function computeRemainingMs(timer: TimerState, nowMs: number): number {
    if (timer.expired) return 0;
    if (timer.paused || timer.anchorMs === null) {
        return Math.max(0, timer.remainingMs);
    }
    return Math.max(0, timer.remainingMs - Math.max(0, nowMs - timer.anchorMs));
}

export function canStartInterview(state: {
    phase: Phase;
    activeBackgroundId: string | null;
    calibrationChecks: [boolean, boolean, boolean];
    inducerDrawn: boolean;
    interferenceDone: boolean;
}): { ok: boolean; reason?: string } {
    if (state.phase !== Phase.Intake) {
        return { ok: false, reason: 'Intake is not active' };
    }
    if (!state.activeBackgroundId) {
        return { ok: false, reason: 'Waiting for Suspect to pick a Background' };
    }
    const calCount = state.calibrationChecks.filter(Boolean).length;
    if (calCount < 3) {
        return { ok: false, reason: `Calibrate the Penalty (${calCount}/3)` };
    }
    if (!state.inducerDrawn) {
        return { ok: false, reason: 'Waiting for Suspect to draw their Inducer card' };
    }
    if (!state.interferenceDone) {
        return { ok: false, reason: 'Confirm the Interference Task check' };
    }
    return { ok: true };
}

export function canKillInvestigator(state: {
    phase: Phase;
    identity: SuspectIdentity | null;
    completedTasks: [boolean, boolean, boolean];
    timerExpired?: boolean;
}): { ok: boolean; completedCount: number; needed: number; reason?: string } {
    const completedCount = state.completedTasks.filter(Boolean).length;
    if (state.identity !== 'violent_robot') {
        return { ok: false, completedCount, needed: 2, reason: 'Only a Violent Robot can eliminate the Investigator' };
    }
    if (state.phase !== Phase.Interview || state.timerExpired) {
        return { ok: false, completedCount, needed: 2, reason: 'Elimination is only possible before the timer expires' };
    }
    if (completedCount < 2) {
        return {
            ok: false,
            completedCount,
            needed: 2,
            reason: `Complete ${2 - completedCount} more drive${2 - completedCount === 1 ? '' : 's'} first`,
        };
    }
    return { ok: true, completedCount, needed: 2 };
}

export function resolveOutcome(
    identity: SuspectIdentity,
    verdict: VerdictStamp | null,
    killed: boolean
): { outcome: GameOutcome; investigatorWon: boolean; suspectWon: boolean } {
    if (killed) {
        return { outcome: 'investigator_killed', investigatorWon: false, suspectWon: true };
    }
    if (identity === 'human') {
        if (verdict === 'human') {
            return { outcome: 'certified_human', investigatorWon: true, suspectWon: true };
        }
        return { outcome: 'wrongful_termination', investigatorWon: false, suspectWon: false };
    }
    // Patient or Violent Robot
    if (verdict === 'robot') {
        return { outcome: 'robot_caught', investigatorWon: true, suspectWon: false };
    }
    return { outcome: 'robot_escaped', investigatorWon: false, suspectWon: true };
}

export function isPlayerAttention(view: ViewState, clientId: string): boolean {
    const isInv = clientId === view.investigatorId;
    const isSus = clientId === view.suspectId;
    if (view.phase === Phase.PenaltyInvestigator) return isInv;
    if (view.phase === Phase.PenaltySuspect) return isSus;
    if (view.phase === Phase.Intake) {
        if (!view.activeBackgroundId || !view.inducerDrawn) return isSus;
        return isInv;
    }
    if (view.phase === Phase.Verdict) return isInv;
    return false;
}

export function formatClock(ms: number): string {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

// ===========================================================================
// InhumanGameState Engine
// ===========================================================================

let globalGameCounter = 1;

export class InhumanGameState {
    private data: GameStateData;
    public readonly playerIds: string[];

    constructor(playerIds: string[], options?: Partial<InhumanOptions>) {
        if (playerIds.length !== 2) {
            throw new Error('Inhuman Conditions requires exactly 2 players.');
        }
        if (playerIds[0] === playerIds[1]) {
            throw new Error('Players must have distinct IDs.');
        }
        this.playerIds = [...playerIds];
        const mergedOptions: InhumanOptions = {
            ...DEFAULT_OPTIONS,
            ...(options || {}),
        };
        const durationMs = Math.max(30, mergedOptions.durationSeconds || 300) * 1000;
        const defaultModuleId =
            mergedOptions.moduleId !== 'random' && MODULE_BY_ID[mergedOptions.moduleId]
                ? mergedOptions.moduleId
                : MODULES[0].id;

        this.data = {
            gameId: Date.now() * 1000 + (globalGameCounter++ % 1000),
            caseNumber: 'VK-82S-000',
            seq: 0,
            publicSeq: 0,
            phase: Phase.PenaltyInvestigator,
            playerIds: [...playerIds],
            investigatorId: playerIds[0],
            suspectId: playerIds[1],
            options: mergedOptions,
            moduleId: defaultModuleId,
            penaltyOfferIds: [],
            discardedPenaltyId: null,
            activePenaltyId: null,
            backgroundOfferIds: [],
            activeBackgroundId: null,
            suspectAlias: '',
            calibrationChecks: [false, false, false],
            inducerDrawn: false,
            interferenceDone: false,
            secretInducer: { serial: 'VK-01', identity: 'human', robotCardId: null },
            suspectTracker: {
                violations: 0,
                penaltiesPerformed: 0,
                completedTasks: [false, false, false],
                killArmedAtMs: null,
            },
            investigatorProgress: {
                askedPromptIds: [],
                notes: '',
            },
            timer: {
                durationMs,
                remainingMs: durationMs,
                anchorMs: null,
                paused: false,
                expired: false,
                syncSeq: 0,
            },
            verdict: null,
            killedByViolentRobot: false,
            outcome: null,
            endedRemainingMs: null,
            lastAction: null,
            log: [],
        };
    }

    public static from_data(raw: Partial<GameStateData>, playerIds?: string[]): InhumanGameState {
        const ids = playerIds && playerIds.length === 2 ? [...playerIds] : [...(raw.playerIds || [])];
        const gs = new InhumanGameState(ids, raw.options);
        const def = gs.data;
        const mergedTimer: TimerState = {
            ...def.timer,
            ...(raw.timer || {}),
        };
        const mergedTracker: SuspectTracker = {
            ...def.suspectTracker,
            ...(raw.suspectTracker || {}),
            completedTasks: raw.suspectTracker?.completedTasks
                ? ([...raw.suspectTracker.completedTasks] as [boolean, boolean, boolean])
                : [false, false, false],
        };
        const mergedProgress: InvestigatorProgress = {
            askedPromptIds: raw.investigatorProgress?.askedPromptIds ? [...raw.investigatorProgress.askedPromptIds] : [],
            notes: raw.investigatorProgress?.notes || '',
        };
        gs.data = {
            ...def,
            ...raw,
            playerIds: [...ids],
            options: { ...def.options, ...(raw.options || {}) },
            penaltyOfferIds: raw.penaltyOfferIds ? [...raw.penaltyOfferIds] : [],
            backgroundOfferIds: raw.backgroundOfferIds ? [...raw.backgroundOfferIds] : [],
            calibrationChecks: raw.calibrationChecks
                ? ([...raw.calibrationChecks] as [boolean, boolean, boolean])
                : [false, false, false],
            secretInducer: raw.secretInducer ? { ...raw.secretInducer } : { ...def.secretInducer },
            suspectTracker: mergedTracker,
            investigatorProgress: mergedProgress,
            timer: mergedTimer,
            lastAction: raw.lastAction ? { ...raw.lastAction } : null,
            log: raw.log ? raw.log.map(entry => ({ ...entry })) : [],
        };
        return gs;
    }

    public get_data(): GameStateData {
        return {
            ...this.data,
            playerIds: [...this.data.playerIds],
            options: { ...this.data.options },
            penaltyOfferIds: [...this.data.penaltyOfferIds],
            backgroundOfferIds: [...this.data.backgroundOfferIds],
            calibrationChecks: [...this.data.calibrationChecks] as [boolean, boolean, boolean],
            secretInducer: { ...this.data.secretInducer },
            suspectTracker: {
                ...this.data.suspectTracker,
                completedTasks: [...this.data.suspectTracker.completedTasks] as [boolean, boolean, boolean],
            },
            investigatorProgress: {
                askedPromptIds: [...this.data.investigatorProgress.askedPromptIds],
                notes: this.data.investigatorProgress.notes,
            },
            timer: { ...this.data.timer },
            lastAction: this.data.lastAction ? { ...this.data.lastAction } : null,
            log: this.data.log.map(e => ({ ...e })),
        };
    }

    /**
     * Initialize a fresh case with shuffled decks, assigned roles, and a hidden
     * 12-card Inducer draw. Pass `preferredInvestigator` to pin a player, or null
     * for random assignment. Pass `seed` in tests for deterministic results.
     */
    public start_game(preferredInvestigator?: string | null, seed?: number): void {
        const rng = seed !== undefined ? mulberry32(seed) : Math.random;

        // Assign Investigator & Suspect
        let investigatorId: string;
        if (preferredInvestigator && this.playerIds.indexOf(preferredInvestigator) !== -1) {
            investigatorId = preferredInvestigator;
        } else {
            investigatorId = this.playerIds[rng() < 0.5 ? 0 : 1];
        }
        const suspectId = this.playerIds.find(id => id !== investigatorId)!;

        // Resolve Interrogation Module
        let moduleId = this.data.options.moduleId;
        if (!moduleId || moduleId === 'random' || !MODULE_BY_ID[moduleId]) {
            const pick = MODULES[Math.floor(rng() * MODULES.length)];
            moduleId = pick.id;
        }

        // Deal 3 Penalty cards & 3 Background cards
        const shuffledPenalties = shuffleWith(PENALTIES, rng);
        const penaltyOfferIds = shuffledPenalties.slice(0, 3).map(p => p.id);

        const shuffledBackgrounds = shuffleWith(BACKGROUNDS, rng);
        const backgroundOfferIds = shuffledBackgrounds.slice(0, 3).map(b => b.id);

        // Shuffle the 12-card Inducer deck and assign post-shuffle opaque serials
        const rawDeck = shuffleWith(buildInducerDeck(moduleId), rng);
        const serialNum = Math.floor(rng() * 12) + 1;
        const drawn = rawDeck[0];
        const secretInducer: SecretInducer = {
            serial: `VK-${serialNum < 10 ? '0' : ''}${serialNum}`,
            identity: drawn.identity,
            robotCardId: drawn.robotCardId,
        };

        const caseNum = 100 + Math.floor(rng() * 900);
        const durationMs = Math.max(30, this.data.options.durationSeconds || 300) * 1000;

        this.data = {
            gameId: Date.now() * 1000 + (globalGameCounter++ % 1000),
            caseNumber: `VK-82S-${caseNum}`,
            seq: 1,
            publicSeq: 1,
            phase: Phase.PenaltyInvestigator,
            playerIds: [...this.playerIds],
            investigatorId,
            suspectId,
            options: { ...this.data.options },
            moduleId,
            penaltyOfferIds,
            discardedPenaltyId: null,
            activePenaltyId: null,
            backgroundOfferIds,
            activeBackgroundId: null,
            suspectAlias: '',
            calibrationChecks: [false, false, false],
            inducerDrawn: false,
            interferenceDone: false,
            secretInducer,
            suspectTracker: {
                violations: 0,
                penaltiesPerformed: 0,
                completedTasks: [false, false, false],
                killArmedAtMs: null,
            },
            investigatorProgress: {
                askedPromptIds: [],
                notes: '',
            },
            timer: {
                durationMs,
                remainingMs: durationMs,
                anchorMs: null,
                paused: false,
                expired: false,
                syncSeq: 1,
            },
            verdict: null,
            killedByViolentRobot: false,
            outcome: null,
            endedRemainingMs: null,
            lastAction: null,
            log: [],
        };

        this.recordPublicAction('game_start', investigatorId);
    }

    // -----------------------------------------------------------------------
    // Intake Procedure (Form VK-82S)
    // -----------------------------------------------------------------------

    /** Step 1a: Investigator discards 1 of the 3 dealt Penalty cards. */
    public discard_penalty(clientId: string, penaltyId: string): void {
        this.requirePhase(Phase.PenaltyInvestigator, 'discard a penalty');
        this.requireRole(clientId, 'investigator', 'discard a penalty');
        const idx = this.data.penaltyOfferIds.indexOf(penaltyId);
        if (idx === -1) {
            throw new Error('Selected penalty is not in the current offer.');
        }
        this.data.discardedPenaltyId = penaltyId;
        this.data.penaltyOfferIds = this.data.penaltyOfferIds.filter(id => id !== penaltyId);
        this.data.phase = Phase.PenaltySuspect;
        this.recordPublicAction('penalty_discarded', clientId);
    }

    /** Step 1b: Suspect chooses 1 of the 2 remaining Penalty cards to be active. */
    public choose_penalty(clientId: string, penaltyId: string): void {
        this.requirePhase(Phase.PenaltySuspect, 'choose the active penalty');
        this.requireRole(clientId, 'suspect', 'choose the active penalty');
        if (this.data.penaltyOfferIds.indexOf(penaltyId) === -1 || !PENALTY_BY_ID[penaltyId]) {
            throw new Error('Selected penalty is not among the available options.');
        }
        this.data.activePenaltyId = penaltyId;
        this.data.phase = Phase.Intake;
        this.recordPublicAction('penalty_chosen', clientId, { penaltyId });
    }

    /** Step 2: Suspect selects 1 of 3 Background cards (and optional character alias). */
    public choose_background(clientId: string, backgroundId: string, alias?: string): void {
        this.requirePhase(Phase.Intake, 'choose a background');
        this.requireRole(clientId, 'suspect', 'choose a background');
        if (this.data.backgroundOfferIds.indexOf(backgroundId) === -1 || !BACKGROUND_BY_ID[backgroundId]) {
            throw new Error('Selected background is not among the offered cards.');
        }
        this.data.activeBackgroundId = backgroundId;
        if (typeof alias === 'string') {
            this.data.suspectAlias = alias.trim().slice(0, 40);
        }
        this.recordPublicAction('background_chosen', clientId, { backgroundId });
    }

    /** Suspect may update their optional alias during Intake. */
    public set_alias(clientId: string, alias: string): void {
        this.requirePhase(Phase.Intake, 'update alias');
        this.requireRole(clientId, 'suspect', 'update alias');
        this.data.suspectAlias = String(alias || '').trim().slice(0, 40);
        this.data.seq += 1;
        this.data.publicSeq += 1;
    }

    /** Step 3: Investigator checks/unchecks one of the 3 Penalty calibration boxes. */
    public toggle_calibration(clientId: string, index: number): void {
        this.requirePhase(Phase.Intake, 'calibrate the penalty');
        this.requireRole(clientId, 'investigator', 'calibrate the penalty');
        if (!Number.isInteger(index) || index < 0 || index > 2) {
            throw new Error('Calibration box index must be 0, 1, or 2.');
        }
        this.data.calibrationChecks[index] = !this.data.calibrationChecks[index];
        const count = this.data.calibrationChecks.filter(Boolean).length;
        this.recordPublicAction('calibration_updated', clientId, { calibrationCount: count });
    }

    /** Step 4a: Suspect secretly draws and inspects their Inducer card. */
    public draw_inducer(clientId: string): void {
        this.requirePhase(Phase.Intake, 'draw the inducer card');
        this.requireRole(clientId, 'suspect', 'draw the inducer card');
        if (this.data.inducerDrawn) return;
        this.data.inducerDrawn = true;
        this.recordPublicAction('inducer_drawn', clientId);
    }

    /** Step 4b: Investigator checks off the Cover Sheet Interference Task. */
    public set_interference_done(clientId: string, done: boolean): void {
        this.requirePhase(Phase.Intake, 'check off the interference task');
        this.requireRole(clientId, 'investigator', 'check off the interference task');
        this.data.interferenceDone = Boolean(done);
        this.recordPublicAction('interference_checked', clientId);
    }

    /** Step 5: Investigator starts the 5-minute interview countdown. */
    public start_interview(clientId: string, nowMs: number = Date.now()): void {
        this.requireRole(clientId, 'investigator', 'start the interview');
        const check = canStartInterview(this.data);
        if (!check.ok) {
            throw new Error(check.reason || 'Intake is not complete.');
        }
        this.data.phase = Phase.Interview;
        this.data.timer.remainingMs = this.data.timer.durationMs;
        this.data.timer.anchorMs = nowMs;
        this.data.timer.paused = false;
        this.data.timer.expired = false;
        this.data.timer.syncSeq += 1;
        this.recordPublicAction('interview_started', clientId);
    }

    // -----------------------------------------------------------------------
    // Interview Phase — Timer, Private Trackers, Verdict, Elimination
    // -----------------------------------------------------------------------

    /** Investigator pauses or resumes the countdown timer. */
    public toggle_pause(clientId: string, nowMs: number = Date.now()): void {
        this.requirePhase(Phase.Interview, 'pause or resume the timer');
        this.requireRole(clientId, 'investigator', 'pause or resume the timer');
        if (this.data.timer.expired) {
            throw new Error('Timer has already expired.');
        }
        if (!this.data.timer.paused) {
            const rem = computeRemainingMs(this.data.timer, nowMs);
            if (rem <= 0) {
                this.expire_timer(nowMs);
                return;
            }
            this.data.timer.remainingMs = rem;
            this.data.timer.anchorMs = null;
            this.data.timer.paused = true;
            this.data.timer.syncSeq += 1;
            this.recordPublicAction('timer_paused', clientId);
        } else {
            this.data.timer.anchorMs = nowMs;
            this.data.timer.paused = false;
            this.data.timer.syncSeq += 1;
            this.recordPublicAction('timer_resumed', clientId);
        }
    }

    /** Transition Interview -> Verdict once the authoritative clock reaches 0:00. */
    public expire_timer(nowMs: number = Date.now()): boolean {
        if (this.data.phase !== Phase.Interview) return false;
        if (this.data.timer.paused) return false;
        const rem = computeRemainingMs(this.data.timer, nowMs);
        if (rem > 500) {
            // Tolerance of 500ms for minor UI interval drift; refuse premature expiration.
            return false;
        }
        this.data.timer.remainingMs = 0;
        this.data.timer.anchorMs = null;
        this.data.timer.expired = true;
        this.data.timer.syncSeq += 1;
        this.data.phase = Phase.Verdict;
        this.recordPublicAction('timer_expired', this.data.investigatorId);
        return true;
    }

    /** Private Investigator action: mark/unmark a prompt card as asked. Never updates publicSeq. */
    public toggle_prompt_asked(clientId: string, promptId: string): void {
        this.requireRole(clientId, 'investigator', 'mark prompts');
        if (this.data.phase !== Phase.Interview && this.data.phase !== Phase.Intake && this.data.phase !== Phase.Verdict) {
            throw new Error('Prompts can only be marked during an active case.');
        }
        const list = this.data.investigatorProgress.askedPromptIds;
        const idx = list.indexOf(promptId);
        if (idx === -1) list.push(promptId);
        else list.splice(idx, 1);
        this.data.seq += 1;
    }

    /** Private Investigator action: update Form VK-82S scratchpad notes. Never updates publicSeq. */
    public update_notes(clientId: string, notes: string): void {
        this.requireRole(clientId, 'investigator', 'edit notes');
        if (this.data.phase === Phase.GameOver) {
            throw new Error('Cannot edit notes after the case is closed.');
        }
        this.data.investigatorProgress.notes = String(notes || '').slice(0, 600);
        this.data.seq += 1;
    }

    /** Private Suspect action: record a Fault violation (+1) or clear one by performing Penalty (-1). */
    public adjust_violation(clientId: string, delta: 1 | -1): void {
        this.requireRole(clientId, 'suspect', 'update fault tracker');
        if (this.data.phase !== Phase.Interview) {
            throw new Error('Fault tracker is only active during the interview.');
        }
        if (this.data.secretInducer.identity === 'human') {
            throw new Error('Humans do not have a Robot Fault.');
        }
        if (delta === 1) {
            this.data.suspectTracker.violations += 1;
        } else {
            if (this.data.suspectTracker.violations > 0) {
                this.data.suspectTracker.violations -= 1;
            }
            this.data.suspectTracker.penaltiesPerformed += 1;
        }
        this.data.seq += 1;
    }

    /** Private Suspect action (Violent Robot): check or uncheck one of the 3 Drives. */
    public toggle_task(clientId: string, taskIndex: number, nowMs: number = Date.now()): void {
        this.requireRole(clientId, 'suspect', 'update drive checklist');
        if (this.data.phase !== Phase.Interview) {
            throw new Error('Drives can only be checked during the interview.');
        }
        if (this.data.secretInducer.identity !== 'violent_robot') {
            throw new Error('Only a Violent Robot has Drives.');
        }
        if (!Number.isInteger(taskIndex) || taskIndex < 0 || taskIndex > 2) {
            throw new Error('Task index must be 0, 1, or 2.');
        }
        const prevCount = this.data.suspectTracker.completedTasks.filter(Boolean).length;
        this.data.suspectTracker.completedTasks[taskIndex] = !this.data.suspectTracker.completedTasks[taskIndex];
        const nextCount = this.data.suspectTracker.completedTasks.filter(Boolean).length;
        if (prevCount < 2 && nextCount >= 2) {
            this.data.suspectTracker.killArmedAtMs = nowMs;
        } else if (nextCount < 2) {
            this.data.suspectTracker.killArmedAtMs = null;
        }
        this.data.seq += 1;
    }

    /** Investigator stamps HUMAN or ROBOT to end the case (allowed during Interview or Verdict). */
    public stamp_verdict(clientId: string, verdict: VerdictStamp, nowMs: number = Date.now()): void {
        this.requireRole(clientId, 'investigator', 'stamp a verdict');
        if (this.data.phase !== Phase.Interview && this.data.phase !== Phase.Verdict) {
            throw new Error('You can only stamp a verdict during the interview or verdict phase.');
        }
        if (verdict !== 'human' && verdict !== 'robot') {
            throw new Error('Verdict must be human or robot.');
        }
        const rem = this.data.phase === Phase.Interview ? computeRemainingMs(this.data.timer, nowMs) : 0;
        this.data.timer.remainingMs = rem;
        this.data.timer.anchorMs = null;
        this.data.timer.paused = false;
        this.data.timer.syncSeq += 1;
        this.data.endedRemainingMs = rem;
        this.data.verdict = verdict;
        this.data.killedByViolentRobot = false;
        const resolved = resolveOutcome(this.data.secretInducer.identity, verdict, false);
        this.data.outcome = resolved.outcome;
        this.data.phase = Phase.GameOver;
        this.recordPublicAction('verdict_stamped', clientId, { verdict, outcome: resolved.outcome });
    }

    /** Violent Robot eliminates the Investigator after completing >= 2 drives before time runs out. */
    public trigger_kill(clientId: string, nowMs: number = Date.now()): void {
        this.requireRole(clientId, 'suspect', 'eliminate the Investigator');
        const rem = this.data.phase === Phase.Interview ? computeRemainingMs(this.data.timer, nowMs) : 0;
        const expired = this.data.timer.expired || (this.data.phase === Phase.Interview && !this.data.timer.paused && rem <= 0);
        const check = canKillInvestigator({
            phase: this.data.phase,
            identity: this.data.secretInducer.identity,
            completedTasks: this.data.suspectTracker.completedTasks,
            timerExpired: expired,
        });
        if (!check.ok) {
            throw new Error(check.reason || 'Cannot eliminate Investigator right now.');
        }
        this.data.timer.remainingMs = rem;
        this.data.timer.anchorMs = null;
        this.data.timer.paused = false;
        this.data.timer.syncSeq += 1;
        this.data.endedRemainingMs = rem;
        this.data.verdict = null;
        this.data.killedByViolentRobot = true;
        const resolved = resolveOutcome(this.data.secretInducer.identity, null, true);
        this.data.outcome = resolved.outcome;
        this.data.phase = Phase.GameOver;
        this.recordPublicAction('investigator_killed', clientId, { outcome: resolved.outcome });
    }

    // -----------------------------------------------------------------------
    // Safe Per-Viewer Projection (zero secret leakage)
    // -----------------------------------------------------------------------

    public view_for(clientId: string, nowMs: number = Date.now()): ViewState {
        const d = this.data;
        const isInv = clientId === d.investigatorId;
        const isSus = clientId === d.suspectId;
        const over = d.phase === Phase.GameOver;

        // Penalty offer visibility:
        // - PenaltyInvestigator: Investigator sees 3 options; Suspect sees []
        // - PenaltySuspect: Suspect sees 2 remaining options; Investigator sees those 2 (not discarded)
        // - Later: empty (activePenaltyId holds the chosen penalty)
        let penaltyOfferIds: string[] = [];
        if (d.phase === Phase.PenaltyInvestigator && isInv) {
            penaltyOfferIds = [...d.penaltyOfferIds];
        } else if (d.phase === Phase.PenaltySuspect) {
            penaltyOfferIds = [...d.penaltyOfferIds];
        }

        // Suspect's Inducer card: ONLY visible to Suspect after drawing, or both at GameOver
        let suspectInducer: ViewSuspectInducer | null = null;
        if (over || (isSus && d.inducerDrawn)) {
            suspectInducer = resolveInducerCards(d.moduleId, d.secretInducer);
        }

        // Suspect's private Fault/Drive tracker: ONLY visible to Suspect (or inside reveal at GameOver)
        const suspectTracker: SuspectTracker | null = isSus
            ? {
                  violations: d.suspectTracker.violations,
                  penaltiesPerformed: d.suspectTracker.penaltiesPerformed,
                  completedTasks: [...d.suspectTracker.completedTasks] as [boolean, boolean, boolean],
                  killArmedAtMs: d.suspectTracker.killArmedAtMs,
              }
            : null;

        // Investigator's private prompt progress & notes: ONLY visible to Investigator
        const investigatorProgress: InvestigatorProgress | null = isInv
            ? {
                  askedPromptIds: [...d.investigatorProgress.askedPromptIds],
                  notes: d.investigatorProgress.notes,
              }
            : null;

        // Compute timer remaining consistently using `nowMs` when active
        const remainingMs = computeRemainingMs(d.timer, nowMs);

        const reveal: ViewReveal | null = over
            ? {
                  inducer: resolveInducerCards(d.moduleId, d.secretInducer),
                  tracker: {
                      violations: d.suspectTracker.violations,
                      penaltiesPerformed: d.suspectTracker.penaltiesPerformed,
                      completedTasks: [...d.suspectTracker.completedTasks] as [boolean, boolean, boolean],
                      killArmedAtMs: d.suspectTracker.killArmedAtMs,
                  },
                  askedPromptCount: d.investigatorProgress.askedPromptIds.length,
                  investigatorNotes: d.investigatorProgress.notes,
                  discardedPenaltyId: d.discardedPenaltyId,
              }
            : null;

        return {
            gameId: d.gameId,
            caseNumber: d.caseNumber,
            publicSeq: d.publicSeq,
            phase: d.phase,
            playerIds: [...d.playerIds],
            investigatorId: d.investigatorId,
            suspectId: d.suspectId,
            myRole: isInv ? 'investigator' : 'suspect',
            options: { ...d.options },
            moduleId: d.moduleId,
            penaltyOfferIds,
            activePenaltyId: d.activePenaltyId,
            backgroundOfferIds: [...d.backgroundOfferIds],
            activeBackgroundId: d.activeBackgroundId,
            suspectAlias: d.suspectAlias,
            calibrationChecks: [...d.calibrationChecks] as [boolean, boolean, boolean],
            inducerDrawn: d.inducerDrawn,
            interferenceDone: d.interferenceDone,
            suspectInducer,
            suspectTracker,
            investigatorProgress,
            timer: {
                durationMs: d.timer.durationMs,
                remainingMs,
                paused: d.timer.paused,
                expired: d.timer.expired,
                syncSeq: d.timer.syncSeq,
            },
            verdict: d.verdict,
            killedByViolentRobot: d.killedByViolentRobot,
            outcome: d.outcome,
            endedRemainingMs: d.endedRemainingMs,
            reveal,
            lastAction: d.lastAction ? { ...d.lastAction } : null,
            log: d.log.map(e => ({ ...e })),
        };
    }

    // -----------------------------------------------------------------------
    // Internal guards & logging
    // -----------------------------------------------------------------------

    private requirePhase(expected: Phase, actionDesc: string): void {
        if (this.data.phase !== expected) {
            throw new Error(`Cannot ${actionDesc} during phase "${this.data.phase}".`);
        }
    }

    private requireRole(clientId: string, role: Role, actionDesc: string): void {
        const expectedId = role === 'investigator' ? this.data.investigatorId : this.data.suspectId;
        if (clientId !== expectedId) {
            throw new Error(`Only the ${role === 'investigator' ? 'Investigator' : 'Suspect'} can ${actionDesc}.`);
        }
    }

    private recordPublicAction(
        type: ActionType,
        playerId: string,
        extra: Partial<Omit<ActionRecord, 'id' | 'type' | 'playerId'>> = {}
    ): void {
        this.data.seq += 1;
        this.data.publicSeq += 1;
        const entry: ActionRecord = {
            id: this.data.publicSeq,
            type,
            playerId,
            ...extra,
        };
        this.data.lastAction = entry;
        this.data.log.push(entry);
    }
}
