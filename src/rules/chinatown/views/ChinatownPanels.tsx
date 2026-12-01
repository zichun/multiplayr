/**
 * ChinatownPanels.tsx - Secondary tabs: rules, players, log, income summary, final results.
 */

import * as React from 'react';
import {
    SHOPS, SHOP_TYPES, INCOME_INCOMPLETE, INCOME_COMPLETE, DEAL_TABLE, Board, incomeOf,
    fmtMoney, START_YEAR, ROUNDS, ShopType, Business
} from '../ChinatownData';
import { PublicPlayer, GameEvent, Trade, describeSide } from '../ChinatownGameState';
import { PlayerChip, ShopTile, Money } from './ChinatownBits';

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export class ChinatownRulesView extends React.Component<{}, {}> {
    public render() {
        return (
            <div className="ct-panel ct-rules">
                <section>
                    <h3>Goal</h3>
                    <p>Six years in 1960s Chinatown (1965&ndash;1970). Claim buildings, open shops, and trade
                        hard. The richest player after the sixth year&rsquo;s income wins. Ties go to the player
                        with the most shops on the board.</p>
                </section>

                <section>
                    <h3>Each year</h3>
                    <ol className="ct-steps">
                        <li><strong>Deeds</strong> &mdash; you are dealt building cards in secret and keep some.
                            Kept buildings get your marker.</li>
                        <li><strong>Tiles</strong> &mdash; everyone draws shop tiles. All tiles are shown at the same time.</li>
                        <li><strong>Trade</strong> &mdash; anything goes: buildings (empty or with a shop), tiles and
                            cash, with anyone. Trading ends when everyone taps <em>Done</em>.</li>
                        <li><strong>Build</strong> &mdash; put tiles on your own empty buildings. Shops
                            <strong> never move</strong>, but a shop changes owner when its building is traded.</li>
                        <li><strong>Income</strong> &mdash; every business pays out (table below).</li>
                    </ol>
                </section>

                <section>
                    <h3>Businesses</h3>
                    <p>Touching tiles (side by side, not diagonal) of the <strong>same type</strong> and the
                        <strong> same owner</strong> make one business. Same-type tiles owned by different players are
                        separate businesses. A business is <strong>complete</strong> when it reaches the number on the
                        tile. Extra tiles beyond that start a new business.</p>
                    <div className="ct-table-scroll">
                        <table className="ct-table">
                            <thead>
                                <tr><th>Size</th>{[1, 2, 3, 4, 5, 6].map(n => <th key={n}>{n}</th>)}</tr>
                            </thead>
                            <tbody>
                                <tr><td>Incomplete</td>{[1, 2, 3, 4, 5, 6].map(n => <td key={n}>{n < 6 ? fmtMoney(INCOME_INCOMPLETE[n]) : '—'}</td>)}</tr>
                                <tr className="is-complete"><td>Complete</td>{[1, 2, 3, 4, 5, 6].map(n => <td key={n}>{n >= 3 ? fmtMoney(INCOME_COMPLETE[n]) : '—'}</td>)}</tr>
                            </tbody>
                        </table>
                    </div>
                </section>

                <section>
                    <h3>Shops (tiles in the game)</h3>
                    <div className="ct-tile-row is-wrap">
                        {SHOP_TYPES.map(t => <ShopTile key={t} shop={t} size="sm" caption={`${SHOPS[t].max + 3} tiles`} />)}
                    </div>
                </section>

                <section>
                    <h3>Deeds kept / tiles drawn per year</h3>
                    <div className="ct-table-scroll">
                        <table className="ct-table">
                            <thead>
                                <tr><th>Players</th>{Array.from({ length: ROUNDS }, (_, i) => <th key={i}>{START_YEAR + i}</th>)}</tr>
                            </thead>
                            <tbody>
                                {[3, 4, 5].map(n => (
                                    <tr key={n}>
                                        <td>{n}</td>
                                        {DEAL_TABLE[n].map((r, i) => <td key={i}>{r[1]} of {r[0]} · {r[2]}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="ct-muted">Cells read &ldquo;kept of dealt · tiles drawn&rdquo;. Everyone starts with $50k.
                        Your cash is secret until the end.</p>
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
        <div className="ct-tile-row is-wrap">
            {types.map(t => <ShopTile key={t} shop={t} count={props.hand[t]} size={props.size || 'sm'} />)}
        </div>
    );
}

export class ChinatownPlayersView extends React.Component<{
    players: PublicPlayer[]; board: Board; myId: string; myMoney: number;
}, {}> {
    public render() {
        const { players, board, myId, myMoney } = this.props;
        return (
            <div className="ct-panel ct-players">
                {players.map(p => {
                    const projected = incomeOf(board, p.id);
                    const earned = p.incomeHistory.reduce((a, b) => a + b, 0);
                    return (
                        <div key={p.id} className="ct-player-card" style={{ borderTopColor: p.accent }}>
                            <div className="ct-player-head">
                                <PlayerChip player={p} me={p.id === myId} />
                                {p.id === myId
                                    ? <span className="ct-cash-pill">💵 {fmtMoney(myMoney)}</span>
                                    : <span className="ct-cash-pill is-secret">💵 secret</span>}
                            </div>
                            <div className="ct-stat-grid">
                                <div><span className="ct-stat-n">{p.buildingCount}</span><span className="ct-stat-l">buildings</span></div>
                                <div><span className="ct-stat-n">{p.vacantCount}</span><span className="ct-stat-l">empty</span></div>
                                <div><span className="ct-stat-n">{p.tilesOnBoard}</span><span className="ct-stat-l">shops</span></div>
                                <div><span className="ct-stat-n">{fmtMoney(projected)}</span><span className="ct-stat-l">income/yr</span></div>
                                <div><span className="ct-stat-n">{fmtMoney(earned)}</span><span className="ct-stat-l">earned</span></div>
                            </div>
                            <HandRow hand={p.hand} />
                        </div>
                    );
                })}
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------

export class ChinatownLogView extends React.Component<{
    log: GameEvent[]; trades: Trade[]; players: PublicPlayer[]; round: number;
}, {}> {
    public render() {
        const { log, trades, players, round } = this.props;
        const name = (id: string) => (players.find(p => p.id === id) || { name: 'Player' }).name;
        const done = trades.filter(t => t.status === 'done' && t.round === round);
        return (
            <div className="ct-panel ct-log">
                <h3>Deals this year</h3>
                {done.length === 0 && <p className="ct-muted">No deals yet.</p>}
                {done.map(t => (
                    <div key={t.id} className="ct-log-deal">
                        {t.parties.map(pid => (
                            <div key={pid}><strong>{name(pid)}</strong> gave {describeSide(t.gives[pid])}</div>
                        ))}
                    </div>
                ))}
                <h3>Event log</h3>
                <ul className="ct-log-list">
                    {[...log].reverse().map(e => (
                        <li key={e.id}><span className="ct-log-year">{START_YEAR + e.round - 1}</span>{e.text}</li>
                    ))}
                </ul>
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Business breakdown
// ---------------------------------------------------------------------------

export function BusinessList(props: { businesses: Business[] }) {
    if (!props.businesses.length) return <p className="ct-muted">No shops yet — no income.</p>;
    const sorted = [...props.businesses].sort((a, b) => b.income - a.income);
    return (
        <div className="ct-biz-list">
            {sorted.map((b, i) => (
                <div key={i} className={`ct-biz ${b.complete ? 'is-complete' : ''}`}>
                    <ShopTile shop={b.shop as ShopType} size="sm" />
                    <div className="ct-biz-info">
                        <div className="ct-biz-name">{SHOPS[b.shop].name} · {b.size}/{SHOPS[b.shop].max}</div>
                        <div className="ct-biz-ids">#{b.buildings.join(' #')}</div>
                    </div>
                    <div className="ct-biz-income"><Money k={b.income} /></div>
                </div>
            ))}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Income summary (between rounds)
// ---------------------------------------------------------------------------

export class ChinatownIncomeView extends React.Component<{
    players: PublicPlayer[]; myId: string; myMoney: number; year: number; onReady: () => void;
}, {}> {
    public render() {
        const { players, myId, myMoney, year, onReady } = this.props;
        const me = players.find(p => p.id === myId);
        const ranked = [...players].sort((a, b) =>
            (b.incomeHistory[b.incomeHistory.length - 1] || 0) - (a.incomeHistory[a.incomeHistory.length - 1] || 0));
        const waiting = players.filter(p => !p.ready);
        return (
            <div className="ct-panel ct-income">
                <div className="ct-banner is-gold">
                    <div className="ct-banner-title">{year} income</div>
                    {me && <div className="ct-banner-big"><Money k={me.incomeHistory[me.incomeHistory.length - 1] || 0} signed /></div>}
                    <div className="ct-banner-sub">Cash now {fmtMoney(myMoney)}</div>
                </div>

                {me && <BusinessList businesses={me.lastBusinesses} />}

                <h3>Everyone&rsquo;s income</h3>
                <div className="ct-rank">
                    {ranked.map(p => (
                        <div key={p.id} className="ct-rank-row">
                            <PlayerChip player={p} me={p.id === myId} small status={p.ready ? 'done' : 'waiting'} />
                            <span className="ct-rank-val"><Money k={p.incomeHistory[p.incomeHistory.length - 1] || 0} /></span>
                        </div>
                    ))}
                </div>

                {me && !me.ready ? (
                    <button className="ct-btn is-primary is-block" onClick={onReady}>Continue to {year + 1}</button>
                ) : (
                    <div className="ct-wait">Waiting for {waiting.map(p => p.name).join(', ')}&hellip;</div>
                )}
            </div>
        );
    }
}

// ---------------------------------------------------------------------------
// Final results
// ---------------------------------------------------------------------------

export class ChinatownGameOverView extends React.Component<{
    players: PublicPlayer[]; myId: string; winnerIds: string[]; isHost: boolean;
    onRestart: () => void; onLobby: () => void;
}, {}> {
    public render() {
        const { players, myId, winnerIds, isHost } = this.props;
        const ranked = [...players].sort((a, b) => ((b.money || 0) - (a.money || 0)) || (b.tilesOnBoard - a.tilesOnBoard));
        const iWon = winnerIds.indexOf(myId) !== -1;
        const winners = players.filter(p => winnerIds.indexOf(p.id) !== -1);
        const top = Math.max(1, ...ranked.map(p => p.money || 0));
        return (
            <div className="ct-panel ct-gameover">
                <div className="ct-banner is-red">
                    <div className="ct-banner-title">1970 · Year of the Dog</div>
                    <div className="ct-banner-big">{iWon ? 'You built the biggest fortune!' : `${winners.map(w => w.name).join(' & ')} wins`}</div>
                </div>
                <div className="ct-final">
                    {ranked.map((p, i) => (
                        <div key={p.id} className={`ct-final-row ${winnerIds.indexOf(p.id) !== -1 ? 'is-winner' : ''}`}>
                            <span className="ct-final-rank">{winnerIds.indexOf(p.id) !== -1 ? '🏆' : i + 1}</span>
                            <div className="ct-final-main">
                                <div className="ct-final-top">
                                    <PlayerChip player={p} me={p.id === myId} small />
                                    <strong><Money k={p.money || 0} /></strong>
                                </div>
                                <div className="ct-final-bar"><span style={{ width: `${Math.round(100 * (p.money || 0) / top)}%`, background: p.accent }} /></div>
                                <div className="ct-final-sub">{p.tilesOnBoard} shops · income by year: {p.incomeHistory.map(fmtMoney).join(' · ')}</div>
                            </div>
                        </div>
                    ))}
                </div>
                {isHost ? (
                    <div className="ct-btn-row">
                        <button className="ct-btn is-primary" onClick={this.props.onRestart}>Play again</button>
                        <button className="ct-btn" onClick={this.props.onLobby}>Back to lobby</button>
                    </div>
                ) : (
                    <div className="ct-wait">Waiting for the host&hellip;</div>
                )}
            </div>
        );
    }
}
