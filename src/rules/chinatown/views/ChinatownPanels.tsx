/**
 * ChinatownPanels.tsx — secondary tabs: rules, players, log; income summary and final results.
 */

import * as React from 'react';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { People } from '../../lobby/players';
import {
    SHOPS, SHOP_TYPES, INCOME_INCOMPLETE, INCOME_COMPLETE, DEAL_TABLE, Board, incomeOf,
    fmtMoney, START_YEAR, ROUNDS, ShopType, Business
} from '../ChinatownData';
import { PublicPlayer, GameEvent, Trade } from '../ChinatownGameState';
import { cx, EventLine, Icon, Money, PlayerChip, ShopTile, Waiting } from './ChinatownBits';

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const Step: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
    <div className="ct-rule">
        <span className="ct-rule-icon"><Icon id={icon} size={20} color="#ffffff" bg="#c8362b" /></span>
        <div><b>{title}</b><div>{children}</div></div>
    </div>
);

const SIZES = [1, 2, 3, 4, 5, 6];

export class ChinatownRulesView extends React.Component<{}, {}> {
    public render() {
        return (
            <div className="ct-page ct-rules">
                <section className="ct-panel">
                    <h3>Goal</h3>
                    <p>Six years in 1960s Chinatown. Claim buildings, open shops and trade hard. Whoever has the most
                        money after the sixth year&rsquo;s income wins. Ties go to the most shops on the street.</p>
                </section>

                <section className="ct-panel">
                    <h3>Each year</h3>
                    <Step icon="deed" title="Deeds">You&rsquo;re dealt buildings in secret and keep some. Everyone then draws shop tiles, shown to all.</Step>
                    <Step icon="swap" title="Trade">Anything goes: buildings (with or without a shop), tiles and cash, with anyone. It ends when everyone taps Done.</Step>
                    <Step icon="build" title="Build">Put tiles on your own empty buildings. Shops <b>never move</b>, but change hands when their building is traded.</Step>
                    <Step icon="cash" title="Income">Every business pays out.</Step>
                </section>

                <section className="ct-panel">
                    <h3>Businesses</h3>
                    <p>Touching shops of the <b>same type</b> and the <b>same owner</b> make one business (side by side, not
                        diagonally). It is <b>complete</b> when it reaches the number on the tile. Extra tiles start a new business.</p>
                    <div className="ct-pay">
                        <div className="ct-pay-row head"><span>Shops</span>{SIZES.map(n => <b key={n}>{n}</b>)}</div>
                        <div className="ct-pay-row"><span>Incomplete</span>{SIZES.map(n => <span key={n}>{n < 6 ? fmtMoney(INCOME_INCOMPLETE[n]) : '–'}</span>)}</div>
                        <div className="ct-pay-row full"><span><Icon id="star" size={13} /> Complete</span>{SIZES.map(n => <span key={n}>{n >= 3 ? fmtMoney(INCOME_COMPLETE[n]) : '–'}</span>)}</div>
                    </div>
                </section>

                <section className="ct-panel">
                    <h3>Shops and how many tiles there are</h3>
                    <div className="ct-tiles captions">
                        {SHOP_TYPES.map(t => <ShopTile key={t} shop={t} size="sm" caption={`${SHOPS[t].max + 3} tiles`} />)}
                    </div>
                </section>

                <section className="ct-panel">
                    <h3>Deeds and tiles each year</h3>
                    <table className="ct-table">
                        <thead>
                            <tr><th>Year</th>{[3, 4, 5].map(n => <th key={n}>{n} players</th>)}</tr>
                        </thead>
                        <tbody>
                            {Array.from({ length: ROUNDS }, (_, i) => (
                                <tr key={i}><td>{START_YEAR + i}</td>{[3, 4, 5].map(n => <td key={n}>{DEAL_TABLE[n][i][1]} of {DEAL_TABLE[n][i][0]}, +{DEAL_TABLE[n][i][2]}</td>)}</tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="ct-muted">&ldquo;4 of 6, +6&rdquo; means keep 4 of 6 deeds and draw 6 tiles. Everyone starts with $50k, and cash stays secret until the end.</p>
                </section>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

export function HandRow(props: { hand: { [shop: string]: number }; size?: 'sm' | 'md' }) {
    const types = SHOP_TYPES.filter(t => (props.hand[t] || 0) > 0);
    if (!types.length) return <span className="ct-muted">No tiles in hand</span>;
    return (
        <div className="ct-tiles">
            {types.map(t => <ShopTile key={t} shop={t} count={props.hand[t]} size={props.size || 'sm'} />)}
        </div>
    );
}

const Stat: React.FC<{ icon: string; n: React.ReactNode; label: string }> = ({ icon, n, label }) => (
    <span className="ct-stat" title={label}><Icon id={icon} size={18} bg="#fff" /><b>{n}</b><small>{label}</small></span>
);

export class ChinatownPlayersView extends React.Component<{
    players: PublicPlayer[]; board: Board; myId: string; myMoney: number;
}, {}> {
    public render() {
        const { players, board, myId, myMoney } = this.props;
        return (
            <div className="ct-page">
                {players.map(p => (
                    <div key={p.id} className="ct-panel ct-player" style={{ '--acc': p.accent } as React.CSSProperties}>
                        <div className="ct-player-head">
                            <PlayerChip player={p} me={p.id === myId} />
                            <span className={cx('ct-cash', p.id !== myId && 'secret')} title={p.id === myId ? 'Your cash' : 'Cash is secret until the end'}>
                                <Icon id={p.id === myId ? 'cash' : 'secret'} size={18} bg={p.id === myId ? '#f4c34d' : '#eee6d8'} />
                                {p.id === myId ? fmtMoney(myMoney) : 'Secret'}
                            </span>
                        </div>
                        <div className="ct-stats">
                            <Stat icon="income" n={fmtMoney(incomeOf(board, p.id))} label="a year" />
                            <Stat icon="building" n={p.buildingCount} label={p.vacantCount ? `buildings, ${p.vacantCount} empty` : 'buildings'} />
                            <Stat icon="tile" n={p.tilesOnBoard} label="shops" />
                            <Stat icon="cash" n={fmtMoney(p.incomeHistory.reduce((a, b) => a + b, 0))} label="earned" />
                        </div>
                        <HandRow hand={p.hand} />
                    </div>
                ))}
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------

export class ChinatownLogView extends React.Component<{
    log: GameEvent[]; trades: Trade[]; people: People; myId: string; board: Board;
}, {}> {
    public render() {
        const { log, trades, people, myId, board } = this.props;
        let year = 0;
        return (
            <div className="ct-page">
                <div className="ct-panel">
                    <h3>Log</h3>
                    <ul className="ct-log">
                        {[...log].reverse().map(e => {
                            const head = e.round !== year;
                            year = e.round;
                            return (
                                <React.Fragment key={e.id}>
                                    {head && <li className="year">{START_YEAR + e.round - 1}</li>}
                                    <li><EventLine e={e} people={people} me={myId} trades={trades} board={board} /></li>
                                </React.Fragment>
                            );
                        })}
                    </ul>
                </div>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Business breakdown
// ---------------------------------------------------------------------------

export function BusinessList(props: { businesses: Business[]; animate?: boolean }) {
    if (!props.businesses.length) return <p className="ct-muted">No shops yet, so no income.</p>;
    const sorted = [...props.businesses].sort((a, b) => b.income - a.income);
    return (
        <div className="ct-biz-list">
            {sorted.map((b, i) => (
                <div key={i} className={cx('ct-biz', b.complete && 'full', props.animate && 'in')} style={{ '--i': i } as React.CSSProperties}>
                    <ShopTile shop={b.shop as ShopType} size="sm" />
                    <div className="ct-biz-info">
                        <span className="ct-biz-pips" title={`${b.size} of ${SHOPS[b.shop].max}`}>
                            {Array.from({ length: SHOPS[b.shop].max }, (_, k) => <i key={k} className={k < b.size ? 'on' : ''} />)}
                            {b.complete && <Icon id="star" size={15} color="#b97f0a" />}
                        </span>
                        <small>{b.complete ? 'Complete' : `${b.size} of ${SHOPS[b.shop].max}`} &middot; building{b.buildings.length > 1 ? 's' : ''} {b.buildings.join(', ')}</small>
                    </div>
                    <b className="ct-biz-income"><Money k={b.income} /></b>
                </div>
            ))}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Income summary (between rounds)
// ---------------------------------------------------------------------------

/** Counts up from zero once; shows the final value straight away otherwise. */
export const CountUp: React.FC<{ to: number; run: boolean; signed?: boolean }> = ({ to, run, signed }) => {
    const still = !run || typeof window === 'undefined' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const [v, setV] = React.useState(still ? to : 0);
    React.useEffect(() => {
        if (still) { setV(to); return undefined; }
        const t0 = Date.now(), dur = 900;
        const iv = setInterval(() => {
            const f = Math.min(1, (Date.now() - t0) / dur);
            setV(Math.round(to * f / 10) * 10);
            if (f >= 1) clearInterval(iv);
        }, 60);
        return () => clearInterval(iv);
    // eslint-disable-next-line
    }, [to]);
    return <Money k={v} signed={signed} />;
};

export class ChinatownIncomeView extends React.Component<{
    players: PublicPlayer[]; myId: string; myMoney: number; year: number; gameId: number; onReady: () => void;
}, {}> {
    public render() {
        const { players, myId, myMoney, year, gameId, onReady } = this.props;
        const me = players.find(p => p.id === myId);
        const last = (p: PublicPlayer) => p.incomeHistory[p.incomeHistory.length - 1] || 0;
        const ranked = [...players].sort((a, b) => last(b) - last(a));
        const best = Math.max(1, ...players.map(last));
        const isNew = fresh(myId, `${gameId}-income${year}`);
        return (
            <div className="ct-income">
                <div className={cx('ct-hero gold', isNew && 'in')}>
                    <span className="ct-hero-title">{year} income</span>
                    {me && <span className="ct-hero-big"><CountUp to={last(me)} run={isNew} signed /></span>}
                    <span className="ct-hero-sub"><Icon id="cash" size={18} bg="#f4c34d" /> You now have {fmtMoney(myMoney)}</span>
                </div>

                <div className="ct-income-cols">
                    {me && (
                        <div className="ct-panel">
                            <h3>Your businesses</h3>
                            <BusinessList businesses={me.lastBusinesses} animate={isNew} />
                        </div>
                    )}
                    <div className="ct-panel">
                        <h3>Everyone</h3>
                        <div className="ct-rank">
                            {ranked.map(p => (
                                <div key={p.id} className="ct-rank-row">
                                    <PlayerChip player={p} me={p.id === myId} small status={p.ready ? 'done' : 'waiting'} />
                                    <span className="ct-bar"><i style={{ width: `${100 * last(p) / best}%`, background: p.accent }} /></span>
                                    <b><Money k={last(p)} /></b>
                                </div>
                            ))}
                        </div>
                        {me && !me.ready
                            ? <button type="button" className="ct-btn primary block" onClick={onReady}>Continue to {year + 1}</button>
                            : <Waiting players={players.filter(p => !p.ready)} />}
                    </div>
                </div>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Final results
// ---------------------------------------------------------------------------

export class ChinatownGameOverView extends React.Component<{
    players: PublicPlayer[]; myId: string; winnerIds: string[]; isHost: boolean; gameId: number;
    onRestart: () => void; onLobby: () => void;
}, {}> {
    public render() {
        const { players, myId, winnerIds, isHost, gameId } = this.props;
        const ranked = [...players].sort((a, b) => ((b.money || 0) - (a.money || 0)) || (b.tilesOnBoard - a.tilesOnBoard));
        const iWon = winnerIds.indexOf(myId) !== -1;
        const winners = players.filter(p => winnerIds.indexOf(p.id) !== -1);
        const top = Math.max(1, ...ranked.map(p => p.money || 0));
        const tied = ranked.length > 1 && (ranked[0].money || 0) === (ranked[1].money || 0);
        const isNew = fresh(myId, `${gameId}-over`, 4000);
        return (
            <div className="ct-gameover">
                <div className={cx('ct-hero red', isNew && 'in')}>
                    <Icon id="trophy" size={46} color="#f4c34d" bg="#c8362b" />
                    <span className="ct-hero-big">{iWon && winners.length === 1 ? 'You win!' : `${winners.map(w => (w.id === myId ? 'You' : w.name)).join(' and ')} ${winners.length > 1 || iWon ? 'win' : 'wins'}`}</span>
                    <span className="ct-hero-sub">{winners[0] ? `${fmtMoney(winners[0].money || 0)} after six years${tied ? ', decided by shops on the street' : ''}` : ''}</span>
                </div>
                <div className="ct-panel">
                    <div className="ct-final">
                        {ranked.map((p, i) => {
                            const won = winnerIds.indexOf(p.id) !== -1;
                            return (
                                <div key={p.id} className={cx('ct-final-row', won && 'won', isNew && 'in')} style={{ '--i': i } as React.CSSProperties}>
                                    <span className="ct-final-rank">{won ? <Icon id="trophy" size={24} color="#b97f0a" bg="#fdf0c6" /> : i + 1}</span>
                                    <div className="ct-final-main">
                                        <div className="ct-final-top"><PlayerChip player={p} me={p.id === myId} /><b><Money k={p.money || 0} /></b></div>
                                        <span className="ct-bar"><i style={{ width: `${Math.round(100 * (p.money || 0) / top)}%`, background: p.accent }} /></span>
                                        <small>{p.tilesOnBoard} shops &middot; income {p.incomeHistory.map(fmtMoney).join(', ')}</small>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {isHost ? (
                        <div className="ct-btns">
                            <button type="button" className="ct-btn primary" onClick={this.props.onRestart}>Play again</button>
                            <button type="button" className="ct-btn" onClick={this.props.onLobby}>Back to lobby</button>
                        </div>
                    ) : <p className="ct-muted">Waiting for the host to start another game.</p>}
                </div>
            </div>
        );
    }
}

/** The lobby's hero: a little street of shops. */
export const StreetHero: React.FC = () => (
    <div className="ct-lobby-hero" aria-hidden="true">
        {(['teahouse', 'florist', 'dimsum', 'restaurant'] as ShopType[]).map((t, i) => (
            <span key={t} style={{ '--i': i } as React.CSSProperties}><ShopTile shop={t} size="md" /></span>
        ))}
    </div>
);
