/**
 * SchadenfreudeRules.tsx — icon-led rules reference for "Seconds, Please!".
 *
 * Renders the game's real TreatCards and vector glyphs (DESIGN_GUIDE §13.4).
 * Sentence case throughout, zero emoji.
 */

import * as React from 'react';
import {
    BUST_LIMIT,
    Card,
    SUITS,
    formatValue,
    getDealConfig,
    suitName,
    suitValues
} from '../SchadenfreudeGameState';
import { SUIT_TREAT_NAME } from '../SchadenfreudeAssets';
import { TreatCard, TreatChip, cx } from './SchadenfreudeBits';

const SAMPLE_CARDS: Array<{ card: Card; note: string }> = [
    { card: { id: 1, suit: 'berry', value: 7 }, note: 'Standard treat' },
    { card: { id: 2, suit: 'mint', value: -3 }, note: 'Veggie treat (reduces tummy)' },
    { card: { id: 3, suit: 'wild', value: 0 }, note: 'Rainbow 0 (follows any suit)' },
    { card: { id: 4, suit: 'wild', value: 10 }, note: 'Rainbow 10 (highest lead card)' }
];

export const SchadenfreudeRulesView: React.FC<{ players?: number }> = ({ players }) => {
    const rows = [3, 4, 5].map(n => {
        const cfg = getDealConfig(n);
        const vals = suitValues(n);
        return {
            n,
            deck: cfg.deckSize,
            hand: cfg.handSize,
            aside: cfg.setAside,
            range: `${formatValue(vals[0])} to ${formatValue(vals[vals.length - 1])}`
        };
    });

    return (
        <div className="sf-page sf-rules">
            <div className="sf-panel">
                <h3>The idea</h3>
                <p>
                    Everyone is at a dessert picnic, and every treat you win fills your tummy. Fill up, but not too much: <strong>go over {BUST_LIMIT} and you&rsquo;re too full</strong> to win. Cheer on your friends to grab one bite too many!
                </p>
            </div>

            <div className="sf-panel">
                <h3>The treats</h3>
                <div className="sf-rules-cards">
                    {SAMPLE_CARDS.map(({ card, note }) => (
                        <div key={card.id} className="sf-rules-card-sample">
                            <TreatCard card={card} width={58} />
                            <span className="sf-muted sf-small">{note}</span>
                        </div>
                    ))}
                </div>
                <ul className="sf-rules-list">
                    {SUITS.map(s => (
                        <li key={s}>
                            <TreatChip suit={s} size={18} />
                            <span><strong>{SUIT_TREAT_NAME[s]}</strong> ({suitName(s)})</span>
                        </li>
                    ))}
                    <li>
                        <TreatChip suit="wild" size={18} />
                        <span><strong>Rainbow 0</strong> and <strong>Rainbow 10</strong> count as every flavour.</span>
                    </li>
                </ul>
                <p className="sf-muted sf-small">Each suit runs &minus;3, &minus;2, &minus;1, 1&ndash;9. Negative treats are veggies in disguise and settle your tummy.</p>
            </div>

            <div className="sf-panel">
                <h3>Setup by players</h3>
                <div className="sf-table-wrap">
                    <table className="sf-table">
                        <thead>
                            <tr>
                                <th>Players</th>
                                <th>Suit values</th>
                                <th>Deck</th>
                                <th>Hand</th>
                                <th>Set aside</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(r => (
                                <tr key={r.n} className={cx(players === r.n && 'is-current')}>
                                    <td>
                                        {r.n}
                                        {players === r.n && <span className="sf-current-pill">Now</span>}
                                    </td>
                                    <td>{r.range}{r.n === 3 ? ' (no −2, −1, 9)' : ''}</td>
                                    <td>{r.deck}</td>
                                    <td>{r.hand}</td>
                                    <td>{r.aside}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="sf-panel">
                <h3>Playing a trick</h3>
                <ul className="sf-rules-bullets">
                    <li>The leader plays any card. Everyone else must <strong>follow the lead flavour</strong> if they can; if not, they may play anything.</li>
                    <li><strong>Rainbow</strong> cards always count as the lead flavour and may be played any time, even when you could follow. If a Rainbow is led, the next standard card sets the flavour.</li>
                    <li>The <strong>second-highest</strong> lead-flavour card (Rainbows included) wins the trick. If only one card is in the lead flavour, it wins.</li>
                    <li>The winner leads the next trick.</li>
                </ul>
            </div>

            <div className="sf-panel">
                <h3>Filling your plate</h3>
                <ul className="sf-rules-bullets">
                    <li>The winner takes <strong>their own card</strong> plus every <strong>off-flavour</strong> card. Other lead-flavour cards and Rainbows go back to the kitchen.</li>
                    <li><strong>Twin treats cancel:</strong> if you take a number already on your plate, both are removed. Three of a number leaves one.</li>
                </ul>
            </div>

            <div className="sf-panel">
                <h3>Scoring &amp; winning</h3>
                <ul className="sf-rules-bullets">
                    <li>When hands are empty, add up your plate and move your tummy meter (it never drops below 0).</li>
                    <li>If anyone goes over <strong>{BUST_LIMIT}</strong>, the game ends. The highest score of {BUST_LIMIT} or less wins. Tied players are eliminated, so it&rsquo;s possible nobody wins.</li>
                    <li>If everyone goes over {BUST_LIMIT}, the highest unique score wins.</li>
                    <li>Otherwise, deal again. The player with the lowest unique score leads the next round.</li>
                </ul>
            </div>
        </div>
    );
};
