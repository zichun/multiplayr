/**
 * gamestats.ts
 *
 * Lightweight runtime core for recording, ranking, and persisting completed
 * Multiplayr games in IndexedDB (`multiplayr-stats`).
 *
 * Analytics & export/import helpers live in `gamestats.analytics.ts` so
 * `lib.bundle.js` stays compact on host/join pages.
 */

import {
    GameOutcomeReport,
    GameRecord,
    GameRecordPayload,
    GameRecordPlayer
} from '../../common/interfaces';

export const GAME_DISPLAY_NAMES: { [ruleName: string]: string } = {
    rockscissorspaper: 'Rock Scissors Paper',
    theoddone: 'The Odd One',
    coup: 'Coup',
    avalon: 'Avalon',
    decrypto: 'Decrypto',
    minesweeperflags: 'Minesweeper Flags',
    tictactoepoker: 'Tic-Tac-Toe Poker',
    ito: 'Ito',
    catchsketch: 'Catch Sketch',
    durian: 'Durian',
    startups: 'Startups',
    clever: 'Clever',
    ttykm: 'That Time You Killed Me',
    maskmen: 'Maskmen',
    cockroach: 'Cockroach Poker: Royal',
    jaipur: 'Jaipur',
    splendorduel: 'Splendor Duel',
    splendor: 'Splendor',
    catinthebox: 'Cat in the Box',
    schadenfreude: 'Seconds, Please!',
    trio: 'Trio',
    regicide: 'Regicide',
    seasalt: 'Sea Salt & Paper',
    skull: 'Skull',
    courtisans: 'Courtisans',
    magicalathletes: 'Magical Athletes',
    offwiththeirheads: 'Off With Their Heads',
    chinatown: 'Chinatown',
    projectl: 'Project L',
    moonrollers: 'Moonrollers',
    nightzoo: 'Night at the Zoo',
    wingspanpocket: 'Wingspan (Pocket)',
    harmonies: 'Harmonies',
    faraway: 'Faraway',
    quacks: 'Quacks',
    parks: 'Parks',
    jibberjabble: 'Jibber Jabble',
    hooky: 'Hooky',
    critterkitchen: 'Critter Kitchen',
    decorum: 'Décorum',
    hanabi: 'Hanabi',
    whitehall: 'Whitehall Mystery',
    inhumanconditions: 'Inhuman Conditions'
};

export function getGameDisplayName(ruleName: string): string {
    if (!ruleName) return 'Unknown Game';
    const base = ruleName.replace(/-debug$/, '');
    if (GAME_DISPLAY_NAMES[base]) {
        return GAME_DISPLAY_NAMES[base];
    }
    return base.charAt(0).toUpperCase() + base.slice(1);
}

export interface RankablePlayerInput {
    clientId: string;
    score?: number;
    /** Secondary numeric tie-breakers in priority order (higher is better unless `lowerIsBetter` is set). */
    tiebreakers?: number[];
    scoreLabel?: string;
    name?: string;
    team?: string;
    resultLabel?: string;
    won?: boolean;
    /** Explicit forced rank tier (lower number = better rank, e.g. instant-win condition). */
    rankTier?: number;
}

/**
 * Sorts competitive players and assigns standard competition ranks (1, 1, 3 on ties).
 */
export function rankPlayersByScore(
    entries: RankablePlayerInput[],
    options?: { lowerIsBetter?: boolean; scoreUnit?: string }
): GameRecordPlayer[] {
    const dir = options && options.lowerIsBetter ? 1 : -1;

    const compare = (a: RankablePlayerInput, b: RankablePlayerInput): number => {
        if (a.rankTier !== undefined || b.rankTier !== undefined) {
            const ta = a.rankTier !== undefined ? a.rankTier : 999;
            const tb = b.rankTier !== undefined ? b.rankTier : 999;
            if (ta !== tb) return ta - tb;
        }
        const sa = typeof a.score === 'number' ? a.score : (dir === -1 ? -Infinity : Infinity);
        const sb = typeof b.score === 'number' ? b.score : (dir === -1 ? -Infinity : Infinity);
        if (sa !== sb) return (sa - sb) * dir;

        const tba = a.tiebreakers || [];
        const tbb = b.tiebreakers || [];
        const len = Math.max(tba.length, tbb.length);
        for (let i = 0; i < len; i++) {
            const va = i < tba.length ? tba[i] : 0;
            const vb = i < tbb.length ? tbb[i] : 0;
            if (va !== vb) return (va - vb) * dir;
        }
        return 0;
    };

    const sorted = entries.slice().sort(compare);
    const result: GameRecordPlayer[] = [];

    for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        let position = i + 1;
        if (i > 0 && compare(sorted[i - 1], cur) === 0) {
            position = result[i - 1].position;
        }
        const scoreLabel = cur.scoreLabel !== undefined
            ? cur.scoreLabel
            : (typeof cur.score === 'number' && options && options.scoreUnit
                ? `${cur.score} ${options.scoreUnit}`
                : undefined);

        const player: GameRecordPlayer = {
            clientId: cur.clientId,
            position,
            won: cur.won !== undefined ? cur.won : position === 1
        };
        if (cur.name !== undefined) player.name = cur.name;
        if (typeof cur.score === 'number') player.score = cur.score;
        if (scoreLabel !== undefined) player.scoreLabel = scoreLabel;
        if (cur.team !== undefined) player.team = cur.team;
        if (cur.resultLabel !== undefined) player.resultLabel = cur.resultLabel;
        result.push(player);
    }

    return result;
}

export function buildCompetitiveReport(
    entries: RankablePlayerInput[],
    options?: {
        lowerIsBetter?: boolean;
        scoreUnit?: string;
        details?: string;
        resultSummary?: string;
        matchKey?: string | number;
    }
): GameOutcomeReport {
    const players = rankPlayersByScore(entries, options);
    const winners = players.filter((p) => p.position === 1);
    const isDraw = players.length > 1 && winners.length === players.length;

    return {
        mode: 'competitive',
        players,
        outcome: isDraw ? 'draw' : undefined,
        resultSummary: options && options.resultSummary,
        details: options && options.details,
        matchKey: options && options.matchKey
    };
}

export function sortRecordsNewestFirst(records: GameRecord[]): GameRecord[] {
    return records.slice().sort((a, b) =>
        (b.endedAt - a.endedAt) || (b.recordedAt - a.recordedAt) || a.matchId.localeCompare(b.matchId)
    );
}

function cloneRecord(r: GameRecord): GameRecord {
    return {
        ...r,
        players: (r.players || []).map((p) => ({ ...p }))
    };
}

export interface StatsBackend {
    getAll(): Promise<GameRecord[]>;
    get(matchId: string): Promise<GameRecord | null>;
    put(record: GameRecord): Promise<void>;
    delete(matchId: string): Promise<void>;
    clear(): Promise<void>;
}

export class GameStatsStore {
    private backend: StatsBackend;
    private pending: { [matchId: string]: GameRecord } = {};
    private writing: Promise<void> | null = null;

    constructor(backend: StatsBackend) {
        this.backend = backend;
    }

    public async list(): Promise<GameRecord[]> {
        await this.flush();
        return sortRecordsNewestFirst(await this.backend.getAll());
    }

    public async get(matchId: string): Promise<GameRecord | null> {
        await this.flush();
        return this.backend.get(matchId);
    }

    public async record(entry: GameRecord): Promise<void> {
        await this.flush();
        await this.upsert(entry);
    }

    public queue(entry: GameRecord) {
        this.pending[entry.matchId] = cloneRecord(entry);
        if (!this.writing) {
            this.writing = this.drain();
        }
    }

    public flush(): Promise<void> {
        return this.writing || Promise.resolve();
    }

    public async remove(matchId: string): Promise<void> {
        await this.flush();
        delete this.pending[matchId];
        await this.backend.delete(matchId);
    }

    public async clear(): Promise<void> {
        await this.flush();
        this.pending = {};
        await this.backend.clear();
    }

    public async importRecords(
        incoming: GameRecord[]
    ): Promise<{ added: number; updated: number; skipped: number }> {
        await this.flush();
        let added = 0;
        let updated = 0;
        let skipped = 0;

        for (const rec of incoming) {
            if (!rec || !rec.matchId) {
                skipped += 1;
                continue;
            }
            const existing = await this.backend.get(rec.matchId);
            if (!existing) {
                await this.backend.put(cloneRecord(rec));
                added += 1;
            } else if ((rec.endedAt || 0) > (existing.endedAt || 0) ||
                (!existing.selfClientId && rec.selfClientId)) {
                await this.upsert(rec);
                updated += 1;
            } else {
                skipped += 1;
            }
        }

        return { added, updated, skipped };
    }

    private async upsert(entry: GameRecord): Promise<void> {
        const existing = await this.backend.get(entry.matchId);
        const merged: GameRecord = cloneRecord(entry);
        if (existing) {
            if (!merged.selfClientId && existing.selfClientId) {
                merged.selfClientId = existing.selfClientId;
            }
            if (!merged.wasHost && existing.wasHost) {
                merged.wasHost = existing.wasHost;
            }
        }
        await this.backend.put(merged);
    }

    private async drain(): Promise<void> {
        try {
            let ids = Object.keys(this.pending);
            while (ids.length > 0) {
                const next = this.pending[ids[0]];
                delete this.pending[ids[0]];
                try {
                    await this.upsert(next);
                } catch (e) {
                    console.error('Failed to record game statistics', e);
                }
                ids = Object.keys(this.pending);
            }
        } finally {
            this.writing = null;
        }
    }
}

export class MemoryStatsBackend implements StatsBackend {
    private records: { [matchId: string]: GameRecord } = {};

    public async getAll(): Promise<GameRecord[]> {
        return Object.keys(this.records).map((id) => cloneRecord(this.records[id]));
    }

    public async get(matchId: string): Promise<GameRecord | null> {
        return this.records[matchId] ? cloneRecord(this.records[matchId]) : null;
    }

    public async put(record: GameRecord): Promise<void> {
        this.records[record.matchId] = cloneRecord(record);
    }

    public async delete(matchId: string): Promise<void> {
        delete this.records[matchId];
    }

    public async clear(): Promise<void> {
        this.records = {};
    }
}

const STATS_DB_NAME = 'multiplayr-stats';
const STATS_DB_VERSION = 1;
const STATS_STORE_NAME = 'records';

export class IndexedDBStatsBackend implements StatsBackend {
    private db: Promise<IDBDatabase> | null = null;

    public async getAll(): Promise<GameRecord[]> {
        const db = await this.open();
        return idbReq<GameRecord[]>(
            db.transaction(STATS_STORE_NAME, 'readonly').objectStore(STATS_STORE_NAME).getAll()
        );
    }

    public async get(matchId: string): Promise<GameRecord | null> {
        const db = await this.open();
        const res = await idbReq<GameRecord | undefined>(
            db.transaction(STATS_STORE_NAME, 'readonly').objectStore(STATS_STORE_NAME).get(matchId)
        );
        return res || null;
    }

    public async put(record: GameRecord): Promise<void> {
        const db = await this.open();
        const tx = db.transaction(STATS_STORE_NAME, 'readwrite');
        tx.objectStore(STATS_STORE_NAME).put(record);
        await idbTxDone(tx);
    }

    public async delete(matchId: string): Promise<void> {
        const db = await this.open();
        const tx = db.transaction(STATS_STORE_NAME, 'readwrite');
        tx.objectStore(STATS_STORE_NAME).delete(matchId);
        await idbTxDone(tx);
    }

    public async clear(): Promise<void> {
        const db = await this.open();
        const tx = db.transaction(STATS_STORE_NAME, 'readwrite');
        tx.objectStore(STATS_STORE_NAME).clear();
        await idbTxDone(tx);
    }

    private open(): Promise<IDBDatabase> {
        if (!this.db) {
            this.db = new Promise<IDBDatabase>((resolve, reject) => {
                const req = indexedDB.open(STATS_DB_NAME, STATS_DB_VERSION);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(STATS_STORE_NAME)) {
                        const store = db.createObjectStore(STATS_STORE_NAME, { keyPath: 'matchId' });
                        store.createIndex('endedAt', 'endedAt', { unique: false });
                        store.createIndex('ruleName', 'ruleName', { unique: false });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            this.db.catch(() => { this.db = null; });
        }
        return this.db;
    }
}

function idbReq<T>(req: IDBRequest): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
    });
}

function idbTxDone(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

let browserStatsStore: GameStatsStore | null = null;

export function getStatsStore(): GameStatsStore | null {
    if (typeof indexedDB === 'undefined') {
        return null;
    }
    if (!browserStatsStore) {
        browserStatsStore = new GameStatsStore(new IndexedDBStatsBackend());
    }
    return browserStatsStore;
}

export function localizeRecord(
    payload: GameRecordPayload,
    localClientId: string | null,
    wasHost: boolean,
    recordedAt: number = Date.now()
): GameRecord {
    const players = (payload.players || []).map((p) => ({ ...p }));
    const selfPlayer = localClientId
        ? players.find((p) => p.clientId === localClientId) || null
        : null;

    return {
        ...payload,
        players,
        recordedAt,
        selfClientId: selfPlayer ? selfPlayer.clientId : null,
        wasHost
    };
}
