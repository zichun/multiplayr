/**
 * JaipurRules.tsx — an icon-led rules reference for Jaipur.
 */

import * as React from 'react';
import { CARD_COUNTS, CAMEL_TOKEN_VALUE, GOODS, GOODS_TOKENS_VALUES, HAND_LIMIT, isExpensive } from '../JaipurGameState';
import { TYPES, TYPE_LABELS } from '../JaipurAssets';
import { BONUS_RANGE } from '../JaipurPlan';
import { Coin, Icon, JPCard, Rupees, TokenDisc } from './JaipurBits';

const Action: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
    <div className="jp-rule-step">
        <span className="jp-rule-n"><Icon id={icon} size={18} color="#ffffff" bg="#7c2f4f" /></span>
        <div><b>{title}</b><div className="jp-rule-body">{children}</div></div>
    </div>
);

export const JaipurRulesView: React.FC = () => (
    <div className="jp-rules">
        <h3>Jaipur</h3>
        <p>A trading duel for <b>2</b>. End each round richer than your rival to win a Seal of Excellence.
            The first to <b>two seals</b> <Icon id="seal" size={18} /><Icon id="seal" size={18} /> wins.</p>

        <h4>The deck · {TYPES.reduce((n, t) => n + CARD_COUNTS[t], 0)} cards</h4>
        <div className="jp-rule-cards">
            {TYPES.map(t => (
                <span key={t} className="jp-rule-card">
                    <JPCard type={t} width={58} />
                    <small>{TYPE_LABELS[t]} ×{CARD_COUNTS[t]}</small>
                </span>
            ))}
        </div>

        <h4>Setup</h4>
        <p>The market opens with three camels and two cards from the deck. Each player is dealt five cards;
            any camels go straight to that player&rsquo;s <Coin type="camels" size={16} /> herd.</p>

        <h4>On your turn, do one thing</h4>
        <Action icon="take" title="Take one good">Take a single good from the market. The market refills from the deck.</Action>
        <Action icon="swap" title="Trade several">
            Take two or more goods and put back the same number of cards, using goods from your hand, camels from your herd, or both.
            You can&rsquo;t give back a kind you are taking.
        </Action>
        <Action icon="take" title="Take all the camels">Take <b>every</b> camel in the market into your herd. The market refills from the deck.</Action>
        <Action icon="bonus" title="Sell">
            Sell any number of <b>one</b> kind of good. Collect one token per card, from the top of its stack while tokens last.
            <Coin type="diamonds" size={16} /><Coin type="gold" size={16} /><Coin type="silver" size={16} /> must be sold at least <b>two</b> at a time.
        </Action>
        <p className="jp-rule-note"><Icon id="hand" size={16} /> You may never hold more than <b>{HAND_LIMIT}</b> goods. Camels in your herd don&rsquo;t count.</p>

        <h4>What goods are worth</h4>
        <div className="jp-rule-ladders">
            {GOODS.map(g => (
                <div key={g} className="jp-rule-ladder">
                    <Coin type={g} size={26} />
                    <span>{TYPE_LABELS[g]}{isExpensive(g) && <small>sell 2+</small>}</span>
                    <span className="jp-rule-discs">{GOODS_TOKENS_VALUES[g].map((v, i) => <TokenDisc key={i} type={g} value={v} size={22} />)}</span>
                </div>
            ))}
        </div>

        <h4>Bonus tokens</h4>
        <p>Selling three or more at once also earns a random bonus.</p>
        <div className="jp-rule-bonus">
            {(['3', '4', '5'] as const).map(k => (
                <span key={k}><TokenDisc type={`bonus${k}`} value={k === '5' ? '5+' : k} size={34} /><b>{BONUS_RANGE[k]}</b><small>rupees</small></span>
            ))}
        </div>

        <h4>End of the round</h4>
        <ul className="jp-rule-list">
            <li><Icon id="hourglass" size={18} color="#d8452f" /><span>The round ends at once when <b>three token stacks</b> are empty, or when the <b>deck</b> can&rsquo;t refill the market.</span></li>
            <li><Coin type="camels" size={20} /><span>Whoever has <b>more camels</b> takes the camel token, worth <Rupees n={CAMEL_TOKEN_VALUE} size={16} />. A tie earns nothing.</span></li>
            <li><Icon id="seal" size={22} /><span>The richer trader wins a seal. Ties go to the most bonus tokens, then the most goods tokens.</span></li>
            <li><Icon id="deck" size={18} /><span>The loser of a round goes first in the next one.</span></li>
        </ul>
    </div>
);
