/**
 * SplendorDuelRules.tsx — icon-led rules reference for Splendor Duel.
 *
 * Uses the game's actual cards and vector glyphs (DESIGN_GUIDE §13.4).
 * Sentence case throughout, zero emoji.
 */

import * as React from 'react';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { Card } from '../SplendorDuelGameState';
import { SPLENDOR_DUEL_ICONS, getSplendorDuelCardDefinition } from '../SplendorDuelAssets';
import { GemCoin, SDIcon } from './SplendorDuelBits';

const ANATOMY_CARD: Card = {
    id: 'anatomy-sample',
    level: 3,
    color: 'red',
    points: 3,
    crowns: 2,
    bonus_color: 'red',
    bonus_count: 1,
    ability: null,
    cost: { blue: 5, green: 3, black: 3 }
};

const JOKER_CARD: Card = {
    id: 'anatomy-joker',
    level: 1,
    color: 'wild',
    points: 1,
    crowns: 0,
    bonus_color: 'wild',
    bonus_count: 1,
    ability: null,
    cost: { pearl: 1, black: 4 }
};

export const SplendorDuelRulesView: React.FC = () => (
    <div className="sd-page sd-rules">
        <div className="sd-panel">
            <h3>Three ways to win</h3>
            <ul className="sd-rules-list">
                <li>
                    <SDIcon id="star" size={18} />
                    <span><strong>20+ Prestige points</strong> across your Jewel and Royal cards.</span>
                </li>
                <li>
                    <SDIcon id="crown" size={18} />
                    <span><strong>10+ Crowns</strong> printed on your Jewel cards.</span>
                </li>
                <li>
                    <GemCoin color="blue" size={18} />
                    <span><strong>10+ Prestige points</strong> on cards of a <strong>single colour</strong> (Jokers count as their assigned colour; grey points-only cards do not count).</span>
                </li>
            </ul>
        </div>

        <div className="sd-panel">
            <h3>On your turn</h3>
            <p className="sd-muted">Optionally take actions 1 &amp; 2 in order, then take exactly one mandatory action:</p>
            <ol className="sd-rules-ol">
                <li><strong>Spend a Privilege (optional):</strong> Return 1 scroll to take any 1 non-Gold token from the board.</li>
                <li><strong>Replenish the board (optional):</strong> Refill empty spaces in a spiral from the bag. Your opponent gains 1 Privilege scroll.</li>
                <li><strong>Take tokens:</strong> Take 1 to 3 adjacent Gem or Pearl tokens in an uninterrupted straight line (no Gold, no gaps). Taking 3 of the same colour or 2 Pearls gives your opponent 1 scroll.</li>
                <li><strong>Reserve &amp; take Gold:</strong> Take 1 Gold token from the board and reserve 1 pyramid card or top card of a deck (max 3 reserved).</li>
                <li><strong>Buy a card:</strong> Pay its token cost minus your permanent colour bonuses. Gold substitutes for any colour.</li>
            </ol>
        </div>

        <div className="sd-panel">
            <h3>Tokens &amp; the bag</h3>
            <ul className="sd-rules-list">
                <li>
                    <SDIcon id="bag" size={18} />
                    <span><strong>The bag:</strong> Spent and discarded tokens return to the bag until someone replenishes the board.</span>
                </li>
                <li>
                    <GemCoin color="gold" size={18} />
                    <span><strong>10-token limit:</strong> If you end your turn with more than 10 tokens (all types combined), discard the excess back into the bag.</span>
                </li>
            </ul>
        </div>

        <div className="sd-panel">
            <h3>Card anatomy</h3>
            <p className="sd-muted">Every Jewel card places its values in fixed spots:</p>
            <div className="sd-rules-anatomy">
                <div className="sd-jewel-card level-3 color-red sd-rules-card-lg">
                    <PlayingCard
                        card={getSplendorDuelCardDefinition(ANATOMY_CARD, {})}
                        width="144px"
                        customIcons={SPLENDOR_DUEL_ICONS}
                    />
                </div>
                <ul className="sd-rules-list">
                    <li>
                        <SDIcon id="star" size={20} />
                        <span><strong>Prestige points</strong> (top-left) &mdash; reach 20 to win.</span>
                    </li>
                    <li>
                        <SDIcon id="crown" size={20} />
                        <span><strong>Crowns</strong> (under points) &mdash; reach 10 to win; your 3rd &amp; 6th crowns each claim a Royal card.</span>
                    </li>
                    <li>
                        <GemCoin color="red" size={20} />
                        <span><strong>Colour bonus</strong> (top-right) &mdash; permanent discount on future buys and counts toward the single-colour win. No card gives a Pearl bonus.</span>
                    </li>
                    <li>
                        <span className="sd-coins">
                            <GemCoin color="blue" size={17} />
                            <GemCoin color="green" size={17} />
                        </span>
                        <span><strong>Cost</strong> (left column) &mdash; reduced by matching bonuses; Gold pays any shortfall.</span>
                    </li>
                </ul>
            </div>

            <div className="sd-rules-joker">
                <div className="sd-jewel-card level-1 color-wild sd-rules-card-md">
                    <PlayingCard
                        card={getSplendorDuelCardDefinition(JOKER_CARD, {})}
                        width="124px"
                        customIcons={SPLENDOR_DUEL_ICONS}
                    />
                </div>
                <div>
                    <p className="sd-rules-inline-title">
                        <SDIcon id="gem_wild_bonus" size={22} />
                        <strong>Joker (Wild) card</strong>
                    </p>
                    <p className="sd-muted">
                        When you buy a Joker, permanently assign it to a colour you already own a bonus in. You cannot buy a Joker unless you already hold at least one coloured bonus card.
                    </p>
                </div>
            </div>
        </div>

        <div className="sd-panel">
            <h3>Privilege scrolls</h3>
            <p className="sd-rules-inline-title">
                <SDIcon id="scroll" size={20} />
                <span>3 scrolls exist in total. If the pool above the board is empty when you gain one, take it from your opponent.</span>
            </p>
            <div className="sd-rules-triggers">
                <div className="sd-rules-trigger">
                    <span className="sd-coins">
                        <GemCoin color="blue" size={17} />
                        <GemCoin color="blue" size={17} />
                        <GemCoin color="blue" size={17} />
                    </span>
                    <span className="sd-arrow">&rarr;</span>
                    <SDIcon id="scroll" size={17} />
                    <span>Opponent gains a scroll when you take 3 of the same colour.</span>
                </div>
                <div className="sd-rules-trigger">
                    <span className="sd-coins">
                        <GemCoin color="pearl" size={17} />
                        <GemCoin color="pearl" size={17} />
                    </span>
                    <span className="sd-arrow">&rarr;</span>
                    <SDIcon id="scroll" size={17} />
                    <span>Opponent gains a scroll when you take 2 Pearls.</span>
                </div>
                <div className="sd-rules-trigger">
                    <SDIcon id="replenish" size={17} color="#6c5ce7" />
                    <span className="sd-arrow">&rarr;</span>
                    <SDIcon id="scroll" size={17} />
                    <span>Opponent gains a scroll when you replenish the board.</span>
                </div>
            </div>
        </div>

        <div className="sd-panel">
            <h3>Royal cards &amp; card abilities</h3>
            <p className="sd-muted">
                Cross your <strong>3rd</strong> and <strong>6th Crown</strong> to immediately claim a free Royal card (2&ndash;3 Prestige plus an ability). Abilities trigger right when a card is acquired:
            </p>
            <table className="sd-rules-table">
                <thead>
                    <tr>
                        <th>Ability</th>
                        <th>Effect</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td><strong>Extra turn</strong></td>
                        <td>Take another full turn immediately after this turn ends.</td>
                    </tr>
                    <tr>
                        <td><strong>Take matching</strong></td>
                        <td>Take 1 token from the board matching this card&rsquo;s bonus colour.</td>
                    </tr>
                    <tr>
                        <td><strong>Steal</strong></td>
                        <td>Take 1 Gem or Pearl token from your opponent (never Gold).</td>
                    </tr>
                    <tr>
                        <td><strong>Privilege</strong></td>
                        <td>Gain 1 Privilege scroll (taken from your opponent if the pool is empty).</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
);
