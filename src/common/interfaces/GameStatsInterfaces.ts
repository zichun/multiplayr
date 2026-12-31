/**
 * GameStatsInterfaces.ts
 *
 * Canonical types for recording, propagating, and analyzing completed Multiplayr games.
 */

export type GameResultMode = 'competitive' | 'cooperative' | 'team';

export interface GameRecordPlayer {
    clientId: string;
    name?: string;              // Enriched automatically from lobby if omitted
    icon?: number;              // Enriched automatically from lobby if omitted
    accent?: string;            // Enriched automatically from lobby if omitted
    position?: number;          // 1-indexed rank for competitive games (ties share rank: 1, 1, 3)
    score?: number;             // Numeric score when applicable
    scoreLabel?: string;        // Human-readable score/stat (e.g. "58 pts", "$180k", "2 seals")
    team?: string;              // Team / faction / role label (e.g. "Good", "Evil", "Jack")
    won?: boolean;              // True if this player won (1st place, winning team, or coop win)
    resultLabel?: string;       // Short per-player result tag (e.g. "Winner", "Escaped", "Eliminated")
}

/**
 * Returned by a game rule's `getGameResult(mp)` hook when a match has finished.
 * GameObject enriches this with matchId, timestamps, duration, rule/game name,
 * and lobby player identities before saving and propagating to all devices.
 */
export interface GameOutcomeReport {
    mode: GameResultMode;
    players: GameRecordPlayer[];
    outcome?: 'win' | 'loss' | 'draw';
    resultSummary?: string;
    winningTeam?: string;
    teamScore?: number;
    teamScoreMax?: number;
    details?: string;
    /** Optional per-match identifier from the game engine (e.g. gameState.gameId) to distinguish rematches. */
    matchKey?: string | number;
}

/**
 * Network payload propagated from host to all client devices via DXC.
 */
export interface GameRecordPayload {
    matchId: string;
    ruleName: string;
    gameName: string;
    roomId: string;
    startedAt: number;
    endedAt: number;
    durationMs: number;
    mode: GameResultMode;
    players: GameRecordPlayer[];
    outcome?: 'win' | 'loss' | 'draw';
    resultSummary?: string;
    winningTeam?: string;
    teamScore?: number;
    teamScoreMax?: number;
    details?: string;
}

/**
 * Full record stored locally on each device (host and clients).
 */
export interface GameRecord extends GameRecordPayload {
    recordedAt: number;
    selfClientId: string | null;
    wasHost: boolean;
}
