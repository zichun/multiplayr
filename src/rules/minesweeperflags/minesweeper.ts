import { shuffle } from '../../common/utils';

export enum BoardEl {
    Empty = 0,
    Empty_1,
    Empty_2,
    Empty_3,
    Empty_4,
    Empty_5,
    Empty_6,
    Empty_7,
    Empty_8,
    Empty_9,
    Mine,
    Unknown
}

export enum MinesweeperFlagsGameStatus {
    Playing,
    Gameover
}

export enum BoardPreset {
    Compact = 'compact',
    Classic = 'classic',
    Grand = 'grand'
}

export interface BoardPresetSpec {
    id: BoardPreset;
    name: string;
    width: number;
    height: number;
    mines: number;
    blurb: string;
}

export const BOARD_PRESETS: Record<BoardPreset, BoardPresetSpec> = {
    [BoardPreset.Compact]: {
        id: BoardPreset.Compact,
        name: 'Compact',
        width: 10,
        height: 10,
        mines: 21,
        blurb: '10×10 · 21 mines · First to 11 · Big tiles'
    },
    [BoardPreset.Classic]: {
        id: BoardPreset.Classic,
        name: 'Classic',
        width: 16,
        height: 16,
        mines: 51,
        blurb: '16×16 · 51 mines · First to 26 · Standard duel'
    },
    [BoardPreset.Grand]: {
        id: BoardPreset.Grand,
        name: 'Grand',
        width: 16,
        height: 20,
        mines: 71,
        blurb: '16×20 · 71 mines · First to 36 · Tall marathon'
    }
};

export interface VisibleCell {
    el: BoardEl;
    /** 0 or 1 for who revealed this tile; -1 if unrevealed or unfound mine at game over. */
    r: number;
}

export interface MoveRecord {
    id: number;
    seq: number;
    playerIndex: number;
    playerId: string;
    type: 'move' | 'bomb';
    row: number;
    col: number;
    hitMine: boolean;
    minesFound: number;
    cellsOpened: number;
    cascade: boolean;
    blindHit: boolean;
    streak: number;
    gameOver: boolean;
    scores: [number, number];
    affectedCells: [number, number][];
}

export interface PlayerMatchStats {
    flagsFound: number;
    movesMade: number;
    safeTaps: number;
    turnsTaken: number;
    currentStreak: number;
    bestStreak: number;
    cellsOpened: number;
    cascades: number;
    blindHits: number;
    bombUsed: boolean;
    bombMinesFound: number;
}

export interface ScorePoint {
    seq: number;
    s0: number;
    s1: number;
    playerIndex: number;
}

export interface MinesweeperViewState {
    gameId: string;
    seq: number;
    preset: BoardPreset;
    bombEnabled: boolean;
    status: MinesweeperFlagsGameStatus;
    width: number;
    height: number;
    mines: number;
    targetScore: number;
    playerIds: [string, string];
    myIndex: number;
    turn: number;
    currentPlayerId: string | null;
    winner: number;
    winnerId: string | null;
    scores: [number, number];
    bombsLeft: [number, number];
    canUseBomb: boolean;
    lastMoves: ([number, number] | null)[];
    lastMove: MoveRecord | null;
    moveLog: MoveRecord[];
    stats: [PlayerMatchStats, PlayerMatchStats];
    scoreHistory: ScorePoint[];
    leadChanges: number;
    startedAt: number;
    endedAt: number | null;
    board: VisibleCell[][];
    /** Only populated when status === Gameover. */
    unfoundMines: [number, number][];
}

export interface GameStateOptions {
    playerIds?: [string, string];
    preset?: BoardPreset;
    bombEnabled?: boolean;
    startingTurn?: number;
    gameId?: string;
}

function emptyStats(): PlayerMatchStats {
    return {
        flagsFound: 0,
        movesMade: 0,
        safeTaps: 0,
        turnsTaken: 0,
        currentStreak: 0,
        bestStreak: 0,
        cellsOpened: 0,
        cascades: 0,
        blindHits: 0,
        bombUsed: false,
        bombMinesFound: 0
    };
}

function cloneStats(s?: Partial<PlayerMatchStats>): PlayerMatchStats {
    const base = emptyStats();
    return s ? { ...base, ...s } : base;
}

function cloneMove(m: MoveRecord): MoveRecord {
    return {
        ...m,
        scores: [m.scores[0], m.scores[1]],
        affectedCells: (m.affectedCells || []).map(([r, c]) => [r, c] as [number, number])
    };
}

function makeGameId(): string {
    return `mf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function cellCoord(row: number, col: number): string {
    const colLabel = String.fromCharCode(65 + (col % 26));
    return `${colLabel}${row + 1}`;
}

export function computeSafeAssist(board: VisibleCell[][]): boolean[][] {
    const rows = board.length;
    const cols = rows > 0 ? board[0].length : 0;
    const safe = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));

    for (let r = 0; r < rows; ++r) {
        for (let c = 0; c < cols; ++c) {
            const el = board[r][c].el;
            if (el < BoardEl.Empty_1 || el > BoardEl.Empty_8) continue;
            let minesFound = 0;
            for (let dr = -1; dr <= 1; ++dr) {
                for (let dc = -1; dc <= 1; ++dc) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                    if (board[nr][nc].el === BoardEl.Mine) {
                        minesFound += 1;
                    }
                }
            }
            if (minesFound === (el as number)) {
                for (let dr = -1; dr <= 1; ++dr) {
                    for (let dc = -1; dc <= 1; ++dc) {
                        const nr = r + dr;
                        const nc = c + dc;
                        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                        if (board[nr][nc].el === BoardEl.Unknown) {
                            safe[nr][nc] = true;
                        }
                    }
                }
            }
        }
    }

    return safe;
}

export class MinesweeperFlagsGameState {
    private board: MinesweeperBoard;
    private turn: number;
    private score: number[];
    private status: MinesweeperFlagsGameStatus;
    public revealed: number[][];
    private last_moves: ([number, number] | null)[];
    private bombs_left: number[];
    private playerIds: [string, string];
    private preset: BoardPreset;
    private bombEnabled: boolean;
    private gameId: string;
    private seq: number;
    private lastMove: MoveRecord | null;
    private moveLog: MoveRecord[];
    private stats: [PlayerMatchStats, PlayerMatchStats];
    private scoreHistory: ScorePoint[];
    private leadChanges: number;
    private lastLeader: number;
    private startedAt: number;
    private endedAt: number | null;
    private turnStarted: boolean;

    constructor(board: MinesweeperBoard, options?: GameStateOptions) {
        this.board = board;
        this.playerIds = options && options.playerIds ? [options.playerIds[0], options.playerIds[1]] : ['p0', 'p1'];
        this.preset = (options && options.preset) || MinesweeperFlagsGameState.inferPreset(board);
        this.bombEnabled = !!(options && options.bombEnabled);
        this.new_game(options);
    }

    private static inferPreset(board: MinesweeperBoard): BoardPreset {
        const w = board.get_width();
        const h = board.get_height();
        const m = board.get_mines();
        if (w === 10 && h === 10 && m === 21) return BoardPreset.Compact;
        if (w === 16 && h === 20 && m === 71) return BoardPreset.Grand;
        return BoardPreset.Classic;
    }

    static from_object(obj: any): MinesweeperFlagsGameState {
        const board = MinesweeperBoard.from_object(obj.board);
        const state = new MinesweeperFlagsGameState(board, {
            playerIds: Array.isArray(obj.playerIds) && obj.playerIds.length === 2
                ? [obj.playerIds[0], obj.playerIds[1]]
                : ['p0', 'p1'],
            preset: obj.preset,
            bombEnabled: !!obj.bombEnabled,
            gameId: obj.gameId
        });

        state.turn = typeof obj.turn === 'number' ? obj.turn : 0;
        state.score = Array.isArray(obj.score) ? [obj.score[0] || 0, obj.score[1] || 0] : [0, 0];
        state.status = typeof obj.status === 'number' ? obj.status : MinesweeperFlagsGameStatus.Playing;
        state.revealed = obj.revealed || state.revealed;
        state.last_moves = Array.isArray(obj.last_moves) ? obj.last_moves : [null, null];
        state.bombs_left = Array.isArray(obj.bombs_left)
            ? [obj.bombs_left[0] ?? 0, obj.bombs_left[1] ?? 0]
            : (state.bombEnabled ? [1, 1] : [0, 0]);
        state.seq = typeof obj.seq === 'number' ? obj.seq : 0;
        state.lastMove = obj.lastMove ? cloneMove(obj.lastMove) : null;
        state.moveLog = Array.isArray(obj.moveLog) ? obj.moveLog.map(cloneMove) : [];
        state.stats = Array.isArray(obj.stats) && obj.stats.length === 2
            ? [cloneStats(obj.stats[0]), cloneStats(obj.stats[1])]
            : [
                { ...emptyStats(), flagsFound: state.score[0] },
                { ...emptyStats(), flagsFound: state.score[1] }
            ];
        state.scoreHistory = Array.isArray(obj.scoreHistory)
            ? obj.scoreHistory.map((p: ScorePoint) => ({ ...p }))
            : [{ seq: 0, s0: 0, s1: 0, playerIndex: -1 }];
        state.leadChanges = typeof obj.leadChanges === 'number' ? obj.leadChanges : 0;
        state.lastLeader = typeof obj.lastLeader === 'number' ? obj.lastLeader : -1;
        state.startedAt = typeof obj.startedAt === 'number' ? obj.startedAt : Date.now();
        state.endedAt = typeof obj.endedAt === 'number' ? obj.endedAt : null;
        state.turnStarted = typeof obj.turnStarted === 'boolean' ? obj.turnStarted : false;

        return state;
    }

    public get_mines(): number {
        return this.board.get_mines();
    }

    public get_target_score(): number {
        return Math.floor(this.board.get_mines() / 2) + 1;
    }

    public get_height(): number {
        return this.board.get_height();
    }

    public get_width(): number {
        return this.board.get_width();
    }

    public get_turn(): number {
        return this.turn;
    }

    public get_status(): MinesweeperFlagsGameStatus {
        return this.status;
    }

    public get_score(player: number): number {
        return this.score[player];
    }

    public get_last_moves(): ([number, number] | null)[] {
        return this.last_moves.map(m => (m ? [m[0], m[1]] as [number, number] : null));
    }

    public get_bombs_left(player: number): number {
        return this.bombs_left[player] || 0;
    }

    public can_use_bomb(player: number): boolean {
        return this.bombEnabled &&
            this.status === MinesweeperFlagsGameStatus.Playing &&
            this.turn === player &&
            this.bombs_left[player] > 0 &&
            this.score[player] < this.score[1 - player];
    }

    public get_player_ids(): [string, string] {
        return [this.playerIds[0], this.playerIds[1]];
    }

    public get_game_id(): string {
        return this.gameId;
    }

    public get_preset(): BoardPreset {
        return this.preset;
    }

    public is_bomb_enabled(): boolean {
        return this.bombEnabled;
    }

    public get_winner_index(): number {
        return this.status === MinesweeperFlagsGameStatus.Gameover ? this.turn : -1;
    }

    public get_winner_id(): string | null {
        const idx = this.get_winner_index();
        return idx >= 0 ? this.playerIds[idx] : null;
    }

    public get_stats(): [PlayerMatchStats, PlayerMatchStats] {
        return [cloneStats(this.stats[0]), cloneStats(this.stats[1])];
    }

    public get_last_move(): MoveRecord | null {
        return this.lastMove ? cloneMove(this.lastMove) : null;
    }

    public get_lead_changes(): number {
        return this.leadChanges;
    }

    public is_revealed(r: number, c: number): number {
        return this.revealed[r][c];
    }

    public get_board(r: number, c: number): BoardEl {
        return this.board.get_board(r, c);
    }

    public new_game(options?: GameStateOptions) {
        if (this.board.get_mines() % 2 !== 1) {
            throw new Error("Cannot create a game that has even number of mines");
        }

        this.status = MinesweeperFlagsGameStatus.Playing;
        this.turn = options && typeof options.startingTurn === 'number'
            ? (options.startingTurn === 1 ? 1 : 0)
            : Math.round(Math.random());
        this.score = [0, 0];
        this.last_moves = [null, null];
        this.bombs_left = this.bombEnabled ? [1, 1] : [0, 0];
        this.gameId = (options && options.gameId) || makeGameId();
        this.seq = 0;
        this.lastMove = null;
        this.moveLog = [];
        this.stats = [emptyStats(), emptyStats()];
        this.scoreHistory = [{ seq: 0, s0: 0, s1: 0, playerIndex: -1 }];
        this.leadChanges = 0;
        this.lastLeader = -1;
        this.startedAt = Date.now();
        this.endedAt = null;
        this.turnStarted = false;

        const rows = this.board.get_height();
        const cols = this.board.get_width();

        this.revealed = new Array(rows);
        for (let i = 0; i < rows; ++i) {
            this.revealed[i] = new Array(cols);
            for (let j = 0; j < cols; ++j) {
                this.revealed[i][j] = 0;
            }
        }
    }

    private isBlindCell(row: number, col: number): boolean {
        const rows = this.board.get_height();
        const cols = this.board.get_width();
        for (let dr = -1; dr <= 1; ++dr) {
            for (let dc = -1; dc <= 1; ++dc) {
                if (dr === 0 && dc === 0) continue;
                const nr = row + dr;
                const nc = col + dc;
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                if (this.revealed[nr][nc] !== 0) {
                    const el = this.board.get_board(nr, nc);
                    if (el >= BoardEl.Empty_1 && el <= BoardEl.Empty_8) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private updateLeadTracking() {
        const newLeader = this.score[0] > this.score[1] ? 0 : (this.score[1] > this.score[0] ? 1 : -1);
        if (newLeader !== -1) {
            if (this.lastLeader !== -1 && newLeader !== this.lastLeader) {
                this.leadChanges += 1;
            }
            this.lastLeader = newLeader;
        }
    }

    public bomb(row: number, col: number) {
        const rows = this.board.get_height();
        const cols = this.board.get_width();

        if (this.status === MinesweeperFlagsGameStatus.Gameover) {
            throw new Error("Game is over");
        } else if (!this.bombEnabled) {
            throw new Error("Radar bomb is not enabled in this match");
        } else if (row < 0 || row >= rows ||
            col < 0 || col >= cols) {
            throw new Error("Invalid row/col");
        } else if (this.bombs_left[this.turn] <= 0) {
            throw new Error("No bombs left to use");
        } else if (this.score[this.turn] >= this.score[1 - this.turn]) {
            throw new Error("Cannot use bomb now");
        } else if (this.revealed[row][col] !== 0) {
            throw new Error("Cannot use bomb on revealed tile");
        }

        const actor = this.turn;
        const pStats = this.stats[actor];
        if (!this.turnStarted) {
            pStats.turnsTaken += 1;
            this.turnStarted = true;
        }

        const min_row = Math.max(0, row - 2);
        const max_row = Math.min(rows - 1, row + 2);
        const min_col = Math.max(0, col - 2);
        const max_col = Math.min(cols - 1, col + 2);

        let minesFound = 0;
        let cellsOpened = 0;
        let cascade = false;
        const affected: [number, number][] = [];

        for (let r = min_row; r <= max_row; ++r) {
            for (let c = min_col; c <= max_col; ++c) {
                if (this.revealed[r][c] === 0) {
                    if (this.board.get_board(r, c) === BoardEl.Mine) {
                        this.revealed[r][c] = actor + 1;
                        this.score[actor] += 1;
                        minesFound += 1;
                        affected.push([r, c]);
                    } else {
                        const opened: [number, number][] = [];
                        if (this.board.get_board(r, c) === BoardEl.Empty) {
                            cascade = true;
                        }
                        this.floodfill_open(r, c, opened);
                        cellsOpened += opened.length;
                        opened.forEach(pt => affected.push(pt));
                    }
                }
            }
        }

        this.bombs_left[actor] -= 1;
        this.last_moves[actor] = [row, col];

        pStats.movesMade += 1;
        pStats.flagsFound = this.score[actor];
        pStats.cellsOpened += cellsOpened;
        pStats.bombUsed = true;
        pStats.bombMinesFound = minesFound;
        if (cascade) {
            pStats.cascades += 1;
        }
        if (minesFound > 0) {
            pStats.currentStreak += minesFound;
            if (pStats.currentStreak > pStats.bestStreak) {
                pStats.bestStreak = pStats.currentStreak;
            }
            this.updateLeadTracking();
        }

        const isOver = this.score[actor] * 2 > this.board.get_mines();
        if (isOver) {
            this.status = MinesweeperFlagsGameStatus.Gameover;
            this.endedAt = Date.now();
        } else {
            pStats.currentStreak = 0;
            this.turn = 1 - actor;
            this.turnStarted = false;
        }

        this.seq += 1;
        const record: MoveRecord = {
            id: this.seq,
            seq: this.seq,
            playerIndex: actor,
            playerId: this.playerIds[actor],
            type: 'bomb',
            row,
            col,
            hitMine: minesFound > 0,
            minesFound,
            cellsOpened,
            cascade,
            blindHit: false,
            streak: pStats.currentStreak,
            gameOver: isOver,
            scores: [this.score[0], this.score[1]],
            affectedCells: affected
        };
        this.lastMove = record;
        this.moveLog.push(record);
        this.scoreHistory.push({ seq: this.seq, s0: this.score[0], s1: this.score[1], playerIndex: actor });
    }

    private floodfill_open(r: number, c: number, opened?: [number, number][]) {
        const rows = this.board.get_height();
        const cols = this.board.get_width();

        if (r < 0 || r >= rows || c < 0 || c >= cols ||
            this.board.get_board(r, c) === BoardEl.Mine ||
            this.revealed[r][c]) {
            return;
        }
        this.revealed[r][c] = this.turn + 1;
        if (opened) {
            opened.push([r, c]);
        }

        if (this.board.get_board(r, c) === BoardEl.Empty) {
            for (let dr = -1; dr <= 1; ++dr) {
                for (let dc = -1; dc <= 1; ++dc) {
                    if (dr === 0 && dc === 0) continue;
                    this.floodfill_open(r + dr, c + dc, opened);
                }
            }
        }
    }

    public move(row: number, col: number): boolean {
        const rows = this.board.get_height();
        const cols = this.board.get_width();

        if (this.status === MinesweeperFlagsGameStatus.Gameover) {
            throw new Error("Game is over");
        } else if (row < 0 || row >= rows ||
            col < 0 || col >= cols) {
            throw new Error("Invalid row/col");
        } else if (this.revealed[row][col]) {
            throw new Error("Cannot make a move on revealed tile");
        }

        const actor = this.turn;
        const pStats = this.stats[actor];
        if (!this.turnStarted) {
            pStats.turnsTaken += 1;
            this.turnStarted = true;
        }

        const blind = this.isBlindCell(row, col);
        this.last_moves[actor] = [row, col];
        pStats.movesMade += 1;

        if (this.board.get_board(row, col) === BoardEl.Mine) {
            this.revealed[row][col] = actor + 1;
            this.score[actor] += 1;
            pStats.flagsFound = this.score[actor];
            pStats.currentStreak += 1;
            if (pStats.currentStreak > pStats.bestStreak) {
                pStats.bestStreak = pStats.currentStreak;
            }
            if (blind) {
                pStats.blindHits += 1;
            }
            this.updateLeadTracking();

            const isOver = this.score[actor] * 2 > this.board.get_mines();
            if (isOver) {
                this.status = MinesweeperFlagsGameStatus.Gameover;
                this.endedAt = Date.now();
            }

            this.seq += 1;
            const record: MoveRecord = {
                id: this.seq,
                seq: this.seq,
                playerIndex: actor,
                playerId: this.playerIds[actor],
                type: 'move',
                row,
                col,
                hitMine: true,
                minesFound: 1,
                cellsOpened: 0,
                cascade: false,
                blindHit: blind,
                streak: pStats.currentStreak,
                gameOver: isOver,
                scores: [this.score[0], this.score[1]],
                affectedCells: [[row, col]]
            };
            this.lastMove = record;
            this.moveLog.push(record);
            this.scoreHistory.push({ seq: this.seq, s0: this.score[0], s1: this.score[1], playerIndex: actor });

            return true;
        }

        const opened: [number, number][] = [];
        const isCascade = this.board.get_board(row, col) === BoardEl.Empty;
        this.floodfill_open(row, col, opened);

        pStats.safeTaps += 1;
        pStats.cellsOpened += opened.length;
        if (isCascade) {
            pStats.cascades += 1;
        }
        pStats.currentStreak = 0;

        this.turn = 1 - actor;
        this.turnStarted = false;

        this.seq += 1;
        const record: MoveRecord = {
            id: this.seq,
            seq: this.seq,
            playerIndex: actor,
            playerId: this.playerIds[actor],
            type: 'move',
            row,
            col,
            hitMine: false,
            minesFound: 0,
            cellsOpened: opened.length,
            cascade: isCascade,
            blindHit: false,
            streak: 0,
            gameOver: false,
            scores: [this.score[0], this.score[1]],
            affectedCells: opened
        };
        this.lastMove = record;
        this.moveLog.push(record);
        this.scoreHistory.push({ seq: this.seq, s0: this.score[0], s1: this.score[1], playerIndex: actor });

        return false;
    }

    /**
     * Build a fresh, copied view projection for a client.
     * During play, unrevealed tiles are strictly masked as BoardEl.Unknown.
     * At Gameover, remaining unfound mines are also exposed in `unfoundMines`.
     */
    public view_for(clientId: string): MinesweeperViewState {
        const rows = this.board.get_height();
        const cols = this.board.get_width();
        const isOver = this.status === MinesweeperFlagsGameStatus.Gameover;
        const visibleBoard: VisibleCell[][] = new Array(rows);
        const unfoundMines: [number, number][] = [];

        for (let r = 0; r < rows; ++r) {
            visibleBoard[r] = new Array(cols);
            for (let c = 0; c < cols; ++c) {
                const reveal = this.revealed[r][c];
                if (reveal === 0) {
                    const actual = this.board.get_board(r, c);
                    if (isOver && actual === BoardEl.Mine) {
                        unfoundMines.push([r, c]);
                    }
                    visibleBoard[r][c] = {
                        el: BoardEl.Unknown,
                        r: -1
                    };
                } else {
                    visibleBoard[r][c] = {
                        el: this.board.get_board(r, c),
                        r: reveal - 1
                    };
                }
            }
        }

        const myIndex = this.playerIds.indexOf(clientId);
        const winner = isOver ? this.turn : -1;
        const turn = isOver ? -1 : this.turn;

        return {
            gameId: this.gameId,
            seq: this.seq,
            preset: this.preset,
            bombEnabled: this.bombEnabled,
            status: this.status,
            width: cols,
            height: rows,
            mines: this.board.get_mines(),
            targetScore: this.get_target_score(),
            playerIds: [this.playerIds[0], this.playerIds[1]],
            myIndex,
            turn,
            currentPlayerId: turn >= 0 ? this.playerIds[turn] : null,
            winner,
            winnerId: winner >= 0 ? this.playerIds[winner] : null,
            scores: [this.score[0], this.score[1]],
            bombsLeft: [this.bombs_left[0] || 0, this.bombs_left[1] || 0],
            canUseBomb: myIndex >= 0 ? this.can_use_bomb(myIndex) : false,
            lastMoves: this.get_last_moves(),
            lastMove: this.lastMove ? cloneMove(this.lastMove) : null,
            moveLog: this.moveLog.slice(-120).map(cloneMove),
            stats: this.get_stats(),
            scoreHistory: this.scoreHistory.map(p => ({ ...p })),
            leadChanges: this.leadChanges,
            startedAt: this.startedAt,
            endedAt: this.endedAt,
            board: visibleBoard,
            unfoundMines
        };
    }
}

export class MinesweeperBoard {
    private board: BoardEl[][];

    private width: number;
    private height: number;
    private mines: number;

    get_width(): number {
        return this.width;
    }

    get_height(): number {
        return this.height;
    }

    get_mines(): number {
        return this.mines;
    }

    static from_object(obj: MinesweeperBoard): MinesweeperBoard {
        const board = new MinesweeperBoard([[]]);
        board.board = obj.board;
        board.width = obj.width;
        board.height = obj.height;
        board.mines = obj.mines;
        return board;
    }

    private constructor(mines_board: boolean[][]) {
        this.height = mines_board.length;
        this.width = mines_board[0].length;

        let mines = 0;
        this.board = new Array(this.height);
        for (let r = 0; r < this.height; ++r) {
            this.board[r] = new Array(this.width);
            for (let c = 0; c < this.width; ++c) {
                if (mines_board[r][c]) {
                    mines += 1;
                }
                this.board[r][c] = mines_board[r][c] ? BoardEl.Mine : BoardEl.Empty;
            }
        }

        this.mines = mines;

        const count_adjacent_mines = (r: number, c: number) => {
            let tr = 0;
            for (let rd = -1; rd <= 1; ++rd) {
                for (let cd = -1; cd <= 1; ++cd) {
                    const nr = r + rd;
                    const nc = c + cd;
                    if (nr < 0 || nc < 0 || nr >= this.height || nc >= this.width) {
                        continue;
                    }
                    if (this.board[nr][nc] === BoardEl.Mine) {
                        tr += 1;
                    }
                }
            }
            return tr;
        };

        for (let r = 0; r < this.height; ++r) {
            for (let c = 0; c < this.width; ++c) {
                if (this.board[r][c] !== BoardEl.Mine) {
                    this.board[r][c] = count_adjacent_mines(r, c);
                }
            }
        }
    }

    static from_parameters(width: number, height: number, mines: number) {
        if (width < 4 || width > 100 ||
            height < 4 || height > 100) {
            throw new Error("Invalid width/height");
        }
        if (mines <= 0 || mines >= width * height) {
            throw new Error("Invalid number of mines");
        }

        const flat_board: boolean[] = new Array(width * height);
        for (let i = 0; i < width * height; ++i) {
            flat_board[i] = (i < mines);
        }
        shuffle(flat_board);

        let index = 0;
        const board = new Array(height);
        for (let r = 0; r < height; ++r) {
            board[r] = new Array(width);
            for (let c = 0; c < width; ++c) {
                board[r][c] = flat_board[index];
                index += 1;
            }
        }

        return new MinesweeperBoard(board);
    }

    static from_mines_board(mines_board: boolean[][]) {
        return new MinesweeperBoard(mines_board);
    }

    get_board(row: number, col: number): BoardEl {
        if (row < 0 || row >= this.height ||
            col < 0 || col >= this.width) {
            throw new Error("Invalid row/col");
        }

        return this.board[row][col];
    }
}
