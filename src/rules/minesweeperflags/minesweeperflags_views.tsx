/**
 * minesweeperflags_views.tsx — compatibility exports for AI and debug harness.
 * The active UI lives in `./views/MinesweeperViews.tsx`.
 */

import { ViewPropsInterface } from '../../common/interfaces';
import { MinesweeperViewState, VisibleCell } from './minesweeper';
import { MinesweeperMainPage } from './views/MinesweeperViews';

export type BoardElWithRevealer = VisibleCell;

export interface MinesweeperflagsViewPropsInterface extends ViewPropsInterface {
    game?: MinesweeperViewState;
    player?: number;
    turn?: number;
    board?: VisibleCell[][];
    scores?: number[];
    winner?: number;
    mines?: number;
}

export const MinesweeperflagsView = MinesweeperMainPage;
export default MinesweeperMainPage;
