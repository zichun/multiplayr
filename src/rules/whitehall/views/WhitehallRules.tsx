/**
 * WhitehallRules.tsx - Icon-led rules reference built from Whitehall Mystery's real icons.
 */

import * as React from 'react';
import { INV_TONES, SPECIAL_TONES, WH_COLORS } from '../WhitehallAssets';
import { INVESTIGATOR_META, INVESTIGATOR_ORDER } from '../WhitehallData';
import { Icon, InvChip, SpecialTilePill } from './WhitehallBits';

export const WhitehallRulesView: React.FC = () => (
    <div className="wh-page">
        <div className="wh-panel">
            <h2>Whitehall Mystery</h2>
            <p className="wh-muted" style={{ marginTop: 4 }}>
                London, 1888. One player stalks the streets as <b>Jack</b> while 1 to 3 players cooperate as the three Scotland Yard <b>Investigators</b>.
            </p>
        </div>

        <div className="wh-panel">
            <h3>Goals</h3>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                <div className="wh-rule-row">
                    <Icon id="tophat" size={24} color={WH_COLORS.jack} />
                    <div>
                        <b>Jack wins</b> by visiting all 4 secret <b>Discovery Locations</b> (one white circle in each quadrant: NW, NE, SW, SE) across 3 rounds without being caught.
                    </div>
                </div>
                <div className="wh-rule-row">
                    <Icon id="arrest" size={24} color={WH_COLORS.house} />
                    <div>
                        <b>Investigators win</b> if any Investigator arrests Jack on his exact circle, traps him with no legal move, or prevents him from reaching his next Discovery Location within <b>15 moves</b>.
                    </div>
                </div>
            </div>
        </div>

        <div className="wh-panel">
            <h3>Each Turn (3 Phases)</h3>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                <div className="wh-rule-row">
                    <Icon id="step" size={22} color={WH_COLORS.jack} />
                    <div>
                        <b>1. Jack moves secretly</b> along black dotted lines to an adjacent numbered circle. Jack cannot pass through a crossing occupied by an Investigator (unless using a Coach).
                    </div>
                </div>
                <div className="wh-rule-row">
                    <Icon id="compass" size={22} color={WH_COLORS.house} />
                    <div>
                        <b>2. Investigators patrol</b> in strict priority order: <InvChip color="yellow" /> <InvChip color="blue" /> <InvChip color="red" />. Each moves <b>0, 1, or 2 crossings</b> (ignoring circles). They may pass through another Investigator, but cannot share a crossing.
                    </div>
                </div>
                <div className="wh-rule-row">
                    <Icon id="clue" size={22} color={WH_COLORS.clue} bg={WH_COLORS.clueSoft} />
                    <div>
                        <b>3. Clues &amp; suspicion</b> in priority order. Each Investigator chooses <b>one</b> action on circles directly adjacent to their crossing:
                        <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                            <li><b>Look for clues:</b> inspect adjacent circles one by one. If Jack visited that circle this round, a yellow clue marker is placed and that Investigator&apos;s turn ends.</li>
                            <li><b>Execute an arrest:</b> name one adjacent circle. If Jack is there right now, Investigators win immediately! Otherwise nothing is revealed.</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>

        <div className="wh-panel">
            <h3>Special Movements (2 Each for the Whole Game)</h3>
            <p className="wh-muted" style={{ marginTop: 4 }}>
                Jack may spend one blue tile instead of a normal move, but <b>never</b> to enter a Discovery Location.
            </p>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                <div className="wh-rule-row">
                    <Icon id="coach" size={24} color={SPECIAL_TONES.coach.deep} />
                    <div>
                        <SpecialTilePill type="coach" /> &mdash; Move <b>2 consecutive circles</b> (advances move track by 2). May pass through crossings occupied by Investigators. Cannot end where you started.
                    </div>
                </div>
                <div className="wh-rule-row">
                    <Icon id="alley" size={24} color={SPECIAL_TONES.alley.deep} />
                    <div>
                        <SpecialTilePill type="alley" /> &mdash; Cut across any bounded <b>city block</b> to another numbered circle on that block&apos;s perimeter.
                    </div>
                </div>
                <div className="wh-rule-row">
                    <Icon id="boat" size={24} color={SPECIAL_TONES.boat.deep} />
                    <div>
                        <SpecialTilePill type="boat" /> &mdash; From any <b>blue water circle</b>, travel to any other blue circle in the same body of water.
                    </div>
                </div>
            </div>
        </div>

        <div className="wh-panel">
            <h3>Reaching a Discovery Location</h3>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                <div className="wh-rule-row">
                    <Icon id="discovery" size={24} color={WH_COLORS.discovery} />
                    <div>
                        When Jack steps onto an unvisited Discovery Location via a normal move, he stays silent during the Investigators&apos; turn. If he survives Phase 3 without being arrested, a red marker is placed there, yellow clues clear, the move track resets to 0, and the next round begins!
                    </div>
                </div>
            </div>
        </div>

        <div className="wh-panel">
            <h3>Optional Character Abilities</h3>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                {INVESTIGATOR_ORDER.map(col => {
                    const meta = INVESTIGATOR_META[col];
                    const tone = INV_TONES[col];
                    return (
                        <div key={col} className="wh-rule-row">
                            <Icon id={`inv_${col}`} size={22} color={tone.deep} bg={tone.fill} />
                            <div>
                                <b>{meta.name}</b> ({meta.title}) &mdash; <b>{meta.abilityName}:</b> {meta.abilitySummary}
                            </div>
                        </div>
                    );
                })}
                <div className="wh-rule-row">
                    <Icon id="smoker" size={22} color={INV_TONES.yellow.deep} bg={INV_TONES.yellow.fill} />
                    <div>
                        <b>Smoker&apos;s Nose (Yellow):</b> Once per game, either move 1 extra crossing (skipping Phase 3) or continue inspecting all remaining adjacent circles even after finding a clue.
                    </div>
                </div>
            </div>
        </div>

        <div className="wh-panel">
            <h3>Map Controls</h3>
            <div className="wh-rules-list" style={{ marginTop: 10 }}>
                <div className="wh-rule-row">
                    <Icon id="fit" size={22} color={WH_COLORS.house} />
                    <div>
                        Drag with one finger to pan, pinch (or use <b>+ / &minus;</b>) to zoom, double-tap to zoom in or out, tap the <b>Fit</b> icon to toggle full-London Macro view, or tap the top-right minimap to jump anywhere instantly.
                    </div>
                </div>
            </div>
        </div>
    </div>
);
