/**
 * CockroachRules.tsx — an icon-led rules reference for Cockroach Poker: Royal.
 */

import * as React from 'react';
import { SPECIES_LIST } from '../CockroachGameState';
import { KIND_LABELS } from '../CockroachAssets';
import { Icon, Coin, CPCard } from './CockroachBits';

const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
    <div className="cp-rule-step">
        <span className="cp-rule-n">{n}</span>
        <div><b>{title}</b><div className="cp-rule-body">{children}</div></div>
    </div>
);

export const CockroachRulesView: React.FC = () => (
    <div className="cp-rules">
        <h3>Cockroach Poker Royal</h3>
        <p>A bluffing game for <b>2–6</b> players with <b>one loser</b>. Pass cards face-down, say what they are
            (truthfully or not), and avoid collecting a set in front of you.</p>

        <h4>The deck · 65 cards</h4>
        <div className="cp-rule-cards">
            {SPECIES_LIST.map((sp, i) => (
                <span key={sp} className="cp-rule-card">
                    <CPCard card={{ id: i + 1, type: 'animal', species: sp }} width={58} />
                    <small>{KIND_LABELS[sp]} ×8</small>
                </span>
            ))}
            <span className="cp-rule-card">
                <CPCard card={{ id: 90, type: 'royal', species: 'toad' }} width={58} />
                <small>1 Royal each</small>
            </span>
            <span className="cp-rule-card">
                <CPCard card={{ id: 91, type: 'joker' }} width={58} />
                <small>Joker</small>
            </span>
            <span className="cp-rule-card">
                <CPCard card={{ id: 92, type: 'blank' }} width={58} />
                <small>Blank</small>
            </span>
        </div>

        <h4>Setup</h4>
        <p>
            <Icon id="pile" size={16} /> A <b>penalty pile</b> is set aside (16 cards with 2 players, 7 otherwise) with its top card face-up.
            The rest are dealt evenly. One leftover goes to the random start player; any others join the pile.
        </p>

        <h4>A round</h4>
        <Step n={1} title="Pass a card">Choose a card from your hand, a player, and a claim — any of the seven critters or <Coin kind="royal" size={16} /> Royal.
            The claim may be true or a bluff.</Step>
        <Step n={2} title="Call it…">
            The receiver says <span className="cp-rule-pill true"><Icon id="check" size={12} color="#fff" /> True</span> or
            <span className="cp-rule-pill false"><Icon id="cross" size={12} color="#fff" /> False</span>.
            Call it right and the <b>sender</b> takes the card face-up; get it wrong and <b>you</b> take it.
        </Step>
        <Step n={3} title="…or peek and pass it on">
            <Icon id="eye" size={16} /> Look at the card, then pass it to someone who hasn&rsquo;t held it this round, with a new claim.
            The last player who can receive it must call it. No passing on with 2 players.
        </Step>
        <Step n={4} title="Next round">Whoever took the card starts the next round.</Step>

        <h4>Royals <Coin kind="royal" size={18} /></h4>
        <p>A Royal card is true for <b>its critter</b> and for <b>Royal</b>. In front of you, all Royals count together as one set.
            When a Royal lands in your row you also take the top card of the penalty pile — and if that is another Royal, keep drawing.</p>

        <h4>Specials</h4>
        <p><Coin kind="joker" size={18} /> The <b>Joker</b> is true for every critter but false for Royal.
            <Coin kind="blank" size={18} /> The <b>Blank</b> is false for everything.
            Whoever takes a special card puts it in their <b>hand</b>, and instead places a card of the last-claimed critter from hand
            face-up — or any <b>two</b> cards if they have none.</p>

        <h4>Losing</h4>
        <div className="cp-rule-lose">
            <span><Icon id="skull" size={26} color="#e2504a" /></span>
            <p>You lose when you have <b>4 of a kind</b> face-up (<b>5</b> with 2 players) — Royals count as one kind — or when it&rsquo;s
                your turn to start a round and your hand is empty. Everyone else wins.</p>
        </div>

        <h4>Reading the table</h4>
        <ul className="cp-rule-hints">
            <li><span className="cp-tally-demo danger" /> A <b>red</b> pulsing tally means that player is one card from losing.</li>
            <li><span className="cp-claim-truth demo"><Icon id="check" size={10} color="#fff" /></span> Claims that would be true for the card you&rsquo;re holding are ticked.</li>
            <li><Icon id="skull" size={14} color="#e2504a" /> A skull on a stack in your hand means someone at the table is one of those away from losing.</li>
        </ul>
    </div>
);
