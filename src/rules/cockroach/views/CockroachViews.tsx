/**
 * CockroachViews.tsx — Cockroach Poker: Royal screens: lobby, the table
 * (status banner, pass composer, card-in-transit stage, result reveal,
 * substitute panel, seats with tallies, your hand), game over and settings.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { GameStatus, Card, Claim, PassRecord, ResolutionDetails, SPECIES_LIST } from '../CockroachGameState';
import { CLAIMS, KIND_LABELS, cardName, cardKind, tableauKind } from '../CockroachAssets';
import {
    CPPlayer, Icon, Coin, KindTag, CPCard, HandGroup, groupHand, HandStack, Avatar, Who,
    tableauCounts, TallyChip, ClaimPicker, HonestyTag
} from './CockroachBits';
import { CockroachRulesView } from './CockroachRules';
import sfx, { isMuted, setMuted } from '../CockroachSound';

// ===========================================================================
// props
// ===========================================================================

interface CockroachMainProps extends ViewPropsInterface {
    gameStatus: GameStatus;
    playerIds: string[];
    currentPlayerId: string;
    lastSenderId: string | null;
    receiverId: string | null;
    currentCard: Card | null;
    currentClaim: Claim | null;
    passingChain: PassRecord[];
    penaltyPileSize: number;
    penaltyTopCard: Card | null;
    tableaus: { [playerId: string]: Card[] };
    hand: Card[];
    handSizes: { [playerId: string]: number };
    loserId: string | null;
    resolutionDetails: ResolutionDetails | null;
    variant2Player: boolean;
    isHost: boolean;
    playerNames: { [playerId: string]: string };
    players: { [playerId: string]: CPPlayer };
    seq: number;
    /** The current receiver has looked at the card, and so must pass it on. */
    peeked: boolean;
}

interface LobbyProps extends ViewPropsInterface {
    lobbyPlayers?: Array<{ id: string; name: string; accent: string }>;
}

const plural = (label: string, n: number) => n === 1 ? label : label === 'Fly' ? 'Flies' : `${label}s`;

// ===========================================================================
// lobby
// ===========================================================================

function LobbyBody(props: LobbyProps & { host: boolean }) {
    const mp = props.MP;
    const n = (props.lobbyPlayers || []).length;
    return (
        <div className="cp-lobby">
            <div className="cp-lobby-hero">
                <div className="cp-hero-critters">
                    {SPECIES_LIST.map((sp, i) => (
                        <span key={sp} className="cp-hero-face" style={{ animationDelay: `${i * 0.09}s` }}>
                            <Coin kind={sp} size={44} />
                        </span>
                    ))}
                </div>
                <h2>Cockroach Poker</h2>
                <p>Royal edition. Pass critters face-down, lie with a straight face, and don&rsquo;t be the one who
                    ends up with four of a kind.</p>
            </div>
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className="cp-muted cp-lobby-note">
                {n} player{n === 1 ? '' : 's'} · plays 2–6
                {n === 2 ? ' · 2-player rules: no passing on, 5 of a kind loses' : ''}
                {n > 6 ? ' · too many players for one table' : ''}
            </p>
            {!props.host && <div className="cp-waiting">Waiting for the host to deal…</div>}
        </div>
    );
}

export class CockroachHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': 'Cockroach Poker',
            'links': {
                'home': { 'icon': 'home', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={true} /> },
                'clients': { 'icon': 'users', 'label': 'Players', 'view': mp.getPluginView('lobby', 'host-roommanagement') },
                'rules': { 'icon': 'book', 'label': 'Rules', 'view': <CockroachRulesView /> }
            }
        });
    }
}

export class CockroachClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'gameName': 'Cockroach Poker',
            'links': {
                'home': { 'icon': 'id-card', 'label': 'Lobby', 'view': <LobbyBody {...this.props} host={false} /> },
                'rules': { 'icon': 'book', 'label': 'Rules', 'view': <CockroachRulesView /> }
            }
        });
    }
}

// ===========================================================================
// shared helpers
// ===========================================================================

/** Who called the last challenge (the final receiver of the chain). */
function lastDecider(p: CockroachMainProps): string | null {
    const res = p.resolutionDetails;
    if (!res) return null;
    const chain = p.passingChain || [];
    if (chain.length) return chain[chain.length - 1].receiverId;
    return res.guessedCorrectly ? null : res.loserId;
}

function threshold(p: CockroachMainProps) { return p.variant2Player ? 5 : 4; }

function losingKind(p: CockroachMainProps, id: string): Claim | null {
    const counts = tableauCounts(p.tableaus[id] || []);
    const t = threshold(p);
    return (CLAIMS.find(k => (counts[k] || 0) >= t) as Claim) || null;
}

const Pill: React.FC<{ truth: boolean }> = ({ truth }) => (
    <span className={['cp-pill', truth ? 'true' : 'false'].join(' ')}>
        <Icon id={truth ? 'check' : 'cross'} size={11} color="#ffffff" />{truth ? 'True' : 'False'}
    </span>
);

/** Choose-a-player chips. Shows how many of the claimed kind each target already has. */
const TargetRow: React.FC<{
    ids: string[];
    value: string | null;
    onChange: (id: string) => void;
    p: CockroachMainProps;
    claim: Claim | null;
}> = ({ ids, value, onChange, p, claim }) => (
    <div className="cp-targets">
        {ids.map(id => {
            const pl = p.players[id];
            const n = claim ? (tableauCounts(p.tableaus[id] || [])[claim] || 0) : 0;
            const danger = claim && n >= threshold(p) - 1;
            return (
                <button key={id} type="button" className={['cp-target', value === id ? 'on' : ''].join(' ')}
                    style={{ ['--acc' as any]: pl ? pl.accent : '#999' }} onClick={() => onChange(id)}>
                    <Avatar player={pl} size={26} />
                    <span className="cp-target-name">{pl ? pl.name : 'Player'}</span>
                    {claim && (
                        <span className={['cp-target-has', danger ? 'danger' : ''].join(' ')} title={`${pl?.name} has ${n} ${plural(KIND_LABELS[claim], n)}`}>
                            <Coin kind={claim} size={14} />{n}
                        </span>
                    )}
                </button>
            );
        })}
    </div>
);

// ===========================================================================
// arena
// ===========================================================================

interface ArenaState {
    selKey: string | null;
    target: string | null;
    claim: Claim | null;
    subPicks: { [key: string]: number };
}

const FRESH: ArenaState = { selKey: null, target: null, claim: null, subPicks: {} };

class CockroachArenaView extends React.Component<CockroachMainProps, ArenaState> {
    constructor(props: CockroachMainProps) {
        super(props);
        this.state = { ...FRESH };
    }

    componentDidUpdate(prev: CockroachMainProps) {
        if (prev.seq !== this.props.seq || prev.currentPlayerId !== this.props.currentPlayerId ||
            prev.gameStatus !== this.props.gameStatus) {
            this.setState({ ...FRESH });
        }
    }

    private me() { return this.props.MP.clientId; }
    private nameOf = (id: string | null) => (id && this.props.players[id] ? this.props.players[id].name : 'Someone');

    // ---- derived ----

    private groups(): HandGroup[] { return groupHand(this.props.hand || []); }

    private selectedCard(): Card | null {
        const g = this.groups().find(x => x.key === this.state.selKey);
        return g ? g.cards[0] : null;
    }

    private validPassOn(): string[] {
        const { playerIds, passingChain } = this.props;
        const me = this.me();
        return playerIds.filter(id => id !== me &&
            !passingChain.some(r => r.senderId === id || r.receiverId === id));
    }

    private canPassOn(): boolean {
        return !this.props.variant2Player && this.validPassOn().length > 0;
    }

    /** Kinds that would knock out at least one opponent (they sit at threshold - 1). */
    private lethalKinds(): Set<Claim> {
        const out = new Set<Claim>();
        const t = threshold(this.props);
        for (const id of this.props.playerIds) {
            if (id === this.me()) continue;
            const counts = tableauCounts(this.props.tableaus[id] || []);
            for (const k of CLAIMS) if ((counts[k] || 0) >= t - 1) out.add(k);
        }
        return out;
    }

    private subNeed(): { matching: boolean; need: number; claim: Claim | null } {
        const res = this.props.resolutionDetails;
        const hand = this.props.hand || [];
        const claim = res ? res.claim : null;
        const matching = !!claim && claim !== 'royal' && hand.some(c => c.type === 'animal' && c.species === claim);
        return { matching, need: matching ? 1 : Math.min(2, hand.length), claim };
    }

    private subTotal(): number {
        return Object.values(this.state.subPicks).reduce((a, b) => a + b, 0);
    }

    // ---- actions ----

    private tapStack = (g: HandGroup) => {
        const { gameStatus } = this.props;
        const mine = this.props.currentPlayerId === this.me();
        if (!mine) return;
        if (gameStatus === GameStatus.NewRound) {
            sfx.tap();
            this.setState({ selKey: this.state.selKey === g.key ? null : g.key });
        } else if (gameStatus === GameStatus.SpecialResolution) {
            const { need } = this.subNeed();
            const picks = { ...this.state.subPicks };
            const cur = picks[g.key] || 0;
            if (cur > 0 && (this.subTotal() >= need || cur >= g.cards.length)) {
                delete picks[g.key];
            } else if (this.subTotal() < need && cur < g.cards.length) {
                picks[g.key] = cur + 1;
            } else {
                return;
            }
            sfx.tap();
            this.setState({ subPicks: picks });
        }
    };

    private pass = () => {
        const card = this.selectedCard();
        const { target, claim } = this.state;
        if (!card || !target || !claim) return;
        sfx.pass();
        this.props.MP.passCard(target, card.id, claim);
    };

    private passOn = () => {
        const { target, claim } = this.state;
        if (!target || !claim) return;
        sfx.pass();
        this.props.MP.passCard(target, null, claim);
    };

    private decide = (guess: boolean) => {
        sfx.tap();
        this.props.MP.decideCard(guess);
    };

    private peek = () => {
        sfx.flip();
        this.props.MP.peekCard();
    };

    private placeSubstitutes = () => {
        const ids: number[] = [];
        for (const g of this.groups()) {
            const n = this.state.subPicks[g.key] || 0;
            g.cards.slice(0, n).forEach(c => ids.push(c.id));
        }
        sfx.place();
        this.props.MP.resolveSpecial(ids);
    };

    // ---- status banner ----

    private renderBanner() {
        const p = this.props;
        const me = this.me();
        const actor = p.gameStatus === GameStatus.CardPassed ? p.receiverId : p.currentPlayerId;
        const mine = actor === me;
        const claim = p.currentClaim;
        let text: React.ReactNode = null;
        let icon = 'hand';
        switch (p.gameStatus) {
            case GameStatus.NewRound:
                text = mine ? <>Your turn — pass a card to someone</> : <><b>{this.nameOf(actor)}</b> is choosing a card to pass</>;
                icon = 'arrow';
                break;
            case GameStatus.CardPassed:
                icon = 'eye';
                if (p.peeked) text = mine ? <>You peeked — now pass it on</> : <><b>{this.nameOf(p.receiverId)}</b> peeked and is passing it on</>;
                else if (mine) text = <><b>{this.nameOf(p.lastSenderId)}</b> says it&rsquo;s a {claim && <KindTag kind={claim} size={16} />} — true or false?</>;
                else if (p.lastSenderId === me) text = <>Waiting for <b>{this.nameOf(p.receiverId)}</b> to call your {claim && <KindTag kind={claim} size={16} />}</>;
                else text = <><b>{this.nameOf(p.receiverId)}</b> is sizing up {this.nameOf(p.lastSenderId)}&rsquo;s {claim && <KindTag kind={claim} size={16} />}</>;
                break;
            case GameStatus.SpecialResolution:
                icon = 'hand';
                text = mine ? <>You took a special card — place substitutes</> : <><b>{this.nameOf(actor)}</b> is placing substitute cards</>;
                break;
        }
        const acc = actor && p.players[actor] ? p.players[actor].accent : '#999';
        return (
            <div className={['cp-banner', mine ? 'mine' : ''].join(' ')} style={{ ['--acc' as any]: acc }} key={`${p.seq}-${p.gameStatus}`}>
                <span className="cp-banner-icon"><Icon id={icon} size={18} color={mine ? '#ffffff' : acc} /></span>
                <span className="cp-banner-text">{text}</span>
                <span className="cp-banner-stake">
                    <Coin kind="royal" size={16} />
                    <span>{threshold(p)} of a kind loses</span>
                </span>
            </div>
        );
    }

    // ---- composer (start of round) ----

    private renderComposer() {
        const p = this.props;
        const me = this.me();
        const card = this.selectedCard();
        const { target, claim } = this.state;
        const others = p.playerIds.filter(id => id !== me);
        const step = !card ? 1 : !target ? 2 : !claim ? 3 : 4;
        return (
            <div className="cp-panel cp-composer">
                <div className="cp-panel-title">
                    Pass a card
                    <span className="cp-steps">
                        {['Card', 'Player', 'Claim'].map((s, i) => (
                            <span key={s} className={['cp-step', step > i + 1 ? 'done' : step === i + 1 ? 'now' : ''].join(' ')}>
                                <i>{step > i + 1 ? <Icon id="check" size={10} color="#ffffff" /> : i + 1}</i>{s}
                            </span>
                        ))}
                    </span>
                </div>
                <div className="cp-composer-body">
                    <div className="cp-composer-card">
                        {card
                            ? <CPCard card={card} width={92} className="cp-pop" key={card.id} />
                            : <div className="cp-card-slot"><Icon id="hand" size={22} color="#b9b2c4" /><span>Tap a card in your hand</span></div>}
                    </div>
                    <div className="cp-composer-fields">
                        <div className="cp-field">
                            <label>Pass to</label>
                            <TargetRow ids={others} value={target} onChange={id => { sfx.tap(); this.setState({ target: id }); }} p={p} claim={claim} />
                        </div>
                        <div className="cp-field">
                            <label>Say it&rsquo;s a…</label>
                            <ClaimPicker value={claim} truthCard={card} onChange={c => { sfx.tap(); this.setState({ claim: c }); }} />
                        </div>
                    </div>
                </div>
                <div className="cp-actions">
                    <button className="cp-btn primary big" disabled={step < 4} onClick={this.pass}>
                        <Icon id="arrow" size={18} color="#ffffff" />
                        {step < 4
                            ? <span>Pass card</span>
                            : <span>Pass to {this.nameOf(target)}: &ldquo;It&rsquo;s a {KIND_LABELS[claim!]}&rdquo;</span>}
                    </button>
                    <HonestyTag card={card} claim={claim} />
                </div>
            </div>
        );
    }

    // ---- passing trail ----

    private renderTrail() {
        const p = this.props;
        const chain = p.passingChain || [];
        if (!chain.length) return null;
        const me = this.me();
        return (
            <div className="cp-trail">
                <Avatar player={p.players[chain[0].senderId]} size={26} className={chain[0].senderId === me ? 'is-me' : ''} />
                {chain.map((r, i) => (
                    <React.Fragment key={i}>
                        <span className="cp-trail-hop" style={{ animationDelay: `${i * 0.06}s` }}>
                            <Coin kind={r.claim} size={18} />
                            <i />
                        </span>
                        <Avatar player={p.players[r.receiverId]} size={26}
                            className={[r.receiverId === me ? 'is-me' : '', i === chain.length - 1 && p.gameStatus === GameStatus.CardPassed ? 'is-now' : ''].join(' ')} />
                    </React.Fragment>
                ))}
            </div>
        );
    }

    // ---- card in transit ----

    private renderTransit() {
        const p = this.props;
        const me = this.me();
        const isReceiver = p.receiverId === me;
        const isSender = p.lastSenderId === me;
        const claim = p.currentClaim!;
        const sender = p.players[p.lastSenderId || ''];
        // The host only sends the card to the receiver once they have peeked.
        const peeked = isReceiver && p.peeked && !!p.currentCard;
        const myCount = tableauCounts(p.tableaus[me] || [])[claim] || 0;
        const t = threshold(p);

        return (
            <div className={['cp-panel', 'cp-transit', isReceiver ? 'mine' : ''].join(' ')}>
                {this.renderTrail()}
                <div className="cp-transit-table">
                    <div className="cp-transit-card" key={p.seq}>
                        <CPCard card={p.currentCard} width={108} className={peeked ? 'cp-reveal' : ''} />
                    </div>
                    <div className="cp-bubble" key={`b${p.seq}`} style={{ ['--acc' as any]: sender ? sender.accent : '#999' }}>
                        <span className="cp-bubble-who"><Avatar player={sender} size={20} />{isSender ? 'You' : sender?.name}</span>
                        <span className="cp-bubble-say">&ldquo;It&rsquo;s a <KindTag kind={claim} size={22} />&rdquo;</span>
                        {isSender && <HonestyTag card={p.currentCard} claim={claim} />}
                    </div>
                </div>

                {isReceiver && !p.peeked && (
                    <div className="cp-decide">
                        <div className="cp-decide-row">
                            <button className="cp-btn verdict true" onClick={() => this.decide(true)}>
                                <Icon id="check" size={24} color="#ffffff" />
                                <span><b>True</b><small>It is a {KIND_LABELS[claim]}</small></span>
                            </button>
                            <button className="cp-btn verdict false" onClick={() => this.decide(false)}>
                                <Icon id="cross" size={24} color="#ffffff" />
                                <span><b>False</b><small>It&rsquo;s not a {KIND_LABELS[claim]}</small></span>
                            </button>
                        </div>
                        {this.canPassOn()
                            ? <button className="cp-btn ghost" onClick={this.peek}><Icon id="eye" size={18} />Peek &amp; pass it on</button>
                            : <p className="cp-note">{p.variant2Player ? 'No passing on in a 2-player game — you have to call it.' : 'Everyone else has held this card — you have to call it.'}</p>}
                        {myCount >= t - 1 && (
                            <p className="cp-risk"><Icon id="skull" size={16} color="#e2504a" />
                                You already have {myCount} {plural(KIND_LABELS[claim], myCount)} — one more and you lose.</p>
                        )}
                    </div>
                )}

                {peeked && (
                    <div className="cp-passon">
                        <p className="cp-note strong">It&rsquo;s really a <KindTag kind={cardKind(p.currentCard!)} size={18} />{p.currentCard!.type === 'royal' ? ' (Royal)' : ''}. Now pass it on.</p>
                        <div className="cp-field">
                            <label>Pass to</label>
                            <TargetRow ids={this.validPassOn()} value={this.state.target} p={p} claim={this.state.claim}
                                onChange={id => { sfx.tap(); this.setState({ target: id }); }} />
                        </div>
                        <div className="cp-field">
                            <label>Say it&rsquo;s a…</label>
                            <ClaimPicker value={this.state.claim} truthCard={p.currentCard} onChange={c => { sfx.tap(); this.setState({ claim: c }); }} />
                        </div>
                        <div className="cp-actions">
                            <button className="cp-btn primary big" disabled={!this.state.target || !this.state.claim} onClick={this.passOn}>
                                <Icon id="arrow" size={18} color="#ffffff" />
                                {this.state.target && this.state.claim
                                    ? <span>Pass to {this.nameOf(this.state.target)}: &ldquo;It&rsquo;s a {KIND_LABELS[this.state.claim]}&rdquo;</span>
                                    : <span>Pass it on</span>}
                            </button>
                            <HonestyTag card={p.currentCard} claim={this.state.claim} />
                        </div>
                    </div>
                )}

                {!isReceiver && (
                    <p className="cp-note center">
                        <span className="cp-dots"><i /><i /><i /></span>
                        {this.nameOf(p.receiverId)} {p.peeked ? 'peeked and is passing it on' : 'is deciding'}
                    </p>
                )}
            </div>
        );
    }

    // ---- result reveal ----

    private renderResult(compact = false) {
        const p = this.props;
        const res = p.resolutionDetails;
        if (!res) return null;
        const me = this.me();
        const decider = lastDecider(p);
        const loser = p.players[res.loserId];
        return (
            <div className={['cp-panel', 'cp-result', res.guessedCorrectly ? 'called' : 'fooled', compact ? 'compact' : ''].join(' ')} key={`r${res.card.id}-${res.loserId}-${res.penaltyDrawn.length}-${res.specialSubstitute.length}`}>
                <div className="cp-result-card">
                    <CPCard card={res.card} width={compact ? 64 : 96} className="cp-reveal" />
                </div>
                <div className="cp-result-lines">
                    <div className="cp-result-line l1"><Who player={p.players[res.senderId]} you={res.senderId === me} /> said <KindTag kind={res.claim} size={18} /></div>
                    <div className="cp-result-line l2">{decider ? <Who player={p.players[decider]} you={decider === me} /> : 'They'} called <Pill truth={res.guess} /></div>
                    <div className="cp-result-verdict l3" style={{ ['--acc' as any]: loser ? loser.accent : '#999' }}>
                        <b>{res.guessedCorrectly ? 'Called it!' : 'Fooled!'}</b>
                        <span>It was a {cardName(res.card)} — <Who player={loser} you={res.loserId === me} /> {res.loserId === me ? 'take' : 'takes'} it</span>
                    </div>
                    {res.penaltyDrawn.length > 0 && (
                        <div className="cp-result-extra l4">
                            <Coin kind="royal" size={18} /><span>Royal penalty:</span>
                            {res.penaltyDrawn.map((c, i) => (
                                <span key={c.id} className="cp-mini-pop" style={{ animationDelay: `${0.9 + i * 0.25}s` }}>
                                    <CPCard card={c} width={34} />
                                </span>
                            ))}
                        </div>
                    )}
                    {res.specialSubstitute.length > 0 && (
                        <div className="cp-result-extra l4">
                            <span>Placed instead:</span>
                            {res.specialSubstitute.map((c, i) => (
                                <span key={c.id} className="cp-mini-pop" style={{ animationDelay: `${0.3 + i * 0.2}s` }}>
                                    <CPCard card={c} width={34} />
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ---- special-card substitutes ----

    private renderSpecial() {
        const p = this.props;
        const res = p.resolutionDetails;
        if (!res) return null;
        const { matching, need, claim } = this.subNeed();
        const total = this.subTotal();
        return (
            <div className="cp-panel cp-special mine">
                <div className="cp-special-head">
                    <CPCard card={res.card} width={64} className="cp-reveal" />
                    <div>
                        <b>You took the {cardName(res.card)}</b>
                        <p>It goes back into your hand. Instead, place {matching
                            ? <>one <KindTag kind={claim!} size={16} /> from your hand</>
                            : <><b>any {need}</b> card{need === 1 ? '' : 's'} from your hand</>} face-up in front of you.</p>
                    </div>
                </div>
                <div className="cp-special-progress">
                    {Array.from({ length: need }).map((_, i) => <i key={i} className={i < total ? 'on' : ''} />)}
                    <span>{total} / {need} chosen — tap cards in your hand</span>
                </div>
                <div className="cp-actions">
                    <button className="cp-btn primary big" disabled={total !== need} onClick={this.placeSubstitutes}>
                        Place {need} card{need === 1 ? '' : 's'}
                    </button>
                </div>
            </div>
        );
    }

    private renderWaiting(text: React.ReactNode) {
        return (
            <div className="cp-panel cp-idle">
                <CPCard card={null} width={56} className="cp-idle-card" />
                <p className="cp-note center"><span className="cp-dots"><i /><i /><i /></span>{text}</p>
            </div>
        );
    }

    // ---- stage ----

    private renderStage() {
        const p = this.props;
        const mine = p.currentPlayerId === this.me();
        switch (p.gameStatus) {
            case GameStatus.NewRound:
                if (mine) {
                    return (
                        <>
                            {p.resolutionDetails && this.renderResult(true)}
                            {this.renderComposer()}
                        </>
                    );
                }
                return (
                    <>
                        {p.resolutionDetails && this.renderResult()}
                        {this.renderWaiting(<>{this.nameOf(p.currentPlayerId)} is picking a card</>)}
                    </>
                );
            case GameStatus.CardPassed:
                return this.renderTransit();
            case GameStatus.SpecialResolution:
                return (
                    <>
                        {this.renderResult(mine)}
                        {mine ? this.renderSpecial() : this.renderWaiting(<>{this.nameOf(p.currentPlayerId)} is placing substitute cards</>)}
                    </>
                );
        }
        return null;
    }

    // ---- hand ----

    private renderHand() {
        const p = this.props;
        const me = this.me();
        const mine = p.currentPlayerId === me;
        const composing = mine && p.gameStatus === GameStatus.NewRound;
        const substituting = mine && p.gameStatus === GameStatus.SpecialResolution;
        const groups = this.groups();
        const lethal = this.lethalKinds();
        const { matching, claim, need } = substituting ? this.subNeed() : { matching: false, claim: null, need: 0 };
        const hand = p.hand || [];
        return (
            <div className={['cp-panel', 'cp-hand', composing || substituting ? 'active' : ''].join(' ')}>
                <div className="cp-panel-title">
                    Your hand <span className="cp-count">{hand.length}</span>
                    {composing && !this.state.selKey && <span className="cp-hint pulse">Tap a card to pass</span>}
                    {substituting && <span className="cp-hint pulse">{matching ? `Tap a ${KIND_LABELS[claim!]}` : `Tap ${need} card${need === 1 ? '' : 's'}`}</span>}
                </div>
                {hand.length === 0
                    ? <p className="cp-note center">No cards in hand</p>
                    : (
                        <div className="cp-hand-row">
                            {groups.map((g, i) => {
                                const c = g.cards[0];
                                const tk = tableauKind(c);
                                const enabled = composing || (substituting && (!matching || (c.type === 'animal' && c.species === claim)));
                                return (
                                    <div key={g.key} className="cp-hand-slot" style={{ animationDelay: `${i * 0.03}s` }}>
                                        <HandStack group={g} width={72}
                                            selected={composing && this.state.selKey === g.key}
                                            picked={substituting ? (this.state.subPicks[g.key] || 0) : 0}
                                            dim={substituting && !enabled}
                                            lethal={!!tk && lethal.has(tk)}
                                            onTap={enabled ? () => this.tapStack(g) : undefined} />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                {hand.length > 0 && hand.length <= 2 && (
                    <p className="cp-risk small"><Icon id="skull" size={14} color="#e2504a" />If you must start a round with an empty hand, you lose.</p>
                )}
            </div>
        );
    }

    // ---- table ----

    private renderPile() {
        const p = this.props;
        return (
            <div className="cp-pile" title="Royal penalty pile: whoever takes a Royal also takes the top card">
                <div className="cp-pile-stack">
                    {p.penaltyPileSize > 1 && <span className="cp-pile-under" />}
                    {p.penaltyTopCard
                        ? <CPCard card={p.penaltyTopCard} width={40} key={p.penaltyTopCard.id} className="cp-pop" />
                        : <span className="cp-pile-empty" />}
                </div>
                <div className="cp-pile-text">
                    <b>Penalty pile · {p.penaltyPileSize}</b>
                    <small>Take a <Coin kind="royal" size={12} /> Royal → also take the top card</small>
                </div>
            </div>
        );
    }

    render() {
        const p = this.props;
        return (
            <div className="cp-arena">
                {this.renderBanner()}
                <div className="cp-main">
                    <div className="cp-col cp-col-play">
                        <div className="cp-stage" key={`${p.gameStatus}-${p.gameStatus === GameStatus.CardPassed ? '' : p.seq}`}>
                            {this.renderStage()}
                        </div>
                        {this.renderHand()}
                    </div>
                    <div className="cp-col cp-col-table">
                        <TablePanel {...p} pile={this.renderPile()} />
                    </div>
                </div>
            </div>
        );
    }
}

// ===========================================================================
// seats
// ===========================================================================

const TablePanel: React.FC<CockroachMainProps & { pile?: React.ReactNode; title?: string }> = (p) => {
    const me = p.MP.clientId;
    const t = threshold(p);
    const chain = p.gameStatus === GameStatus.CardPassed ? p.passingChain || [] : [];
    const claim = p.gameStatus === GameStatus.CardPassed ? p.currentClaim : null;
    const over = p.gameStatus === GameStatus.GameOver;
    return (
        <div className="cp-panel cp-table">
            <div className="cp-panel-title">{p.title || 'The table'}</div>
            {p.pile}
            <div className="cp-seats">
                {p.playerIds.map(id => {
                    const pl = p.players[id];
                    const counts = tableauCounts(p.tableaus[id] || []);
                    const kinds = CLAIMS.filter(k => counts[k]).sort((a, b) => (counts[b] || 0) - (counts[a] || 0));
                    const holding = p.gameStatus === GameStatus.CardPassed && id === p.receiverId;
                    const held = chain.some(r => r.senderId === id) && !holding;
                    const acting = !over && !holding && p.gameStatus !== GameStatus.CardPassed && id === p.currentPlayerId;
                    const danger = kinds.some(k => (counts[k] || 0) >= t - 1);
                    const lost = over && id === p.loserId;
                    const hs = p.handSizes[id] || 0;
                    return (
                        <div key={id} className={['cp-seat', id === me ? 'me' : '', holding ? 'holding' : '', held ? 'held' : '',
                            acting ? 'acting' : '', danger ? 'danger' : '', lost ? 'lost' : '', over && !lost ? 'won' : ''].join(' ')}
                            style={{ ['--acc' as any]: pl ? pl.accent : '#999' }}>
                            <div className="cp-seat-head">
                                <Avatar player={pl} size={28} />
                                <span className="cp-seat-name">{pl ? pl.name : 'Player'}{id === me && <small>you</small>}</span>
                                {holding && <span className="cp-seat-tag hold"><Icon id="eye" size={12} color="#ffffff" />{p.peeked ? 'peeked' : 'deciding'}</span>}
                                {acting && <span className="cp-seat-tag act">{p.gameStatus === GameStatus.SpecialResolution ? 'placing' : 'to play'}</span>}
                                {held && <span className="cp-seat-tag done"><Icon id="check" size={10} />passed</span>}
                                {lost && <span className="cp-seat-tag lose"><Icon id="skull" size={12} color="#ffffff" />loses</span>}
                                <span className={['cp-seat-hand', hs <= 1 && !over ? 'low' : ''].join(' ')} title={`${hs} card${hs === 1 ? '' : 's'} in hand`}>
                                    <Icon id="hand" size={14} color="#8a8494" />{hs}
                                </span>
                            </div>
                            <div className="cp-seat-row">
                                {kinds.length === 0
                                    ? <span className="cp-seat-empty">Nothing face-up yet</span>
                                    : kinds.map(k => <TallyChip key={k} kind={k} count={counts[k] || 0} threshold={t} highlight={claim === k} />)}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// ===========================================================================
// game over
// ===========================================================================

const GameOverView: React.FC<CockroachMainProps> = (p) => {
    const me = p.MP.clientId;
    const loser = p.loserId ? p.players[p.loserId] : undefined;
    const iLost = p.loserId === me;
    const kind = p.loserId ? losingKind(p, p.loserId) : null;
    const n = kind && p.loserId ? tableauCounts(p.tableaus[p.loserId] || [])[kind] || 0 : 0;
    const winners = p.playerIds.filter(id => id !== p.loserId);
    const confetti = ['#7a5ae0', '#2b9bd8', '#2fae6e', '#f2b229', '#e2504a', '#d9428c', '#9a5b34'];
    return (
        <div className="cp-over">
            {!iLost && (
                <div className="cp-confetti" aria-hidden="true">
                    {Array.from({ length: 20 }).map((_, i) => (
                        <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.22}s`, background: confetti[i % confetti.length] }} />
                    ))}
                </div>
            )}
            <div className={['cp-panel', 'cp-over-hero', iLost ? 'lost' : 'won'].join(' ')} style={{ ['--acc' as any]: loser ? loser.accent : '#999' }}>
                <span className="cp-over-icon">
                    {kind ? <Coin kind={kind} size={64} /> : <Icon id="hand" size={56} color="#e2504a" />}
                    <span className="cp-over-skull"><Icon id="skull" size={26} color="#ffffff" bg="#e2504a" /></span>
                </span>
                <div>
                    <small>{iLost ? 'You lose' : 'You survived!'}</small>
                    <h2>{iLost ? 'Caught out' : `${loser ? loser.name : 'Someone'} loses`}</h2>
                    <p>{kind
                        ? <>{iLost ? 'You' : loser?.name} collected {n} <KindTag kind={kind} size={16} />{kind === 'royal' ? ' cards' : ''}.</>
                        : <>{iLost ? 'You' : loser?.name} had to start a round with an empty hand.</>}</p>
                </div>
            </div>
            <div className="cp-over-winners">
                <span>Winners</span>
                {winners.map(id => <Who key={id} player={p.players[id]} you={id === me} />)}
            </div>
            {p.isHost ? (
                <div className="cp-actions center">
                    <button className="cp-btn primary big" onClick={() => p.MP.restartGame()}>Play again</button>
                    <button className="cp-btn ghost" onClick={() => p.MP.backToLobby()}>Back to lobby</button>
                </div>
            ) : (
                <p className="cp-note center">Waiting for the host to deal again…</p>
            )}
            <TablePanel {...p} title="Final table" />
        </div>
    );
};

// ===========================================================================
// main page
// ===========================================================================

class SettingsView extends React.Component<{ isHost: boolean; MP: any }, { muted: boolean }> {
    state = { muted: isMuted() };
    render() {
        return (
            <div className="cp-settings">
                <button className="cp-btn ghost" onClick={() => { setMuted(!this.state.muted); this.setState({ muted: !this.state.muted }); }}>
                    {this.state.muted ? 'Unmute sounds' : 'Mute sounds'}
                </button>
                {this.props.isHost && (
                    <>
                        <button className="cp-btn" onClick={() => this.props.MP.restartGame()}>Restart game</button>
                        <button className="cp-btn ghost" onClick={() => this.props.MP.backToLobby()}>Back to lobby</button>
                    </>
                )}
            </div>
        );
    }
}

export class CockroachMainPage extends React.Component<CockroachMainProps, {}> {
    private timers: any[] = [];

    componentDidUpdate(prev: CockroachMainProps) {
        const p = this.props;
        if (p.seq === prev.seq) return;
        const me = p.MP.clientId;
        const later = (fn: () => void, ms: number) => this.timers.push(setTimeout(fn, ms));
        if (p.gameStatus === GameStatus.GameOver) {
            if (prev.gameStatus === GameStatus.CardPassed && p.resolutionDetails) {
                if (p.resolutionDetails.guessedCorrectly) sfx.correct(); else sfx.fooled();
            }
            later(() => (p.loserId === me ? sfx.lose() : sfx.fanfare()), 600);
            return;
        }
        if (p.gameStatus === GameStatus.CardPassed) {
            if (p.lastSenderId !== me) sfx.pass();
            if (p.receiverId === me) later(() => sfx.turn(), 300);
            return;
        }
        const res = p.resolutionDetails;
        if (prev.gameStatus === GameStatus.CardPassed && res) {
            if (res.guessedCorrectly) sfx.correct(); else sfx.fooled();
            later(() => sfx.place(), 450);
            if (res.penaltyDrawn.length) sfx.royal(res.penaltyDrawn.length);
            const myCounts = tableauCounts(p.tableaus[me] || []);
            if (res.loserId === me && CLAIMS.some(k => (myCounts[k] || 0) === threshold(p) - 1)) later(() => sfx.warn(), 900);
        } else if (prev.gameStatus === GameStatus.SpecialResolution && p.currentPlayerId !== me) {
            sfx.place();
        }
        if (p.currentPlayerId === me && (p.gameStatus === GameStatus.NewRound || p.gameStatus === GameStatus.SpecialResolution)) {
            later(() => sfx.turn(), 800);
        }
    }

    componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
    }

    public render() {
        const p = this.props;
        const mp = p.MP;
        const me = mp.clientId;
        const over = p.gameStatus === GameStatus.GameOver;

        const links: any = {
            'home': {
                'icon': 'gamepad',
                'label': 'Table',
                'view': over ? <GameOverView {...p} /> : <CockroachArenaView {...p} />
            },
            'rules': {
                'icon': 'book',
                'label': 'Rules',
                'view': <CockroachRulesView />
            },
            'settings': {
                'icon': 'cogs',
                'label': 'Settings',
                'view': <SettingsView isHost={p.isHost} MP={mp} />
            }
        };

        const actor = p.gameStatus === GameStatus.CardPassed ? p.receiverId : p.currentPlayerId;
        const attention = !over && actor === me;
        const handCount = (p.hand || []).length;

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            'links': links,
            'gameName': 'Cockroach Poker',
            'topBarContent': (
                <span className="cp-topbar">
                    <span title="Cards in your hand"><Icon id="hand" size={15} color="currentColor" />{handCount}</span>
                    <span title="Penalty pile"><Icon id="pile" size={14} color="currentColor" />{p.penaltyPileSize}</span>
                </span>
            ),
            'roomClassName': attention ? 'attention-bg' : ''
        });
    }
}
