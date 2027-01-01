/**
 * CoupRules.tsx — Icon-led rules reference covering Base Coup, Coup: Reformation, and Inquisitor.
 */

import * as React from 'react';
import { ALL_CHARACTERS } from '../CoupGameState';
import { CP_PALETTE, ROLES } from '../CoupAssets';
import { CoupAllegiance, CoupCard, CoupCardState } from '../CoupTypes';
import { AllegianceBadge, CharacterCard, Icon } from './CoupBits';

export const CoupRulesView: React.FC = () => (
    <div className="cp-page cp-rules">
        <div className="cp-panel">
            <h2>Coup &amp; Reformation</h2>
            <p className="cp-muted">
                A game of bluffing, deduction, and shifting loyalties for 2 to 10 players. Be the last player with an active influence card standing. Deck scales automatically: 3 of each role (2&ndash;6p), 4 each (7&ndash;8p), or 5 each (9&ndash;10p).
            </p>
        </div>

        <div className="cp-panel">
            <h3>Basic actions</h3>
            <div className="cp-rule-item">
                <span className="cp-rule-badge gold"><Icon id="coin" size={22} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} /></span>
                <div>
                    <b>Income (+1 coin from Bank)</b>
                    <p className="cp-muted">Take 1 coin. Cannot be blocked or challenged.</p>
                </div>
            </div>
            <div className="cp-rule-item">
                <span className="cp-rule-badge gold"><Icon id="coins_two" size={22} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} /></span>
                <div>
                    <b>Foreign Aid (+2 coins from Bank)</b>
                    <p className="cp-muted">Take 2 coins. Any opponent may block by claiming the Duke.</p>
                </div>
            </div>
            <div className="cp-rule-item">
                <span className="cp-rule-badge danger"><Icon id="coup" size={22} color={CP_PALETTE.dangerInk} bg={CP_PALETTE.dangerFill} /></span>
                <div>
                    <b>Coup (&minus;7 coins)</b>
                    <p className="cp-muted">Force an opponent to lose an influence card. Cannot be blocked or challenged. Mandatory if you start your turn with 10+ coins.</p>
                </div>
            </div>
        </div>

        <div className="cp-panel">
            <h3>Court characters</h3>
            <p className="cp-muted">
                You may claim any active character&rsquo;s action or block on your turn &mdash; whether you hold the card or are bluffing. Inquisitor replaces Ambassador when enabled in the lobby.
            </p>
            <div className="cp-rule-chars">
                {ALL_CHARACTERS.map((card) => {
                    const role = ROLES[card];
                    return (
                        <div key={card} className="cp-rule-char">
                            <CharacterCard slot={{ card, state: CoupCardState.Active }} size="mini" />
                            <div>
                                <b>{role.name} &mdash; {role.actionName}</b>
                                <p className="cp-muted">
                                    {card === CoupCard.Inquisitor
                                        ? 'Draw 1 card to exchange with your hand, OR secretly examine an opponent’s card (their choice) and let them keep it or force them to swap it. Blocks Steal. Optional rule: Contessa can block Examine.'
                                        : card === CoupCard.Contessa
                                            ? `${role.ability}.`
                                            : `${role.ability}.${role.blockAbility ? ` ${role.blockAbility}.` : ''}`}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>

        <div className="cp-panel">
            <h3>Coup: Reformation</h3>
            <div className="cp-rule-allegiances">
                <AllegianceBadge allegiance={CoupAllegiance.Reformist} />
                <AllegianceBadge allegiance={CoupAllegiance.Loyalist} />
            </div>
            <p className="cp-muted">
                The starting player picks Reformist or Loyalist, and all other players alternate clockwise. You <b>cannot</b> target teammates with <b>Block Foreign Aid</b>, <b>Steal</b>, <b>Assassinate</b>, <b>Examine</b>, or <b>Coup</b> unless all living players are on the same team. You may always <b>Challenge</b> anyone.
            </p>
            <div className="cp-rule-item">
                <span className="cp-rule-badge sky"><Icon id="convert" size={22} color="#075985" bg="#daf1ff" /></span>
                <div>
                    <b>Convert (&minus;1 self / &minus;2 other &rarr; Treasury)</b>
                    <p className="cp-muted">Flip your own allegiance for 1 coin, or another player&rsquo;s allegiance for 2 coins. Coins paid go into the separate Treasury reserve. Cannot be blocked or challenged.</p>
                </div>
            </div>
            <div className="cp-rule-item">
                <span className="cp-rule-badge gold"><Icon id="embezzle" size={22} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} /></span>
                <div>
                    <b>Embezzle (Take all Treasury coins)</b>
                    <p className="cp-muted">Claim that you do <b>not</b> hold the Duke to take every coin in the Treasury. If challenged and you have no Duke, reveal your hand, draw replacements, take the Treasury, and the challenger loses an influence. If you do hold a Duke, the coins stay in the Treasury and you lose any active card (you don&rsquo;t have to reveal the Duke).</p>
                </div>
            </div>
        </div>

        <div className="cp-panel">
            <h3>Challenges &amp; screen privacy</h3>
            <div className="cp-rule-item">
                <span className="cp-rule-badge warn"><Icon id="challenge" size={22} color={CP_PALETTE.goldInk} bg={CP_PALETTE.goldFill} /></span>
                <div>
                    <b>Calling a bluff</b>
                    <p className="cp-muted">
                        If challenged, the player must reveal the claimed character (and swap it into the deck for a new card while the challenger loses an influence), or lose an influence and have their action/block fail.
                    </p>
                </div>
            </div>
            <div className="cp-rule-item">
                <span className="cp-rule-badge sky"><Icon id="eye_off" size={22} color="#075985" bg="#daf1ff" /></span>
                <div>
                    <b>Hide your cards</b>
                    <p className="cp-muted">
                        Use the <b>Hide / Show</b> button above your hand anytime to turn your influence cards face-down while playing around a table.
                    </p>
                </div>
            </div>
        </div>
    </div>
);
