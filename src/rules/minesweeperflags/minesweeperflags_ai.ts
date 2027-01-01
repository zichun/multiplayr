import { MinesweeperflagsViewPropsInterface } from './minesweeperflags_views';
import { BoardEl } from './minesweeper';

import { MultiplayrAI } from '../../common/interfaces';

function resolveAiBoard(props: MinesweeperflagsViewPropsInterface) {
    if (!props) return null;
    if (props.game && props.game.board) {
        return {
            board: props.game.board,
            turn: props.game.turn,
            player: props.game.myIndex,
            winner: props.game.winner,
            mines: props.game.mines,
            scores: props.game.scores
        };
    }
    if (props.board && typeof props.turn === 'number' && typeof props.player === 'number') {
        return {
            board: props.board,
            turn: props.turn,
            player: props.player,
            winner: typeof props.winner === 'number' ? props.winner : -1,
            mines: typeof props.mines === 'number' ? props.mines : 51,
            scores: props.scores || [0, 0]
        };
    }
    return null;
}

export class MinesweeperflagsAI implements MultiplayrAI {

    public onPropsChange(props: MinesweeperflagsViewPropsInterface) {
        const s = resolveAiBoard(props);
        if (!s) return;
        if (s.turn === s.player && s.winner === -1) {
            const rows = s.board.length;
            const cols = s.board[0].length;

            let r = 0;
            let c = 0;

            do {
                r = Math.floor(Math.random() * rows);
                c = Math.floor(Math.random() * cols);
            } while (s.board[r][c].el !== BoardEl.Unknown);

            props.MP.make_move(r, c);
        }
    }
}

export class MinesweeperflagsAIBasic implements MultiplayrAI {

    public onPropsChange(props: MinesweeperflagsViewPropsInterface) {
        const s = resolveAiBoard(props);
        if (!s) return;
        if (s.turn === s.player && s.winner === -1) {
            const board = s.board;
            const rows = board.length;
            const cols = board[0].length;

            let total_empty = 0;
            for (let r = 0; r < rows; ++r) {
                for (let c = 0; c < cols; ++c) {
                    if (board[r][c].el === BoardEl.Unknown) {
                        total_empty += 1;
                    }
                }
            }
            const mines_left = s.mines - s.scores[0] - s.scores[1];
            const base_probability = total_empty === 0 ? 2 * rows * cols : mines_left / total_empty;
            const probability = Array.from(Array(rows), () => Array.from(Array(cols), () => base_probability));

            const cnt_around = (row: number, col: number) => {
                let mines = 0;
                const empties: [number, number][] = [];
                for (let rd = -1; rd <= 1; ++rd) {
                    for (let cd = -1; cd <= 1; ++cd) {
                        const r = row + rd;
                        const c = col + cd;

                        if (r < 0 || r >= rows || c < 0 || c >= cols) {
                            continue;
                        }
                        if (board[r][c].el === BoardEl.Mine) {
                            ++mines;
                        } else if (board[r][c].el === BoardEl.Unknown && probability[r][c] > 0) {
                            empties.push([r, c]);
                        }
                    }
                }
                return { mines, empties };
            };

            const mark_around = (row: number, col: number, new_prob: number) => {
                for (let rd = -1; rd <= 1; ++rd) {
                    for (let cd = -1; cd <= 1; ++cd) {
                        if (row + rd < 0 || row + rd >= rows || col + cd < 0 || col + cd >= cols) {
                            continue;
                        }
                        if (rd === 0 && cd === 0) continue;
                        if (new_prob === 0 || probability[row + rd][col + cd] === 0) {
                            probability[row + rd][col + cd] = 0;
                        } else {
                            probability[row + rd][col + cd] = Math.max(new_prob, probability[row + rd][col + cd]);
                        }
                    }
                }
            };

            for (let pass = 0; pass < 2; ++pass) {
                for (let r = 0; r < rows; ++r) {
                    for (let c = 0; c < cols; ++c) {
                        if (board[r][c].el !== BoardEl.Unknown && board[r][c].el !== BoardEl.Empty &&
                            board[r][c].el !== BoardEl.Mine) {
                            const around = cnt_around(r, c);
                            const left = (board[r][c].el as number) - around.mines;
                            const prob = around.empties.length === 0 ? 0 : left / around.empties.length;
                            mark_around(r, c, prob);
                        }
                    }
                }
            }

            let best_probability = -1;
            let br = 0;
            let bc = 0;

            for (let r = 0; r < rows; ++r) {
                for (let c = 0; c < cols; ++c) {
                    if (board[r][c].el === BoardEl.Unknown) {
                        if (probability[r][c] >= best_probability) {
                            best_probability = probability[r][c];
                            br = r;
                            bc = c;
                        }
                    }
                }
            }
            props.MP.make_move(br, bc);
        }
    }
}
