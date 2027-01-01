/**
 * MinesweeperRules.tsx — Icon-led rules reference rendered with the game's real components.
 */

import * as React from 'react';
import { MF_PALETTE, pastelTone } from '../MinesweeperAssets';
import { Icon } from './MinesweeperBits';

export const MinesweeperRulesView: React.FC = () => {
    const t0 = pastelTone('#3b82f6');
    const t1 = pastelTone('#d94b5a');

    return (
        <div className="mf-page mf-rules">
            <div className="mf-panel">
                <h2>Minesweeper Flags</h2>
                <p className="mf-muted">
                    A two-player deduction duel. Unlike classic Minesweeper, you want to <b>find the mines</b> before your opponent does.
                </p>
            </div>

            <div className="mf-panel">
                <h3>Goal</h3>
                <div className="mf-rule-row">
                    <span className="mf-rule-swatch" style={{ background: t0.fill, borderColor: t0.border }}>
                        <Icon id="flag_pennant" size={24} color={t0.ink} bg={t0.fill} />
                    </span>
                    <div>
                        <b>First to a majority wins.</b>
                        <p className="mf-muted">
                            Every board has an odd number of mines (21, 51, or 71), so ties are impossible. Capture 11, 26, or 36 flags to win.
                        </p>
                    </div>
                </div>
            </div>

            <div className="mf-panel">
                <h3>On your turn</h3>
                <div className="mf-rule-row">
                    <span className="mf-rule-swatch" style={{ background: t1.fill, borderColor: t1.border }}>
                        <Icon id="flag_swallowtail" size={24} color={t1.ink} bg={t1.fill} />
                    </span>
                    <div>
                        <b>Hit a mine &rarr; Score +1 and go again</b>
                        <p className="mf-muted">
                            Plant your flag on the mine and keep your turn. Chain deductions together for huge streaks.
                        </p>
                    </div>
                </div>

                <div className="mf-rule-row">
                    <span className="mf-rule-swatch num">
                        <b>3</b>
                    </span>
                    <div>
                        <b>Hit a safe tile &rarr; Turn passes</b>
                        <p className="mf-muted">
                            Numbers tell you how many mines touch the 8 surrounding tiles. Empty tiles open all connected safe spaces automatically.
                        </p>
                    </div>
                </div>

                <div className="mf-rule-row">
                    <span className="mf-rule-swatch" style={{ background: '#fef3c7', borderColor: '#fcd34d' }}>
                        <Icon id="bomb" size={24} color="#b45309" bg="#fef3c7" />
                    </span>
                    <div>
                        <b>5×5 Trailing Bomb (optional variant)</b>
                        <p className="mf-muted">
                            When enabled in the lobby, a trailing player may use their one-time bomb to uncover a 5×5 area at once, claiming every mine inside before passing the turn.
                        </p>
                    </div>
                </div>
            </div>

            <div className="mf-panel">
                <h3>Touch &amp; mobile tips</h3>
                <div className="mf-rule-row">
                    <span className="mf-rule-swatch soft">
                        <Icon id="target" size={22} color={MF_PALETTE.house} bg="#e8f1ff" />
                    </span>
                    <div>
                        <b>Safe tap vs Quick tap</b>
                        <p className="mf-muted">
                            Safe tap lets you aim first, then confirm with a second tap or the big bottom button &mdash; zero accidental misclicks. Switch to Quick tap anytime for instant single-tap reveals.
                        </p>
                    </div>
                </div>
                <div className="mf-rule-row">
                    <span className="mf-rule-swatch soft">
                        <Icon id="zoom_in" size={22} color={MF_PALETTE.house} bg="#e8f1ff" />
                    </span>
                    <div>
                        <b>Zoom, pan, and clue check</b>
                        <p className="mf-muted">
                            Use the zoom buttons (or pinch with two fingers) for larger tiles. Tap any revealed number to highlight its 8 neighbors and check how many mines remain around it.
                        </p>
                    </div>
                </div>
                <div className="mf-rule-row">
                    <span className="mf-rule-swatch" style={{ background: MF_PALETTE.mineFill, borderColor: '#ff99ac' }}>
                        <Icon id="mine" size={22} color={MF_PALETTE.mineInk} bg={MF_PALETTE.mineFill} />
                    </span>
                    <div>
                        <b>Post-game reveal &amp; stats</b>
                        <p className="mf-muted">
                            When the match ends, all remaining mines are uncovered so you can inspect the full minefield alongside head-to-head accuracy, streaks, and score progression.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};
