/**
 * JaipurViews.tsx — Jaipur screens: lobby, the table (rival, last-move ticker,
 * market, one context-sensitive action bar, your hand and herd, token ladders,
 * earnings), round and game results, scores and settings.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import {
    Card, CardType, EMPTY_STACKS_TO_END, GameStatus, GOODS, Good, HAND_LIMIT, isExpensive,
    MoveRecord, RoundResult, SEALS_TO_WIN, Token
} from '../JaipurGameState';
import { BONUS_RANGE, EMPTY_SELECTION, Plan, planMove, Selection, emptyStacks } from '../JaipurPlan';
import { TYPE_COLORS, TYPE_LABELS, countLabel } from '../JaipurAssets';
import {
    Avatar, Coin, Coins, Dots, fanCardWidth, groupHand, HandFan, Icon, JPCard, JPPlayer, Rupees, Seals,
    TokenDisc, TokenLadder, useWidth
} from './JaipurBits';
import { JaipurRulesView } from './JaipurRules';
import sfx, { isMuted, setMuted } from '../JaipurSound';

// ===========================================================================
// props
// ===========================================================================

interface JaipurMainProps extends ViewPropsInterface {
    gameStatus: GameStatus;
    playerIds: string[];
    currentPlayerId: string;
    market: Card[];
    deckSize: number;
    goodsTokens: { [key in CardType]?: number[] };
    bonusTokensSizes: { '3': number; '4': number; '5': number };
    camelTokenClaimedBy: string | null;
    winnerId: string | null;
    roundNumber: number;
    lastMove: MoveRecord | null;
    roundResults: RoundResult[];

    hand: Card[];
    herd: Card[];
    tokens: Token[];
    seals: number;
    rupeesThisRound: number;

    opponentId: string;
    opponentHandSize: number;
    /** Hidden (null) until the round is scored. */
    opponentHerdSize: number | null;
    opponentTokens: Token[];
    opponentSeals: number;
    opponentRupeesThisRound: number;

    isHost: boolean;
    playerNames: { [playerId: string]: string };
    players: { [playerId: string]: JPPlayer };
    seq: number;
}

interface LobbyProps extends ViewPropsInterface {
    lobbyPlayers?: Array<{ id: string; name: string; accent: string }>;
}

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ===========================================================================
// lobby
// ===========================================================================

function LobbyBody(props: LobbyProps & { host: boolean }) {
    const mp = props.MP;
    const n = (props.lobbyPlayers || []).length;
    return (
        <div className="jp-lobby">
            <div className="jp-lobby-hero">
                <div className="jp-hero-arches">
                    {[...GOODS.slice(0, 3), 'camels' as CardType, ...GOODS.slice(3)].map((t, i) => (
                        <span key={t} className={cx('jp-arch', t === 'camels' && 'tall')}
                            style={{ ['--kind' as any]: TYPE_COLORS[t], animationDelay: `${Math.abs(3 - i) * 0.09}s` }}>
                            <Icon id={`art_${t}`} size={t === 'camels' ? 44 : 32} />
                        </span>
                    ))}
                </div>
                <h2>Jaipur</h2>
                <p>Two merchants, one market. Trade shrewdly, sell at the right moment, and mind your camels.</p>
            </div>
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className={cx('jp-muted', 'jp-lobby-note', n > 2 && 'warn')}>
                {n === 2 ? 'Both merchants are here.' : n < 2 ? 'Jaipur is a duel: one more player is needed.' : `Jaipur is for exactly 2 players; there are ${n} here.`}
            </p>
            {!props.host && <div className="jp-waiting">Waiting for the host to open the market…</div>}
        </div>
    );
}

export class JaipurHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': 'Jaipur',
            'links': {
                'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
                'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
                'rules': { 'icon': 'book', 'label': 'Rules', 'view': <JaipurRulesView /> }
            }
        });
    }
}

export class JaipurClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': 'Jaipur',
            'links': {
                'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
                'rules': { 'icon': 'book', 'label': 'Rules', 'view': <JaipurRulesView /> }
            }
        });
    }
}

// ===========================================================================
// market
// ===========================================================================

const LEAVE_MS = 420;

/** One place in the market. When its card changes, the old one flies off to whoever took it and the new one turns over. */
const MarketSlot: React.FC<{
    card: Card;
    index: number;
    width: number;
    price: number | null;
    selected: boolean;
    dim: boolean;
    towards: 'up' | 'down';
    onTap?: () => void;
}> = ({ card, index, width, price, selected, dim, towards, onTap }) => {
    const prev = React.useRef(card);
    const [ghost, setGhost] = React.useState<{ card: Card; towards: 'up' | 'down' } | null>(null);
    React.useLayoutEffect(() => {
        if (prev.current.id === card.id) return undefined;
        setGhost({ card: prev.current, towards });
        prev.current = card;
        const t = setTimeout(() => setGhost(null), LEAVE_MS);
        return () => clearTimeout(t);
    }, [card.id]);
    return (
        <div className={cx('jp-slot', dim && 'is-dim', selected && 'is-sel')}>
            <div className="jp-slot-card">
                <span key={card.id} className="jp-flip-in" style={{ animationDelay: `${(ghost ? 0.3 : 0) + index * 0.07}s` }}>
                    <JPCard type={card.type} width={width} selected={selected} onClick={onTap} />
                </span>
                {ghost && (
                    <span key={`g${ghost.card.id}`} className={cx('jp-leave', ghost.towards)} aria-hidden="true">
                        <JPCard type={ghost.card.type} width={width} />
                    </span>
                )}
            </div>
            <span className="jp-price">
                {card.type === 'camels'
                    ? <small>herd</small>
                    : price === null ? <small>sold out</small> : <Rupees n={price} size={14} />}
            </span>
        </div>
    );
};

const Market: React.FC<{
    p: JaipurMainProps;
    selected: number[];
    active: boolean;
    onTap: (card: Card) => void;
}> = ({ p, selected, active, onTap }) => {
    const [ref, w] = useWidth<HTMLDivElement>(340);
    const gap = 7;
    const width = Math.max(44, Math.min(96, Math.floor((w - gap * 4) / 5)));
    const takingCamels = p.market.some(c => c.type === 'camels' && selected.includes(c.id));
    const low = p.deckSize <= 5;
    return (
        <div className={cx('jp-panel', 'jp-market', active && 'active')}>
            <div className="jp-awning" aria-hidden="true" />
            <div className="jp-panel-title">
                Market
                <span className={cx('jp-deck', low && 'low')} title="The round ends when the deck can’t refill the market">
                    <Icon id="deck" size={16} color={low ? '#d8452f' : '#7c2f4f'} bg="#fdf6ec" />{p.deckSize}<small>in deck</small>
                </span>
            </div>
            <div className="jp-market-row" ref={ref} style={{ gap }}>
                {p.market.map((card, i) => {
                    const stack = card.type === 'camels' ? [] : p.goodsTokens[card.type] || [];
                    return (
                        <MarketSlot key={i} card={card} index={i} width={width}
                            price={stack.length ? stack[0] : null}
                            selected={selected.includes(card.id)}
                            dim={takingCamels && card.type !== 'camels'}
                            towards={p.lastMove && p.lastMove.playerId === p.MP.clientId ? 'down' : 'up'}
                            onTap={active ? () => onTap(card) : undefined} />
                    );
                })}
            </div>
        </div>
    );
};

// ===========================================================================
// players & ticker
// ===========================================================================

const RivalStrip: React.FC<JaipurMainProps> = (p) => {
    const pl = p.players[p.opponentId];
    const acting = p.gameStatus === GameStatus.Active && p.currentPlayerId === p.opponentId;
    return (
        <div className={cx('jp-rival', acting && 'acting')} style={{ ['--acc' as any]: pl ? pl.accent : '#999' }}>
            <Avatar player={pl} size={34} />
            <span className="jp-rival-name">{pl ? pl.name : 'Opponent'}{acting && <small>trading</small>}</span>
            <span className="jp-rival-hand" title={`${p.opponentHandSize} cards in hand`}>
                {Array.from({ length: p.opponentHandSize }).map((_, i) => <i key={i} />)}
                <b key={p.opponentHandSize}>{p.opponentHandSize}</b>
            </span>
            <span className="jp-stat" title={p.opponentHerdSize === null ? 'Their herd is hidden until the round ends' : 'Camels'}>
                <Coin type="camels" size={20} /><b>{p.opponentHerdSize === null ? '?' : p.opponentHerdSize}</b>
            </span>
            <Rupees n={p.opponentRupeesThisRound} size={20} />
            <Seals n={p.opponentSeals} size={22} />
        </div>
    );
};

const Ticker: React.FC<JaipurMainProps> = (p) => {
    const m = p.lastMove;
    const pl = m ? p.players[m.playerId] : undefined;
    const who = m ? (m.playerId === p.MP.clientId ? 'You' : pl ? pl.name : 'Opponent') : '';
    let body: React.ReactNode = null;
    if (!m) {
        const starter = p.currentPlayerId === p.MP.clientId ? 'You go' : `${p.playerNames[p.currentPlayerId] || 'Opponent'} goes`;
        body = <span className="jp-muted">Round {p.roundNumber}: the market is open. {starter} first.</span>;
    } else if (m.type === 'sell' && m.tokens) {
        const total = sum(m.tokens.map(t => t.value));
        body = (
            <>
                <b>{who}</b> sold <Coins types={m.sold || []} size={20} />
                <span className="jp-tick-tokens">
                    {m.tokens.map((t, i) => (
                        <span key={i} className="jp-tick-pop" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                            <TokenDisc type={t.type} value={t.value} size={22} title={t.isBonus ? 'Bonus token' : undefined} />
                        </span>
                    ))}
                </span>
                <span className="jp-tick-total" style={{ animationDelay: `${0.25 + m.tokens.length * 0.12}s` }}><Rupees n={`+${total}`} size={18} /></span>
            </>
        );
    } else if (m.type === 'exchange') {
        body = (
            <>
                <b>{who}</b> gave <Coins types={m.returned || []} size={20} />
                <Icon id="swap" size={18} color="#a08a94" bg="transparent" /> for <Coins types={m.taken || []} size={20} />
            </>
        );
    } else if (m.taken && m.taken.length) {
        body = <><b>{who}</b> took {m.type === 'take_camels' ? <>{m.taken.length === 1 ? 'a camel' : `${m.taken.length} camels`} </> : null}<Coins types={m.taken} size={20} /></>;
    } else {
        body = <><b>{who}</b> {m.desc}</>;
    }
    return (
        <div className="jp-ticker" key={p.seq} aria-live="polite" style={{ ['--acc' as any]: pl ? pl.accent : '#d9c7b8' }}>
            {body}
        </div>
    );
};

// ===========================================================================
// action bar
// ===========================================================================

const ActionBar: React.FC<{
    p: JaipurMainProps;
    plan: Plan;
    mine: boolean;
    selection: Selection;
    onGo: () => void;
    onClear: () => void;
    onCamels: (n: number) => void;
}> = ({ p, plan, mine, selection, onGo, onClear, onCamels }) => {
    if (!mine) {
        return (
            <div className="jp-action jp-wait">
                <p className="jp-action-hint"><Dots /><span><b>{p.playerNames[p.currentPlayerId] || 'Opponent'}</b> is at the market</span></p>
            </div>
        );
    }

    let what: React.ReactNode = null;
    let sub: React.ReactNode = null;
    let button: React.ReactNode = null;
    let ready = false;
    let tone = '';

    switch (plan.kind) {
        case 'idle':
            return (
                <div className="jp-action mine" key="idle">
                    <p className="jp-action-hint"><span className="jp-turn-dot" /><span><b>Your turn.</b> Tap market cards to take or trade, or your own cards to sell.</span></p>
                </div>
            );
        case 'take':
            ready = plan.ready;
            what = <><Coin type={plan.type} size={30} /><b>Take 1 {TYPE_LABELS[plan.type].toLowerCase()}</b></>;
            sub = plan.reason || 'Pick more market cards to trade for several.';
            button = <><Icon id="take" size={18} color="#ffffff" bg="transparent" />Take</>;
            break;
        case 'camels':
            ready = plan.ready;
            what = <><Coin type="camels" size={30} /><b>Take {plan.count === 1 ? 'the camel' : `all ${plan.count} camels`}</b></>;
            sub = `Your herd grows to ${p.herd.length + plan.count}. ${plan.count} new card${plan.count === 1 ? '' : 's'} will be turned over.`;
            button = <><Icon id="take" size={18} color="#ffffff" bg="transparent" />Take</>;
            tone = 'camel';
            break;
        case 'exchange': {
            ready = plan.ready;
            const missing = Math.max(0, plan.need);
            const spare = p.herd.length - selection.camels;
            const canFill = missing > 0 && plan.taken.length >= 2 && spare >= missing &&
                p.hand.length + selection.camels + missing <= HAND_LIMIT && !plan.ready;
            what = (
                <span className="jp-trade">
                    <span className="jp-trade-side"><small>Give</small><Coins types={plan.given} size={26} />
                        {Array.from({ length: missing }).map((_, i) => <i key={i} className="jp-trade-gap" />)}</span>
                    <Icon id="swap" size={22} color="#7c2f4f" bg="transparent" />
                    <span className="jp-trade-side"><small>Take</small><Coins types={plan.taken} size={26} /></span>
                </span>
            );
            sub = (
                <>
                    {plan.reason || 'A fair swap.'}
                    {canFill && (
                        <button type="button" className="jp-chip" onClick={() => onCamels(selection.camels + missing)}>
                            <Coin type="camels" size={16} />Use {missing === 1 ? 'a camel' : `${missing} camels`}
                        </button>
                    )}
                </>
            );
            button = <><Icon id="swap" size={18} color="#ffffff" bg="transparent" />Trade</>;
            break;
        }
        case 'sell': {
            ready = plan.ready;
            const s = plan.sale;
            if (s) {
                what = (
                    <>
                        <span className="jp-sale-tokens">
                            {s.tokens.map((v, i) => <TokenDisc key={i} type={s.type} value={v} size={28} className="jp-pop" />)}
                            {s.bonus && <TokenDisc type={`bonus${s.bonus}`} value={BONUS_RANGE[s.bonus]} size={28} className="wide jp-pop" title="Random bonus" />}
                        </span>
                        <Rupees n={s.bonus ? `${s.total}+` : s.total} size={22} className="big" />
                    </>
                );
                sub = plan.reason || (s.endsRound
                    ? <span className="jp-warn"><Icon id="hourglass" size={15} color="#d8452f" />This empties a third stack and ends the round.</span>
                    : s.tokens.length < s.count
                        ? `Only ${s.tokens.length} token${s.tokens.length === 1 ? '' : 's'} left for ${s.count} cards.`
                        : s.bonus ? `Includes a ${s.bonus === '5' ? '5+' : s.bonus}-card bonus.` : `Sell 3 or more at once for a bonus.`);
                button = <>Sell {countLabel(s.type, s.count)}</>;
            } else {
                what = <b>That isn&rsquo;t a sale yet</b>;
                sub = plan.reason;
                button = <>Sell</>;
            }
            tone = 'sell';
            break;
        }
    }

    return (
        <div className={cx('jp-action', 'mine', 'planned', tone, ready && 'ready')} key={plan.kind}>
            <div className="jp-action-text">
                <div className="jp-action-what">{what}</div>
                <div className={cx('jp-action-sub', !ready && 'block')}>{sub}</div>
            </div>
            <div className="jp-action-btns">
                <button type="button" className="jp-btn icon" onClick={onClear} title="Clear selection" aria-label="Clear selection">
                    <Icon id="cross" size={16} color="#8a7480" bg="transparent" />
                </button>
                <button type="button" className={cx('jp-btn', 'primary', 'big')} disabled={!ready} onClick={onGo}>{button}</button>
            </div>
        </div>
    );
};

// ===========================================================================
// hand & herd
// ===========================================================================

const HandPanel: React.FC<{
    p: JaipurMainProps;
    mine: boolean;
    selection: Selection;
    takenTypes: CardType[];
    onToggle: (id: number) => void;
    onAll: (type: Good) => void;
    onCamels: (n: number) => void;
}> = ({ p, mine, selection, takenTypes, onToggle, onAll, onCamels }) => {
    const [ref, w] = useWidth<HTMLDivElement>(340);
    const me = p.players[p.MP.clientId];
    const groups = groupHand(p.hand);
    const gap = 12;
    const width = fanCardWidth(w, groups.length, p.hand.length, gap);
    const full = p.hand.length >= HAND_LIMIT;
    const offered = Math.min(selection.camels, p.herd.length);
    const locked = takenTypes.includes('camels');
    return (
        <div className={cx('jp-panel', 'jp-hand', mine && 'active')} style={{ ['--acc' as any]: me ? me.accent : '#999' }}>
            <div className="jp-hand-head">
                <Avatar player={me} size={34} />
                <span className="jp-hand-title">
                    Your hand
                    <span className={cx('jp-limit', full && 'full')} title={`${p.hand.length} of ${HAND_LIMIT} goods`}>
                        {Array.from({ length: HAND_LIMIT }).map((_, i) => <i key={i} className={i < p.hand.length ? 'on' : ''} />)}
                        <b>{p.hand.length}/{HAND_LIMIT}</b>
                    </span>
                </span>
                <Rupees n={p.rupeesThisRound} size={24} className="big" />
                <Seals n={p.seals} size={28} />
            </div>
            <div className="jp-hand-row" ref={ref} style={{ gap }}>
                {groups.length === 0 && <p className="jp-note">No goods in hand</p>}
                {groups.map(g => {
                    const stack = p.goodsTokens[g.type] || [];
                    return (
                        <HandFan key={g.type} type={g.type} cards={g.cards} width={width} selected={selection.hand}
                            dim={mine && (locked || takenTypes.includes(g.type))}
                            onToggle={mine ? onToggle : undefined}
                            onAll={mine ? () => onAll(g.type) : undefined}>
                            <span className="jp-price" title={stack.length ? `The next token is worth ${stack[0]}` : 'No tokens left'}>
                                {stack.length ? <Rupees n={stack[0]} size={14} /> : <small>sold out</small>}
                                {isExpensive(g.type) && g.cards.length === 1 && <small>min 2</small>}
                            </span>
                        </HandFan>
                    );
                })}
            </div>
            <div className={cx('jp-herd', offered > 0 && 'on', mine && locked && 'is-dim')}>
                <span className="jp-herd-count">
                    <Coin type="camels" size={34} />
                    <span><b key={p.herd.length}>{p.herd.length}</b> camel{p.herd.length === 1 ? '' : 's'} in your herd</span>
                </span>
                {mine && p.herd.length > 0 && !locked && (
                    <span className="jp-stepper">
                        <small>{offered ? `offering ${offered}` : 'offer in a trade'}</small>
                        <button type="button" className="jp-btn icon" disabled={offered === 0} onClick={() => onCamels(offered - 1)} aria-label="Offer one camel fewer">−</button>
                        <b>{offered}</b>
                        <button type="button" className="jp-btn icon" disabled={offered >= p.herd.length} onClick={() => onCamels(offered + 1)} aria-label="Offer one more camel">+</button>
                    </span>
                )}
            </div>
        </div>
    );
};

// ===========================================================================
// tokens & earnings
// ===========================================================================

const TokenPanel: React.FC<{ p: JaipurMainProps; plan: Plan }> = ({ p, plan }) => {
    const empties = emptyStacks(p.goodsTokens);
    const sale = plan.kind === 'sell' ? plan.sale : null;
    return (
        <div className="jp-panel jp-tokens">
            <div className="jp-panel-title">
                Tokens
                <span className={cx('jp-ends', empties >= EMPTY_STACKS_TO_END - 1 && 'low')} title="The round ends when three stacks are empty">
                    <Icon id="hourglass" size={15} color={empties >= EMPTY_STACKS_TO_END - 1 ? '#d8452f' : '#a08a94'} />
                    {Array.from({ length: EMPTY_STACKS_TO_END }).map((_, i) => <i key={i} className={i < empties ? 'on' : ''} />)}
                    <small>{empties}/{EMPTY_STACKS_TO_END} empty</small>
                </span>
            </div>
            <div className="jp-ladders">
                {GOODS.map(g => (
                    <TokenLadder key={g} type={g} left={p.goodsTokens[g] || []} min={isExpensive(g)}
                        highlight={sale && sale.type === g ? sale.tokens.length : 0} />
                ))}
            </div>
            <div className="jp-bonuses">
                {(['3', '4', '5'] as const).map(k => (
                    <span key={k} className={cx('jp-bonus', p.bonusTokensSizes[k] === 0 && 'empty', !!sale && sale.bonus === k && 'hl')}
                        title={`Sell ${k === '5' ? '5 or more' : k} at once: a random ${BONUS_RANGE[k]} rupees. ${p.bonusTokensSizes[k]} left.`}>
                        <TokenDisc type={`bonus${k}`} value={k === '5' ? '5+' : k} size={30} />
                        <span><b>{BONUS_RANGE[k]}</b><small>{p.bonusTokensSizes[k]} left</small></span>
                    </span>
                ))}
            </div>
        </div>
    );
};

interface Earned { type: string; mine: number[]; theirs: number[] }

const TOKEN_KINDS: string[] = [...GOODS, 'bonus3', 'bonus4', 'bonus5', 'camel'];

function earnings(mine: Token[], theirs: Token[]): Earned[] {
    const pick = (ts: Token[], type: string) => (ts || []).filter(t => t.type === type).map(t => t.value);
    return TOKEN_KINDS.map(type => ({ type, mine: pick(mine, type), theirs: pick(theirs, type) }))
        .filter(e => e.mine.length || e.theirs.length);
}

function kindLabel(type: string): string {
    if (type === 'camel') return 'Most camels';
    if (type.startsWith('bonus')) return `${type.slice(5) === '5' ? '5+' : type.slice(5)}-card bonus`;
    return TYPE_LABELS[type as CardType];
}

/** Side-by-side earnings: your tokens on the left, your rival's on the right. */
const Ledger: React.FC<{ p: JaipurMainProps; cascade?: boolean }> = ({ p, cascade }) => {
    const rows = earnings(p.tokens, p.opponentTokens);
    const delay = (i: number) => cascade ? { animationDelay: `${0.25 + i * 0.12}s` } : undefined;
    return (
        <div className={cx('jp-ledger', cascade && 'cascade')}>
            <div className="jp-ledger-row head">
                <span><Avatar player={p.players[p.MP.clientId]} size={22} />You</span>
                <span />
                <span>{p.playerNames[p.opponentId] || 'Opponent'}<Avatar player={p.players[p.opponentId]} size={22} /></span>
            </div>
            {rows.length === 0 && <p className="jp-note">Nothing sold yet this round</p>}
            {rows.map((r, i) => (
                <div key={r.type} className="jp-ledger-row" style={delay(i)} title={kindLabel(r.type)}>
                    <span className="l">
                        <b>{r.mine.length ? sum(r.mine) : '–'}</b>
                        <span className="jp-ledger-discs">{r.mine.map((v, j) => <TokenDisc key={j} type={r.type} value={v} size={20} />)}</span>
                    </span>
                    <span className="m">{r.type === 'camel'
                        ? <Coin type="camels" size={24} />
                        : r.type.startsWith('bonus')
                            ? <TokenDisc type={r.type} value={r.type.slice(5) === '5' ? '5+' : r.type.slice(5)} size={24} className="ghost" />
                            : <Coin type={r.type as CardType} size={24} />}</span>
                    <span className="r">
                        <span className="jp-ledger-discs">{r.theirs.map((v, j) => <TokenDisc key={j} type={r.type} value={v} size={20} />)}</span>
                        <b>{r.theirs.length ? sum(r.theirs) : '–'}</b>
                    </span>
                </div>
            ))}
            <div className="jp-ledger-row total" style={delay(rows.length)}>
                <span className="l"><Rupees n={p.rupeesThisRound} size={22} /></span>
                <span className="m">total</span>
                <span className="r"><Rupees n={p.opponentRupeesThisRound} size={22} /></span>
            </div>
        </div>
    );
};

// ===========================================================================
// arena
// ===========================================================================

interface ArenaState { selection: Selection }

class JaipurArenaView extends React.Component<JaipurMainProps, ArenaState> {
    state: ArenaState = { selection: EMPTY_SELECTION };

    componentDidUpdate(prev: JaipurMainProps) {
        if (prev.seq !== this.props.seq || prev.currentPlayerId !== this.props.currentPlayerId) {
            this.setState({ selection: EMPTY_SELECTION });
        }
    }

    private mine(): boolean {
        return this.props.gameStatus === GameStatus.Active && this.props.currentPlayerId === this.props.MP.clientId;
    }

    private plan(): Plan {
        const p = this.props;
        return planMove({
            market: p.market, hand: p.hand, herdSize: p.herd.length,
            tokens: p.goodsTokens, bonuses: p.bonusTokensSizes, selection: this.state.selection
        });
    }

    private select(patch: Partial<Selection>) {
        sfx.tap();
        this.setState(s => ({ selection: { ...s.selection, ...patch } }));
    }

    private tapMarket = (card: Card) => {
        const { market } = this.props;
        const sel = this.state.selection;
        const on = sel.market.includes(card.id);
        if (card.type === 'camels') {
            // Camels come as a herd, and never mix with anything else
            const ids = market.filter(c => c.type === 'camels').map(c => c.id);
            this.select({ market: on ? [] : ids, hand: [], camels: 0 });
            return;
        }
        const goods = sel.market.filter(id => market.find(c => c.id === id)?.type !== 'camels');
        const next = on ? goods.filter(id => id !== card.id) : [...goods, card.id];
        // A kind being taken can't also be given
        const takenTypes = market.filter(c => next.includes(c.id)).map(c => c.type);
        const hand = sel.hand.filter(id => {
            const c = this.props.hand.find(h => h.id === id);
            return !!c && !takenTypes.includes(c.type);
        });
        this.select({ market: next, hand });
    };

    private tapHand = (id: number) => {
        const { hand } = this.state.selection;
        this.select({ hand: hand.includes(id) ? hand.filter(x => x !== id) : [...hand, id] });
    };

    private tapAll = (type: Good) => {
        const ids = this.props.hand.filter(c => c.type === type).map(c => c.id);
        const { hand, market } = this.state.selection;
        const rest = hand.filter(id => !ids.includes(id));
        if (ids.every(id => hand.includes(id))) this.select({ hand: rest });
        // With nothing picked in the market this is a sale, so start it afresh
        else if (market.length === 0) this.select({ hand: ids, camels: 0 });
        else this.select({ hand: [...rest, ...ids] });
    };

    private setCamels = (n: number) => this.select({ camels: Math.max(0, Math.min(this.props.herd.length, n)) });

    private clear = () => this.select(EMPTY_SELECTION);

    private go = () => {
        const mp = this.props.MP;
        const { market, hand, camels } = this.state.selection;
        const plan = this.plan();
        switch (plan.kind) {
            case 'take':
                if (plan.ready) mp.takeSingleGood(market[0]);
                break;
            case 'camels':
                if (plan.ready) mp.takeAllCamels();
                break;
            case 'exchange':
                if (plan.ready) {
                    mp.exchangeGoods(market, [
                        ...hand.map(id => ({ id, from: 'hand' })),
                        ...this.props.herd.slice(0, camels).map(c => ({ id: c.id, from: 'herd' }))
                    ]);
                }
                break;
            case 'sell':
                if (plan.ready && plan.sale) mp.sellGoods(plan.sale.type, hand);
                break;
        }
    };

    render() {
        const p = this.props;
        const mine = this.mine();
        const { selection } = this.state;
        const plan: Plan = mine ? this.plan() : { kind: 'idle' };
        const takenTypes = p.market.filter(c => selection.market.includes(c.id)).map(c => c.type);
        return (
            <div className="jp-arena">
                <div className="jp-main">
                    <div className="jp-col jp-col-play">
                        <RivalStrip {...p} />
                        <Ticker {...p} />
                        <Market p={p} selected={selection.market} active={mine} onTap={this.tapMarket} />
                        <ActionBar p={p} plan={plan} mine={mine} selection={selection}
                            onGo={this.go} onClear={this.clear} onCamels={this.setCamels} />
                        <HandPanel p={p} mine={mine} selection={selection} takenTypes={takenTypes}
                            onToggle={this.tapHand} onAll={this.tapAll} onCamels={this.setCamels} />
                    </div>
                    <div className="jp-col jp-col-side">
                        <TokenPanel p={p} plan={plan} />
                        <div className="jp-panel">
                            <div className="jp-panel-title">Earnings this round</div>
                            <Ledger p={p} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }
}

// ===========================================================================
// results
// ===========================================================================

/** How a round was decided, when it took more than counting rupees. */
function tieBreak(res: RoundResult, a: string, b: string): string | null {
    const x = res.scores[a], y = res.scores[b];
    if (!x || !y || x.rupees !== y.rupees) return null;
    if (x.bonusTokenCount !== y.bonusTokenCount) return 'Level on rupees, decided by bonus tokens.';
    if (x.goodsTokenCount !== y.goodsTokenCount) return 'Level on rupees and bonuses, decided by goods tokens.';
    return 'Level on everything, so no seal is awarded.';
}

const History: React.FC<JaipurMainProps> = (p) => {
    const me = p.MP.clientId;
    return (
        <div className="jp-history">
            {p.roundResults.map(r => {
                const a = r.scores[me], b = r.scores[p.opponentId];
                return (
                    <div key={r.roundNumber} className="jp-history-row">
                        <span className="jp-history-n">Round {r.roundNumber}</span>
                        <span className={cx('side', r.winnerId === me && 'won')}>
                            {r.winnerId === me && <Icon id="seal" size={20} />}<Rupees n={a ? a.rupees : 0} size={16} />
                            <small><Coin type="camels" size={14} />{a ? a.camels : 0}</small>
                        </span>
                        <span className="vs">{r.winnerId ? 'vs' : 'tied'}</span>
                        <span className={cx('side', r.winnerId === p.opponentId && 'won')}>
                            {r.winnerId === p.opponentId && <Icon id="seal" size={20} />}<Rupees n={b ? b.rupees : 0} size={16} />
                            <small><Coin type="camels" size={14} />{b ? b.camels : 0}</small>
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

const SealRace: React.FC<JaipurMainProps & { fresh?: string | null }> = (p) => (
    <div className="jp-race">
        {[p.MP.clientId, p.opponentId].map(id => {
            const mine = id === p.MP.clientId;
            return (
                <div key={id} className="jp-race-side" style={{ ['--acc' as any]: p.players[id] ? p.players[id].accent : '#999' }}>
                    <Avatar player={p.players[id]} size={30} />
                    <b>{mine ? 'You' : p.playerNames[id] || 'Opponent'}</b>
                    <Seals n={mine ? p.seals : p.opponentSeals} size={40} fresh={p.fresh === id} />
                </div>
            );
        })}
    </div>
);

const Confetti: React.FC = () => (
    <div className="jp-confetti" aria-hidden="true">
        {Array.from({ length: 22 }).map((_, i) => (
            <i key={i} style={{
                left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.22}s`,
                background: Object.values(TYPE_COLORS)[i % 7]
            }} />
        ))}
    </div>
);

const ResultView: React.FC<JaipurMainProps> = (p) => {
    const me = p.MP.clientId;
    const over = p.gameStatus === GameStatus.GameOver;
    const res = p.roundResults[p.roundResults.length - 1];
    const winner = over ? p.winnerId : res ? res.winnerId : null;
    const won = winner === me;
    const name = (id: string | null) => (id && p.playerNames[id]) || 'Opponent';
    const title = over
        ? (won ? 'You win the game' : `${name(winner)} wins the game`)
        : !winner ? 'A tied round' : won ? 'You win the round' : `${name(winner)} wins the round`;
    const note = res ? tieBreak(res, me, p.opponentId) : null;
    const gap = Math.abs(p.rupeesThisRound - p.opponentRupeesThisRound);
    const ends = emptyStacks(p.goodsTokens) >= EMPTY_STACKS_TO_END ? 'Three token stacks are empty.' : 'The deck ran out.';
    return (
        <div className="jp-over">
            {over && won && <Confetti />}
            <div className={cx('jp-panel', 'jp-over-hero', !winner ? 'tied' : won ? 'won' : 'lost')}
                style={{ ['--acc' as any]: winner && p.players[winner] ? p.players[winner].accent : '#c9b9ad' }}>
                <span className="jp-over-icon"><Icon id={winner ? 'seal' : 'seal_empty'} size={84} className="jp-stamp" /></span>
                <div>
                    <small>{over ? 'Game over' : `Round ${p.roundNumber}`}</small>
                    <h2>{title}</h2>
                    <p>{ends} {note || (gap > 0 ? `${res && res.winnerId === me ? 'You were' : `${name(res ? res.winnerId : null)} was`} ${gap} rupee${gap === 1 ? '' : 's'} richer${over ? ' in the last round' : ''}.` : '')}</p>
                </div>
            </div>
            <SealRace {...p} fresh={res ? res.winnerId : null} />
            {p.isHost ? (
                <div className="jp-actions">
                    {over
                        ? <>
                            <button type="button" className="jp-btn primary big" onClick={() => p.MP.restartGame()}>Play again</button>
                            <button type="button" className="jp-btn ghost" onClick={() => p.MP.backToLobby()}>Back to lobby</button>
                        </>
                        : <button type="button" className="jp-btn primary big" onClick={() => p.MP.nextRound()}>Start round {p.roundNumber + 1}</button>}
                </div>
            ) : (
                <p className="jp-note"><Dots />{over ? 'Waiting for the host to play again' : 'Waiting for the host to start the next round'}</p>
            )}
            <div className="jp-panel">
                <div className="jp-panel-title">{over ? 'Last round' : 'The takings'}</div>
                <Ledger p={p} cascade={true} />
                {res && (
                    <p className="jp-note camel">
                        <Coin type="camels" size={20} />
                        {res.camelTokenWinner
                            ? <span><b>{res.camelTokenWinner === me ? 'You' : name(res.camelTokenWinner)}</b> had more camels, {Math.max(p.herd.length, p.opponentHerdSize || 0)} to {Math.min(p.herd.length, p.opponentHerdSize || 0)}.</span>
                            : <span>Both herds had {p.herd.length}, so nobody takes the camel token.</span>}
                    </p>
                )}
            </div>
            {p.roundResults.length > 1 && (
                <div className="jp-panel">
                    <div className="jp-panel-title">All rounds</div>
                    <History {...p} />
                </div>
            )}
        </div>
    );
};

const ScoresView: React.FC<JaipurMainProps> = (p) => (
    <div className="jp-over">
        <SealRace {...p} />
        <div className="jp-panel">
            <div className="jp-panel-title">Rounds</div>
            {p.roundResults.length === 0
                ? <p className="jp-note">No rounds finished yet. The first to {SEALS_TO_WIN} seals wins.</p>
                : <History {...p} />}
        </div>
    </div>
);

// ===========================================================================
// main page
// ===========================================================================

class SettingsView extends React.Component<{ isHost: boolean; MP: any }, { muted: boolean }> {
    state = { muted: isMuted() };
    render() {
        return (
            <div className="jp-settings">
                <button type="button" className="jp-btn ghost" onClick={() => { setMuted(!this.state.muted); this.setState({ muted: !this.state.muted }); }}>
                    {this.state.muted ? 'Unmute sounds' : 'Mute sounds'}
                </button>
                {this.props.isHost && (
                    <>
                        <button type="button" className="jp-btn" onClick={() => this.props.MP.restartGame()}>Restart game</button>
                        <button type="button" className="jp-btn ghost" onClick={() => this.props.MP.backToLobby()}>Back to lobby</button>
                    </>
                )}
            </div>
        );
    }
}

export class JaipurMainPage extends React.Component<JaipurMainProps, {}> {
    private timers: any[] = [];

    componentDidUpdate(prev: JaipurMainProps) {
        const p = this.props;
        if (p.seq === prev.seq) return;
        const me = p.MP.clientId;
        const later = (fn: () => void, ms: number) => this.timers.push(setTimeout(fn, ms));
        const m = p.lastMove;
        if (m && (!prev.lastMove || prev.lastMove.moveId !== m.moveId)) {
            if (m.type === 'take_single') sfx.take();
            else if (m.type === 'take_camels') sfx.camels((m.taken || []).length);
            else if (m.type === 'exchange') sfx.swap();
            else if (m.type === 'sell') {
                const ts = m.tokens || [];
                sfx.coins(ts.filter(t => !t.isBonus).length, ts.some(t => t.isBonus));
            }
        }
        if (p.gameStatus === GameStatus.Active) {
            if (p.currentPlayerId === me) later(() => sfx.turn(), 700);
        } else {
            later(() => sfx.seal(), 500);
            if (p.gameStatus === GameStatus.GameOver) later(() => (p.winnerId === me ? sfx.fanfare() : sfx.lose()), 900);
        }
    }

    componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    public render() {
        const p = this.props;
        const mp = p.MP;
        const active = p.gameStatus === GameStatus.Active;
        const attention = active && p.currentPlayerId === mp.clientId;

        const links: any = {
            'home': {
                'icon': 'gamepad',
                'label': active ? 'Market' : 'Result',
                'view': active ? <JaipurArenaView {...p} /> : <ResultView {...p} />
            },
            'stats': { 'icon': 'trophy', 'label': 'Scores', 'view': <ScoresView {...p} /> },
            'rules': { 'icon': 'book', 'label': 'Rules', 'view': <JaipurRulesView /> },
            'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <SettingsView isHost={p.isHost} MP={mp} /> }
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': 'Jaipur',
            'topBarContent': (
                <span className="jp-topbar">
                    <span title="Round">Round {p.roundNumber}</span>
                    <span title="Your rupees this round"><Icon id="rupee" size={16} />{p.rupeesThisRound}</span>
                </span>
            ),
            'roomClassName': attention ? 'attention-bg' : ''
        });
    }
}
