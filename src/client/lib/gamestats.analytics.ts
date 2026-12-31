/**
 * gamestats.analytics.ts
 *
 * Export/import and pure analytics aggregation for the Multiplayr Stats meta page.
 * Kept separate from gamestats.ts so lib.bundle.js stays lean on host/join pages.
 */

import {
    GameRecord,
    GameRecordPlayer,
    GameResultMode
} from '../../common/interfaces';
import {
    getGameDisplayName,
    sortRecordsNewestFirst
} from './gamestats';

export const STATS_FILE_FORMAT = 'multiplayr-stats';
export const STATS_FILE_VERSION = 1;
export const STATS_FILE_EXTENSION = '.mpstats.json';

export function normalizePlayerName(name: string | undefined | null): string {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function ordinal(n: number): string {
    const v = n % 100;
    if (v >= 11 && v <= 13) return n + 'th';
    switch (n % 10) {
        case 1: return n + 'st';
        case 2: return n + 'nd';
        case 3: return n + 'rd';
        default: return n + 'th';
    }
}

export function formatDuration(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return '< 1m';
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) return totalSec + 's';
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hours > 0) {
        return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    }
    return secs > 0 && mins < 10 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function localDateKey(timestamp: number): string {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function localMonthKey(timestamp: number): string {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

function cloneRecord(r: GameRecord): GameRecord {
    return {
        ...r,
        players: (r.players || []).map((p) => ({ ...p }))
    };
}

// ---------------------------------------------------------------------------
// Portable Export / Import (.mpstats.json)
// ---------------------------------------------------------------------------

export interface StatsExportFile {
    format: string;
    version: number;
    exportedAt: number;
    records: GameRecord[];
}

export function createStatsExport(
    records: GameRecord[],
    exportedAt: number = Date.now()
): StatsExportFile {
    return {
        format: STATS_FILE_FORMAT,
        version: STATS_FILE_VERSION,
        exportedAt,
        records: sortRecordsNewestFirst(records).map(cloneRecord)
    };
}

export function parseStatsExport(text: string): GameRecord[] {
    let parsed: any;
    try {
        parsed = JSON.parse(text);
    } catch (e) {
        throw new Error('This file is not a Multiplayr stats export (invalid JSON).');
    }

    if (!parsed || typeof parsed !== 'object' || parsed.format !== STATS_FILE_FORMAT) {
        throw new Error('This file is not a Multiplayr stats export.');
    }
    if (typeof parsed.version !== 'number' || parsed.version > STATS_FILE_VERSION) {
        throw new Error('This stats export was created by a newer version of Multiplayr.');
    }
    if (!Array.isArray(parsed.records)) {
        throw new Error('This stats export is incomplete (missing records).');
    }

    const valid: GameRecord[] = [];
    for (const r of parsed.records) {
        if (!r || typeof r !== 'object') continue;
        if (typeof r.matchId !== 'string' || !r.matchId) continue;
        if (typeof r.ruleName !== 'string' || !r.ruleName) continue;
        if (typeof r.endedAt !== 'number') continue;
        const mode: GameResultMode =
            r.mode === 'cooperative' || r.mode === 'team' ? r.mode : 'competitive';
        valid.push({
            matchId: r.matchId,
            ruleName: r.ruleName,
            gameName: typeof r.gameName === 'string' && r.gameName ? r.gameName : getGameDisplayName(r.ruleName),
            roomId: typeof r.roomId === 'string' ? r.roomId : '',
            startedAt: typeof r.startedAt === 'number' ? r.startedAt : r.endedAt,
            endedAt: r.endedAt,
            durationMs: typeof r.durationMs === 'number' && r.durationMs >= 0 ? r.durationMs : 0,
            mode,
            players: Array.isArray(r.players) ? r.players.map((p: any) => ({ ...p })) : [],
            outcome: r.outcome === 'win' || r.outcome === 'loss' || r.outcome === 'draw' ? r.outcome : undefined,
            resultSummary: typeof r.resultSummary === 'string' ? r.resultSummary : undefined,
            winningTeam: typeof r.winningTeam === 'string' ? r.winningTeam : undefined,
            teamScore: typeof r.teamScore === 'number' ? r.teamScore : undefined,
            teamScoreMax: typeof r.teamScoreMax === 'number' ? r.teamScoreMax : undefined,
            details: typeof r.details === 'string' ? r.details : undefined,
            recordedAt: typeof r.recordedAt === 'number' ? r.recordedAt : r.endedAt,
            selfClientId: typeof r.selfClientId === 'string' ? r.selfClientId : null,
            wasHost: !!r.wasHost
        });
    }
    return valid;
}

export function statsExportFileName(exportedAt: number = Date.now()): string {
    const d = new Date(exportedAt);
    const pad = (n: number) => (n < 10 ? '0' : '') + n;
    const stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
        '-' + pad(d.getHours()) + pad(d.getMinutes());
    return 'multiplayr-stats-' + stamp + STATS_FILE_EXTENSION;
}

// ---------------------------------------------------------------------------
// Analytics & Statistics Aggregation
// ---------------------------------------------------------------------------

export type StatsPerspective = 'me' | 'all' | { playerName: string };
export type StatsDateRange = 'all' | '7d' | '30d' | '90d' | 'year' | { from: number; to: number };

export interface StatsFilter {
    perspective?: StatsPerspective;
    ruleName?: string;
    mode?: 'all' | GameResultMode;
    dateRange?: StatsDateRange;
    search?: string;
    now?: number;
}

export interface PlacementSummary {
    first: number;
    second: number;
    third: number;
    fourthPlus: number;
    byPosition: { [pos: number]: number };
    totalRanked: number;
    avgPosition: number | null;
    winRate: number | null;
    podiumRate: number | null;
}

export interface OutcomeSummary {
    totalWins: number;
    totalLosses: number;
    totalDraws: number;
    decidedGames: number;
    overallWinRate: number | null;
    coopGames: number;
    coopWins: number;
    coopLosses: number;
    coopWinRate: number | null;
    teamGames: number;
    teamWins: number;
    teamLosses: number;
    teamWinRate: number | null;
    currentWinStreak: number;
    bestWinStreak: number;
}

export interface DayActivityBucket {
    dateKey: string;
    count: number;
    durationMs: number;
    games: { ruleName: string; gameName: string; count: number }[];
    records: GameRecord[];
}

export interface MonthActivityBucket {
    monthKey: string;
    label: string;
    count: number;
    durationMs: number;
    uniqueGames: number;
}

export interface WeekdayActivityBucket {
    weekday: number;
    label: string;
    count: number;
    durationMs: number;
}

export interface HourActivityBucket {
    hour: number;
    count: number;
}

export interface GameBreakdown {
    ruleName: string;
    gameName: string;
    mode: GameResultMode;
    plays: number;
    totalDurationMs: number;
    avgDurationMs: number;
    lastPlayedAt: number;
    firstPlayedAt: number;
    first: number;
    second: number;
    third: number;
    fourthPlus: number;
    wins: number;
    losses: number;
    decidedGames: number;
    winRate: number | null;
    avgPosition: number | null;
    bestScore: number | null;
    avgScore: number | null;
}

export interface PlayerLeaderboardEntry {
    name: string;
    normalizedName: string;
    icon?: number;
    accent?: string;
    gamesPlayed: number;
    totalDurationMs: number;
    lastPlayedAt: number;
    competitiveGames: number;
    first: number;
    second: number;
    third: number;
    fourthPlus: number;
    avgPosition: number | null;
    cooperativeGames: number;
    cooperativeWins: number;
    teamGames: number;
    teamWins: number;
    totalWins: number;
    decidedGames: number;
    winRate: number | null;
    favoriteGame: { ruleName: string; gameName: string; plays: number } | null;
    selfGames: number;
}

export interface PlaySessionGroup {
    id: string;
    startedAt: number;
    endedAt: number;
    totalDurationMs: number;
    records: GameRecord[];
}

export interface StatsSummary {
    perspective: StatsPerspective;
    totalDeviceRecords: number;
    selfRecordCount: number;
    overview: {
        totalGames: number;
        uniqueGames: number;
        totalDurationMs: number;
        avgDurationMs: number;
        longestGame: { matchId: string; gameName: string; durationMs: number; endedAt: number } | null;
        shortestGame: { matchId: string; gameName: string; durationMs: number; endedAt: number } | null;
        activeDays: number;
        firstPlayedAt: number | null;
        lastPlayedAt: number | null;
        competitiveGames: number;
        cooperativeGames: number;
        teamGames: number;
    };
    placements: PlacementSummary;
    outcomes: OutcomeSummary;
    byDay: DayActivityBucket[];
    byMonth: MonthActivityBucket[];
    byWeekday: WeekdayActivityBucket[];
    byHour: HourActivityBucket[];
    byGame: GameBreakdown[];
    byPlayer: PlayerLeaderboardEntry[];
    sessions: PlaySessionGroup[];
    records: GameRecord[];
}

export function resolveFocusPlayer(
    record: GameRecord,
    perspective: StatsPerspective
): GameRecordPlayer | null {
    if (perspective === 'all') {
        return null;
    }
    if (perspective === 'me') {
        if (!record.selfClientId) return null;
        return record.players.find((p) => p.clientId === record.selfClientId) || null;
    }
    const target = normalizePlayerName(perspective.playerName);
    if (!target) return null;
    return record.players.find((p) => normalizePlayerName(p.name) === target) || null;
}

function didPlayerWin(record: GameRecord, player: GameRecordPlayer): boolean | null {
    if (typeof player.won === 'boolean') return player.won;
    if (record.mode === 'competitive') {
        if (record.outcome === 'draw') return false;
        if (typeof player.position === 'number') return player.position === 1;
        return null;
    }
    if (record.mode === 'cooperative') {
        if (record.outcome === 'win') return true;
        if (record.outcome === 'loss') return false;
        return null;
    }
    if (record.mode === 'team') {
        if (record.winningTeam && player.team) {
            return player.team.toLowerCase() === record.winningTeam.toLowerCase();
        }
        return null;
    }
    return null;
}

function inDateRange(timestamp: number, range: StatsDateRange | undefined, now: number): boolean {
    if (!range || range === 'all') return true;
    const DAY = 24 * 60 * 60 * 1000;
    if (range === '7d') return timestamp >= now - 7 * DAY;
    if (range === '30d') return timestamp >= now - 30 * DAY;
    if (range === '90d') return timestamp >= now - 90 * DAY;
    if (range === 'year') return timestamp >= now - 365 * DAY;
    return timestamp >= range.from && timestamp <= range.to;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SESSION_GAP_MS = 3 * 60 * 60 * 1000;

export function computeStatsSummary(
    allRecords: GameRecord[],
    filter: StatsFilter = {}
): StatsSummary {
    const now = filter.now !== undefined ? filter.now : Date.now();
    const perspective: StatsPerspective = filter.perspective || 'all';
    const sortedAll = sortRecordsNewestFirst(allRecords);
    const selfRecordCount = sortedAll.filter((r) => r.selfClientId !== null).length;

    const searchQ = (filter.search || '').trim().toLowerCase();

    const filtered = sortedAll.filter((r) => {
        if (filter.ruleName && filter.ruleName !== 'all' && r.ruleName !== filter.ruleName) {
            return false;
        }
        if (filter.mode && filter.mode !== 'all' && r.mode !== filter.mode) {
            return false;
        }
        if (!inDateRange(r.endedAt, filter.dateRange, now)) {
            return false;
        }
        if (perspective !== 'all' && !resolveFocusPlayer(r, perspective)) {
            return false;
        }
        if (searchQ) {
            const hay = [
                r.gameName,
                r.ruleName,
                r.resultSummary || '',
                r.details || '',
                r.winningTeam || '',
                ...r.players.map((p) => p.name || '')
            ].join(' ').toLowerCase();
            if (hay.indexOf(searchQ) === -1) return false;
        }
        return true;
    });

    let totalDurationMs = 0;
    let longestGame: StatsSummary['overview']['longestGame'] = null;
    let shortestGame: StatsSummary['overview']['shortestGame'] = null;
    let competitiveGames = 0;
    let cooperativeGames = 0;
    let teamGames = 0;
    const uniqueGameSet = new Set<string>();
    const dayMap: { [dateKey: string]: DayActivityBucket } = {};
    const monthMap: { [monthKey: string]: { count: number; durationMs: number; games: Set<string> } } = {};
    const weekdays: WeekdayActivityBucket[] = WEEKDAY_LABELS.map((label, weekday) => ({
        weekday, label, count: 0, durationMs: 0
    }));
    const hours: HourActivityBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));

    const byPosition: { [pos: number]: number } = {};
    let first = 0;
    let second = 0;
    let third = 0;
    let fourthPlus = 0;
    let totalRanked = 0;
    let posSum = 0;

    let totalWins = 0;
    let totalLosses = 0;
    let totalDraws = 0;
    let coopGames = 0;
    let coopWins = 0;
    let coopLosses = 0;
    let teamGamesDecided = 0;
    let teamWins = 0;
    let teamLosses = 0;

    const gameAccMap: {
        [ruleName: string]: {
            ruleName: string;
            gameName: string;
            mode: GameResultMode;
            plays: number;
            totalDurationMs: number;
            lastPlayedAt: number;
            firstPlayedAt: number;
            first: number;
            second: number;
            third: number;
            fourthPlus: number;
            posSum: number;
            posCount: number;
            wins: number;
            losses: number;
            bestScore: number | null;
            scoreSum: number;
            scoreCount: number;
        };
    } = {};

    const playerAccMap: {
        [norm: string]: {
            name: string;
            normalizedName: string;
            icon?: number;
            accent?: string;
            gamesPlayed: number;
            totalDurationMs: number;
            lastPlayedAt: number;
            competitiveGames: number;
            first: number;
            second: number;
            third: number;
            fourthPlus: number;
            posSum: number;
            posCount: number;
            cooperativeGames: number;
            cooperativeWins: number;
            teamGames: number;
            teamWins: number;
            totalWins: number;
            decidedGames: number;
            gamePlays: { [ruleName: string]: { gameName: string; plays: number } };
            selfGames: number;
        };
    } = {};

    for (const rec of filtered) {
        const dur = Math.max(0, rec.durationMs || 0);
        totalDurationMs += dur;
        uniqueGameSet.add(rec.ruleName);

        if (rec.mode === 'competitive') competitiveGames += 1;
        else if (rec.mode === 'cooperative') cooperativeGames += 1;
        else if (rec.mode === 'team') teamGames += 1;

        if (dur > 0) {
            if (!longestGame || dur > longestGame.durationMs) {
                longestGame = { matchId: rec.matchId, gameName: rec.gameName, durationMs: dur, endedAt: rec.endedAt };
            }
            if (!shortestGame || dur < shortestGame.durationMs) {
                shortestGame = { matchId: rec.matchId, gameName: rec.gameName, durationMs: dur, endedAt: rec.endedAt };
            }
        }

        const dKey = localDateKey(rec.endedAt);
        if (!dayMap[dKey]) {
            dayMap[dKey] = { dateKey: dKey, count: 0, durationMs: 0, games: [], records: [] };
        }
        dayMap[dKey].count += 1;
        dayMap[dKey].durationMs += dur;
        dayMap[dKey].records.push(rec);
        const existingDayGame = dayMap[dKey].games.find((g) => g.ruleName === rec.ruleName);
        if (existingDayGame) {
            existingDayGame.count += 1;
        } else {
            dayMap[dKey].games.push({ ruleName: rec.ruleName, gameName: rec.gameName, count: 1 });
        }

        const mKey = localMonthKey(rec.endedAt);
        if (!monthMap[mKey]) {
            monthMap[mKey] = { count: 0, durationMs: 0, games: new Set() };
        }
        monthMap[mKey].count += 1;
        monthMap[mKey].durationMs += dur;
        monthMap[mKey].games.add(rec.ruleName);

        const dt = new Date(rec.endedAt);
        weekdays[dt.getDay()].count += 1;
        weekdays[dt.getDay()].durationMs += dur;
        hours[dt.getHours()].count += 1;

        if (!gameAccMap[rec.ruleName]) {
            gameAccMap[rec.ruleName] = {
                ruleName: rec.ruleName,
                gameName: rec.gameName,
                mode: rec.mode,
                plays: 0,
                totalDurationMs: 0,
                lastPlayedAt: rec.endedAt,
                firstPlayedAt: rec.endedAt,
                first: 0,
                second: 0,
                third: 0,
                fourthPlus: 0,
                posSum: 0,
                posCount: 0,
                wins: 0,
                losses: 0,
                bestScore: null,
                scoreSum: 0,
                scoreCount: 0
            };
        }
        const gAcc = gameAccMap[rec.ruleName];
        gAcc.plays += 1;
        gAcc.totalDurationMs += dur;
        if (rec.endedAt > gAcc.lastPlayedAt) gAcc.lastPlayedAt = rec.endedAt;
        if (rec.endedAt < gAcc.firstPlayedAt) gAcc.firstPlayedAt = rec.endedAt;

        const focus = resolveFocusPlayer(rec, perspective);
        if (focus) {
            if (rec.mode === 'competitive' && typeof focus.position === 'number' && focus.position >= 1) {
                const pos = focus.position;
                byPosition[pos] = (byPosition[pos] || 0) + 1;
                totalRanked += 1;
                posSum += pos;
                gAcc.posSum += pos;
                gAcc.posCount += 1;

                if (pos === 1) { first += 1; gAcc.first += 1; }
                else if (pos === 2) { second += 1; gAcc.second += 1; }
                else if (pos === 3) { third += 1; gAcc.third += 1; }
                else { fourthPlus += 1; gAcc.fourthPlus += 1; }
            }

            if (typeof focus.score === 'number') {
                gAcc.scoreSum += focus.score;
                gAcc.scoreCount += 1;
                if (gAcc.bestScore === null || focus.score > gAcc.bestScore) {
                    gAcc.bestScore = focus.score;
                }
            }

            const won = didPlayerWin(rec, focus);
            if (rec.outcome === 'draw') {
                totalDraws += 1;
            } else if (won === true) {
                totalWins += 1;
                gAcc.wins += 1;
            } else if (won === false) {
                totalLosses += 1;
                gAcc.losses += 1;
            }

            if (rec.mode === 'cooperative') {
                coopGames += 1;
                if (won === true) coopWins += 1;
                else if (won === false) coopLosses += 1;
            } else if (rec.mode === 'team') {
                teamGamesDecided += 1;
                if (won === true) teamWins += 1;
                else if (won === false) teamLosses += 1;
            }
        } else if (perspective === 'all') {
            if (rec.mode === 'cooperative') {
                coopGames += 1;
                if (rec.outcome === 'win') {
                    coopWins += 1;
                    gAcc.wins += 1;
                } else if (rec.outcome === 'loss') {
                    coopLosses += 1;
                    gAcc.losses += 1;
                }
                if (typeof rec.teamScore === 'number') {
                    gAcc.scoreSum += rec.teamScore;
                    gAcc.scoreCount += 1;
                    if (gAcc.bestScore === null || rec.teamScore > gAcc.bestScore) {
                        gAcc.bestScore = rec.teamScore;
                    }
                }
            } else {
                for (const p of rec.players) {
                    if (typeof p.score === 'number') {
                        gAcc.scoreSum += p.score;
                        gAcc.scoreCount += 1;
                        if (gAcc.bestScore === null || p.score > gAcc.bestScore) {
                            gAcc.bestScore = p.score;
                        }
                    }
                }
            }
        }

        const seenNormInMatch = new Set<string>();
        for (const p of rec.players) {
            const rawName = (p.name && String(p.name).trim()) || 'Unknown';
            const norm = normalizePlayerName(rawName);
            if (!norm || seenNormInMatch.has(norm)) continue;
            seenNormInMatch.add(norm);

            if (!playerAccMap[norm]) {
                playerAccMap[norm] = {
                    name: rawName,
                    normalizedName: norm,
                    icon: p.icon,
                    accent: p.accent,
                    gamesPlayed: 0,
                    totalDurationMs: 0,
                    lastPlayedAt: rec.endedAt,
                    competitiveGames: 0,
                    first: 0,
                    second: 0,
                    third: 0,
                    fourthPlus: 0,
                    posSum: 0,
                    posCount: 0,
                    cooperativeGames: 0,
                    cooperativeWins: 0,
                    teamGames: 0,
                    teamWins: 0,
                    totalWins: 0,
                    decidedGames: 0,
                    gamePlays: {},
                    selfGames: 0
                };
            }
            const pAcc = playerAccMap[norm];
            if (rec.endedAt >= pAcc.lastPlayedAt) {
                pAcc.lastPlayedAt = rec.endedAt;
                pAcc.name = rawName;
                if (p.icon !== undefined) pAcc.icon = p.icon;
                if (p.accent) pAcc.accent = p.accent;
            }
            pAcc.gamesPlayed += 1;
            pAcc.totalDurationMs += dur;
            if (rec.selfClientId && p.clientId === rec.selfClientId) {
                pAcc.selfGames += 1;
            }
            if (!pAcc.gamePlays[rec.ruleName]) {
                pAcc.gamePlays[rec.ruleName] = { gameName: rec.gameName, plays: 0 };
            }
            pAcc.gamePlays[rec.ruleName].plays += 1;

            if (rec.mode === 'competitive') {
                pAcc.competitiveGames += 1;
                if (typeof p.position === 'number' && p.position >= 1) {
                    pAcc.posSum += p.position;
                    pAcc.posCount += 1;
                    if (p.position === 1) pAcc.first += 1;
                    else if (p.position === 2) pAcc.second += 1;
                    else if (p.position === 3) pAcc.third += 1;
                    else pAcc.fourthPlus += 1;
                }
            } else if (rec.mode === 'cooperative') {
                pAcc.cooperativeGames += 1;
            } else if (rec.mode === 'team') {
                pAcc.teamGames += 1;
            }

            const won = didPlayerWin(rec, p);
            if (won !== null && rec.outcome !== 'draw') {
                pAcc.decidedGames += 1;
                if (won) {
                    pAcc.totalWins += 1;
                    if (rec.mode === 'cooperative') pAcc.cooperativeWins += 1;
                    if (rec.mode === 'team') pAcc.teamWins += 1;
                }
            }
        }
    }

    let currentWinStreak = 0;
    let bestWinStreak = 0;
    if (perspective !== 'all') {
        const chronological = filtered.slice().reverse();
        let running = 0;
        for (const rec of chronological) {
            const focus = resolveFocusPlayer(rec, perspective);
            if (!focus) continue;
            const won = didPlayerWin(rec, focus);
            if (won === true) {
                running += 1;
                if (running > bestWinStreak) bestWinStreak = running;
            } else if (won === false) {
                running = 0;
            }
        }
        currentWinStreak = running;
    }

    const byDay = Object.keys(dayMap).sort().map((k) => dayMap[k]);

    const byMonth: MonthActivityBucket[] = Object.keys(monthMap)
        .sort()
        .map((mKey) => {
            const [yStr, mStr] = mKey.split('-');
            const mIdx = parseInt(mStr, 10) - 1;
            const label = (MONTH_SHORT[mIdx] || mStr) + ' ' + yStr;
            const entry = monthMap[mKey];
            return {
                monthKey: mKey,
                label,
                count: entry.count,
                durationMs: entry.durationMs,
                uniqueGames: entry.games.size
            };
        });

    const byGame: GameBreakdown[] = Object.keys(gameAccMap)
        .map((k) => {
            const g = gameAccMap[k];
            const decided = g.wins + g.losses;
            return {
                ruleName: g.ruleName,
                gameName: g.gameName,
                mode: g.mode,
                plays: g.plays,
                totalDurationMs: g.totalDurationMs,
                avgDurationMs: g.plays > 0 ? Math.round(g.totalDurationMs / g.plays) : 0,
                lastPlayedAt: g.lastPlayedAt,
                firstPlayedAt: g.firstPlayedAt,
                first: g.first,
                second: g.second,
                third: g.third,
                fourthPlus: g.fourthPlus,
                wins: g.wins,
                losses: g.losses,
                decidedGames: decided,
                winRate: decided > 0 ? g.wins / decided : null,
                avgPosition: g.posCount > 0 ? g.posSum / g.posCount : null,
                bestScore: g.bestScore,
                avgScore: g.scoreCount > 0 ? g.scoreSum / g.scoreCount : null
            };
        })
        .sort((a, b) => (b.plays - a.plays) || (b.lastPlayedAt - a.lastPlayedAt));

    const byPlayer: PlayerLeaderboardEntry[] = Object.keys(playerAccMap)
        .map((k) => {
            const p = playerAccMap[k];
            let favoriteGame: PlayerLeaderboardEntry['favoriteGame'] = null;
            for (const ruleName of Object.keys(p.gamePlays)) {
                const gp = p.gamePlays[ruleName];
                if (!favoriteGame || gp.plays > favoriteGame.plays) {
                    favoriteGame = { ruleName, gameName: gp.gameName, plays: gp.plays };
                }
            }
            return {
                name: p.name,
                normalizedName: p.normalizedName,
                icon: p.icon,
                accent: p.accent,
                gamesPlayed: p.gamesPlayed,
                totalDurationMs: p.totalDurationMs,
                lastPlayedAt: p.lastPlayedAt,
                competitiveGames: p.competitiveGames,
                first: p.first,
                second: p.second,
                third: p.third,
                fourthPlus: p.fourthPlus,
                avgPosition: p.posCount > 0 ? p.posSum / p.posCount : null,
                cooperativeGames: p.cooperativeGames,
                cooperativeWins: p.cooperativeWins,
                teamGames: p.teamGames,
                teamWins: p.teamWins,
                totalWins: p.totalWins,
                decidedGames: p.decidedGames,
                winRate: p.decidedGames > 0 ? p.totalWins / p.decidedGames : null,
                favoriteGame,
                selfGames: p.selfGames
            };
        })
        .sort((a, b) => (b.totalWins - a.totalWins) || (b.gamesPlayed - a.gamesPlayed) || a.name.localeCompare(b.name));

    const sessions: PlaySessionGroup[] = [];
    const asc = filtered.slice().reverse();
    let curSession: PlaySessionGroup | null = null;
    for (const rec of asc) {
        const recStart = rec.startedAt || rec.endedAt;
        if (!curSession || (recStart - curSession.endedAt) > SESSION_GAP_MS) {
            curSession = {
                id: 'session-' + recStart + '-' + sessions.length,
                startedAt: recStart,
                endedAt: rec.endedAt,
                totalDurationMs: Math.max(0, rec.durationMs || 0),
                records: [rec]
            };
            sessions.push(curSession);
        } else {
            curSession.endedAt = Math.max(curSession.endedAt, rec.endedAt);
            curSession.totalDurationMs += Math.max(0, rec.durationMs || 0);
            curSession.records.push(rec);
        }
    }
    sessions.reverse();
    sessions.forEach((s) => s.records.reverse());

    const decidedGames = totalWins + totalLosses;

    return {
        perspective,
        totalDeviceRecords: sortedAll.length,
        selfRecordCount,
        overview: {
            totalGames: filtered.length,
            uniqueGames: uniqueGameSet.size,
            totalDurationMs,
            avgDurationMs: filtered.length > 0 ? Math.round(totalDurationMs / filtered.length) : 0,
            longestGame,
            shortestGame,
            activeDays: byDay.length,
            firstPlayedAt: filtered.length > 0 ? filtered[filtered.length - 1].endedAt : null,
            lastPlayedAt: filtered.length > 0 ? filtered[0].endedAt : null,
            competitiveGames,
            cooperativeGames,
            teamGames
        },
        placements: {
            first,
            second,
            third,
            fourthPlus,
            byPosition,
            totalRanked,
            avgPosition: totalRanked > 0 ? posSum / totalRanked : null,
            winRate: totalRanked > 0 ? first / totalRanked : null,
            podiumRate: totalRanked > 0 ? (first + second + third) / totalRanked : null
        },
        outcomes: {
            totalWins,
            totalLosses,
            totalDraws,
            decidedGames,
            overallWinRate: decidedGames > 0 ? totalWins / decidedGames : null,
            coopGames,
            coopWins,
            coopLosses,
            coopWinRate: (coopWins + coopLosses) > 0 ? coopWins / (coopWins + coopLosses) : null,
            teamGames: teamGamesDecided,
            teamWins,
            teamLosses,
            teamWinRate: (teamWins + teamLosses) > 0 ? teamWins / (teamWins + teamLosses) : null,
            currentWinStreak,
            bestWinStreak
        },
        byDay,
        byMonth,
        byWeekday: weekdays,
        byHour: hours,
        byGame,
        byPlayer,
        sessions,
        records: filtered
    };
}
