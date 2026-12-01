/**
 * HanabiRules.tsx — an icon-led rules reference, built from the table's own pieces.
 */

import * as React from 'react';
import { BASE_COLORS, Knowledge } from '../HanabiGameState';
import { Chip, HCard, Icon, Tokens } from './HanabiBits';

const Step: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
    <div className="hb-rule">
        <span className="hb-rule-icon"><Icon id={icon} size={18} color="#ffffff" bg="#6f66a8" /></span>
        <div><b>{title}</b><div>{children}</div></div>
    </div>
);

const know = (colors: Knowledge['colors'], values: number[]): Knowledge => ({ colors, values, clued: true });

const RATINGS: [string, string][] = [
    ['0–5', 'Horrible, booed by the crowd'],
    ['6–10', 'Mediocre, scattered applause'],
    ['11–15', 'Honourable, but quickly forgotten'],
    ['16–20', 'Excellent, the crowd is pleased'],
    ['21–24', 'Extraordinary, remembered for a long time'],
    ['25', 'Legendary'],
];

export const HanabiRulesView: React.FC = () => (
    <div className="hb-page hb-rules">
        <section className="hb-panel">
            <h3>Goal</h3>
            <p>Put on one show together. Build a firework in each colour by playing its cards in order, 1 to 5.
                You hold your cards <b>facing away</b>: you see everyone&rsquo;s cards except your own.</p>
            <div className="hb-rule-cards">
                {BASE_COLORS.map((c, i) => <HCard key={c} color={c} value={i + 1} />)}
            </div>
        </section>

        <section className="hb-panel">
            <h3>On your turn, do one thing</h3>
            <Step icon="clue" title="Give a clue">
                Spend a clue token. Pick a teammate and name <b>one colour</b> or <b>one number</b>: every matching card in
                their hand is pointed out. A clue has to point at something.
            </Step>
            <Step icon="play" title="Play a card">
                If it&rsquo;s the next number of its colour, up it goes. If not, it&rsquo;s discarded and a <b>fuse burns</b>.
                Then draw. Finishing a firework with a 5 brings back a clue token.
            </Step>
            <Step icon="discard" title="Discard a card">
                Get a clue token back, then draw. Not allowed while all 8 tokens are available.
            </Step>
            <div className="hb-rule-tokens"><Tokens kind="clue" n={5} /><Tokens kind="fuse" n={2} /></div>
        </section>

        <section className="hb-panel">
            <h3>The deck</h3>
            <p>Each colour has three 1s, two each of 2, 3 and 4, and <b>a single 5</b>. Once every copy of a number is
                discarded, that firework can&rsquo;t be finished. The Discards tab keeps count.</p>
            <p>Hands are 5 cards with 2&ndash;3 players and 4 cards with 4&ndash;5. New cards go on the left.</p>
        </section>

        <section className="hb-panel">
            <h3>What the marks mean</h3>
            <div className="hb-rule-marks">
                <div><HCard color={null} value={null} know={know(['blue'], [1, 2, 3, 4, 5])} colors={BASE_COLORS} /><span>You were told it&rsquo;s <Chip color="blue" /></span></div>
                <div><HCard color={null} value={null} know={know(BASE_COLORS, [3])} colors={BASE_COLORS} /><span>You were told it&rsquo;s a <Chip value={3} /></span></div>
                <div><HCard color={null} value={null} know={{ ...know(['red', 'green', 'white'], [1, 2, 5]), clued: false }} colors={BASE_COLORS} /><span>Not clued, but clues to other cards ruled the faded options out</span></div>
                <div><HCard color="green" value={2} know={know(['green'], [1, 2, 3, 4, 5])} colors={BASE_COLORS} /><span>A teammate&rsquo;s card: underneath is what <b>they</b> know</span></div>
            </div>
            <p className="hb-muted">The dot in a card&rsquo;s corner means it has been clued.</p>
        </section>

        <section className="hb-panel">
            <h3>The end</h3>
            <Step icon="fuse" title="The third fuse burns">The show is a disaster: 0 points.</Step>
            <Step icon="burst" title="Every firework reaches 5">A perfect score.</Step>
            <Step icon="hourglass" title="The last card is drawn">Everyone takes one final turn, including whoever drew it.</Step>
            <p>You score the top card of every firework.</p>
            <div className="hb-ratings">
                {RATINGS.map(([n, text]) => <div key={n}><b>{n}</b><span>{text}</span></div>)}
            </div>
            <p className="hb-muted">Talking about hands outside of clues is against the spirit of the game.</p>
        </section>
    </div>
);
