/**
 * HanabiGameState.ts - Pure, frame-independent Hanabi engine (2-5 players).
 *
 * Rules (R&R Games rulebook):
 *  - 50 cards: 5 colours x (1,1,1,2,2,3,3,4,4,5). Optional multicolour suit.
 *  - 8 clue (blue) tokens, 3 fuse (red) tokens.
 *  - Hand size: 5 cards with 2-3 players, 4 cards with 4-5 players.
 *  - On your turn do exactly one of:
 *      Give a clue  - costs a clue token; name ONE colour or ONE value to another
 *                     player and point out ALL of their cards matching it.
 *      Discard      - only if fewer than 8 clue tokens; regain one; draw.
 *      Play         - if it continues its colour's firework it is placed, else it
 *                     is discarded and a fuse burns; draw. Completing a firework
 *                     with a 5 regains a clue token (if fewer than 8).
 *  - End: the 3rd fuse burns (score 0), all fireworks reach 5 (perfect), or the
 *    deck runs out - then every player, including the one who drew the last card,
 *    takes one final turn.
 *  - Score = sum of the top card of every firework.
 *
 * The engine also tracks each card's "clue memory" (which colours/values are still
 * possible given every clue its holder has received). The physical game relies on
 * memory; digitally we show it so players can focus on the deduction.
 */

export type Color = 'red' | 'yellow' | 'green' | 'blue' | 'white' | 'rainbow';

export const BASE_COLORS: Color[] = ['red', 'yellow', 'green', 'blue', 'white'];
export const VALUES = [1, 2, 3, 4, 5];
export const MAX_CLUES = 8;
export const MAX_FUSES = 3;

export enum Variant {
    /** 5 colours, 50 cards. */
    Classic = 'classic',
    /** Multicolour as a 6th suit with its own 10 cards; it can be named as a colour. */
    Rainbow = 'rainbow',
    /** Multicolour 6th suit with only one card of each value (55 cards). */
    RainbowShort = 'rainbow-short',
    /** Multicolour 6th suit (10 cards) that every colour clue touches; "multicolour" can't be named. */
    Wild = 'wild',
}

export const VARIANT_INFO: { [v: string]: { name: string; blurb: string } } = {
    [Variant.Classic]: { name: 'Classic', blurb: '5 colours, 50 cards. Max score 25.' },
    [Variant.Rainbow]: { name: 'Multicolour suit', blurb: 'Adds a 6th, multicolour firework (10 cards). Max score 30.' },
    [Variant.RainbowShort]: { name: 'Rare multicolour', blurb: 'The 6th suit has just one card of each value, so every multicolour card is precious. Max score 30.' },
    [Variant.Wild]: { name: 'Wild multicolour', blurb: 'Multicolour cards are touched by every colour clue, and multicolour itself can\'t be named. Max score 30.' },
};

export enum Phase {
    Playing = 'playing',
    Over = 'over',
}

export interface Card {
    id: number;
    color: Color;
    value: number;
}

/** What a card's holder can deduce from the clues they've been given. */
export interface Knowledge {
    colors: Color[];
    values: number[];
    /** Has this card ever been pointed at by a clue? */
    clued: boolean;
}

export interface HandCard {
    card: Card;
    know: Knowledge;
}

export type Clue = { kind: 'color'; color: Color } | { kind: 'value'; value: number };

export type ActionType = 'clue' | 'play' | 'discard';

export interface LastAction {
    id: number;
    type: ActionType;
    playerId: string;
    targetId?: string;
    clue?: Clue;
    /** Card ids a clue pointed at. */
    touched?: number[];
    card?: Card;
    /** 1-based hand slots a clue pointed at. */
    slots?: number[];
    /** For plays: did it land on a firework? */
    success?: boolean;
    /** Did this play finish a firework / bring back a clue token? */
    complete?: boolean;
    bonus?: boolean;
    /** For misplays: fuses remaining afterwards. */
    fusesLeft?: number;
    /** Hand slot (0 = newest/left) the card was played or discarded from. */
    slot?: number;
}

export interface LogEntry {
    id: number;
    turn: number;
    /** Text with {playerId} placeholders, filled with names by the rule layer. */
    text: string;
    kind: 'clue' | 'play' | 'misplay' | 'discard' | 'info' | 'end';
    playerId?: string;
    /** The move behind this entry; absent for info/end lines and in older saves. */
    action?: LastAction;
}

export interface GameStateData {
    /** Fresh per game, so client-side bookkeeping doesn't carry over to a rematch. */
    gameId?: number;
    phase: Phase;
    variant: Variant;
    colors: Color[];
    playerIds: string[];
    handSize: number;
    deck: Card[];
    hands: { [pid: string]: HandCard[] };
    fireworks: { [color: string]: number };
    discard: Card[];
    clues: number;
    fuses: number;
    /** Index into playerIds of the active player. */
    turnIndex: number;
    /** Number of turns completed. */
    turnCount: number;
    /** Set when the last card is drawn: how many turns remain. */
    finalTurnsLeft: number | null;
    result: null | 'perfect' | 'fuses' | 'deck';
    lastAction: LastAction | null;
    log: LogEntry[];
    nextId: number;
}

/** Per-viewer projection: a player never sees the faces of their own cards (until the end). */
export interface ViewCard {
    id: number;
    color: Color | null;
    value: number | null;
    know: Knowledge;
}

export interface ViewPlayer {
    id: string;
    cards: ViewCard[];
}

export interface ViewState {
    gameId: number;
    phase: Phase;
    variant: Variant;
    colors: Color[];
    players: ViewPlayer[];
    fireworks: { [color: string]: number };
    discard: Card[];
    deckSize: number;
    clues: number;
    fuses: number;
    currentPlayerId: string;
    turnCount: number;
    finalTurnsLeft: number | null;
    result: GameStateData['result'];
    score: number;
    maxScore: number;
    lastAction: LastAction | null;
    log: LogEntry[];
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

export const COUNTS_NORMAL = [3, 2, 2, 2, 1];   // copies of value 1..5
export const COUNTS_SHORT = [1, 1, 1, 1, 1];

export function colorsFor(variant: Variant): Color[] {
    return variant === Variant.Classic ? [...BASE_COLORS] : [...BASE_COLORS, 'rainbow'];
}

export function copiesOf(variant: Variant, color: Color, value: number): number {
    const counts = color === 'rainbow' && variant === Variant.RainbowShort ? COUNTS_SHORT : COUNTS_NORMAL;
    return counts[value - 1];
}

export function buildDeck(variant: Variant): Card[] {
    const deck: Card[] = [];
    let id = 0;
    for (const color of colorsFor(variant)) {
        for (const value of VALUES) {
            for (let i = 0; i < copiesOf(variant, color, value); i++) {
                deck.push({ id: id++, color, value });
            }
        }
    }
    return deck;
}

export function handSizeFor(players: number): number {
    return players <= 3 ? 5 : 4;
}

/** Which card colours a colour clue touches. */
export function colorsTouchedBy(variant: Variant, color: Color): Color[] {
    return variant === Variant.Wild && color !== 'rainbow' ? [color, 'rainbow'] : [color];
}

/** Colours that may be named in a clue. */
export function nameableColors(variant: Variant): Color[] {
    return variant === Variant.Wild ? [...BASE_COLORS] : colorsFor(variant);
}

export function clueTouches(variant: Variant, card: { color: Color; value: number }, clue: Clue): boolean {
    if (clue.kind === 'value') return card.value === clue.value;
    return colorsTouchedBy(variant, clue.color).indexOf(card.color) !== -1;
}

export function freshKnowledge(variant: Variant): Knowledge {
    return { colors: colorsFor(variant), values: [...VALUES], clued: false };
}

/** Narrow a card's knowledge after its holder receives `clue`. */
export function applyClue(variant: Variant, know: Knowledge, clue: Clue, touched: boolean): Knowledge {
    if (clue.kind === 'value') {
        const values = know.values.filter(v => (v === clue.value) === touched);
        return { ...know, values, clued: know.clued || touched };
    }
    const hit = colorsTouchedBy(variant, clue.color);
    // Wild: red then blue touching the same card leaves only multicolour.
    const colors = know.colors.filter(c => (hit.indexOf(c) !== -1) === touched);
    return { ...know, colors, clued: know.clued || touched };
}

export function scoreOf(fireworks: { [color: string]: number }): number {
    return Object.keys(fireworks).reduce((sum, c) => sum + fireworks[c], 0);
}

export function ratingFor(score: number, maxScore: number): string {
    if (score >= maxScore) return 'Legendary! Everyone will remember this night.';
    const s = Math.round(score * 25 / maxScore);   // rulebook bands are out of 25
    if (s <= 5) return 'Horrible. Booed by the crowd.';
    if (s <= 10) return 'Mediocre. Just a hint of scattered applause.';
    if (s <= 15) return 'Honourable attempt, but quickly forgotten.';
    if (s <= 20) return 'Excellent. The crowd is pleased.';
    return 'Extraordinary! It will be remembered for a long time.';
}

export function colorName(c: Color): string {
    return c === 'rainbow' ? 'multicolour' : c;
}

export function clueText(clue: Clue): string {
    return clue.kind === 'color' ? colorName(clue.color) : `${clue.value}s`;
}

/** Deterministic PRNG so tests can pin a shuffle. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export class HanabiGameState {
    private data: GameStateData;
    private readonly playerIds: string[];

    constructor(playerIds: string[], variant: Variant = Variant.Classic) {
        if (playerIds.length < 2 || playerIds.length > 5) {
            throw new Error('Hanabi needs 2 to 5 players.');
        }
        this.playerIds = [...playerIds];
        const colors = colorsFor(variant);
        const fireworks: { [c: string]: number } = {};
        colors.forEach(c => { fireworks[c] = 0; });
        const hands: { [pid: string]: HandCard[] } = {};
        playerIds.forEach(p => { hands[p] = []; });
        this.data = {
            phase: Phase.Playing,
            variant,
            colors,
            playerIds: [...playerIds],
            handSize: handSizeFor(playerIds.length),
            deck: [],
            hands,
            fireworks,
            discard: [],
            clues: MAX_CLUES,
            fuses: MAX_FUSES,
            turnIndex: 0,
            turnCount: 0,
            finalTurnsLeft: null,
            result: null,
            lastAction: null,
            log: [],
            nextId: 1,
        };
    }

    public static from_data(data: GameStateData, playerIds: string[]): HanabiGameState {
        const g = new HanabiGameState(playerIds, data.variant);
        g.data = data;
        return g;
    }

    public get_data(): GameStateData {
        return this.data;
    }

    // ---- setup -----------------------------------------------------------

    /** Shuffle and deal. `seed` pins the shuffle (tests); `firstPlayer` defaults to random. */
    public start_game(seed?: number, firstPlayer?: number) {
        const rand = mulberry32(seed === undefined ? Math.floor(Math.random() * 2 ** 31) : seed);
        const d = this.data;
        // Number the cards after shuffling: ids reach every client, including for a
        // player's own hidden cards, so they must not follow colour and value.
        d.deck = shuffle(buildDeck(d.variant), rand).map((c, id) => ({ ...c, id }));
        d.gameId = Math.floor(Math.random() * 2 ** 31);
        for (let i = 0; i < d.handSize; i++) {
            for (const pid of d.playerIds) {
                this.draw(pid);
            }
        }
        d.turnIndex = firstPlayer === undefined ? Math.floor(rand() * d.playerIds.length) : firstPlayer;
        this.log('info', `{${this.current_player()}} goes first.`);
    }

    // ---- queries ---------------------------------------------------------

    public current_player(): string {
        return this.data.playerIds[this.data.turnIndex];
    }

    public score(): number {
        return this.data.result === 'fuses' ? 0 : scoreOf(this.data.fireworks);
    }

    public max_score(): number {
        return this.data.colors.length * 5;
    }

    public is_over(): boolean {
        return this.data.phase === Phase.Over;
    }

    /** Card ids in `targetId`'s hand that `clue` would point at. */
    public clue_targets(targetId: string, clue: Clue): number[] {
        const hand = this.data.hands[targetId] || [];
        return hand.filter(h => clueTouches(this.data.variant, h.card, clue)).map(h => h.card.id);
    }

    public view_for(viewerId: string): ViewState {
        const d = this.data;
        const reveal = d.phase === Phase.Over;
        const players: ViewPlayer[] = d.playerIds.map(pid => ({
            id: pid,
            cards: d.hands[pid].map(h => {
                const hidden = pid === viewerId && !reveal;
                return {
                    id: h.card.id,
                    color: hidden ? null : h.card.color,
                    value: hidden ? null : h.card.value,
                    know: h.know,
                };
            }),
        }));
        // Copies, not references: the host is a player too, and its views diff props.
        return {
            gameId: d.gameId || 0,
            phase: d.phase,
            variant: d.variant,
            colors: [...d.colors],
            players,
            fireworks: { ...d.fireworks },
            discard: [...d.discard],
            deckSize: d.deck.length,
            clues: d.clues,
            fuses: d.fuses,
            currentPlayerId: this.current_player(),
            turnCount: d.turnCount,
            finalTurnsLeft: d.finalTurnsLeft,
            result: d.result,
            score: this.score(),
            maxScore: this.max_score(),
            lastAction: d.lastAction,
            log: [...d.log],
        };
    }

    // ---- actions ---------------------------------------------------------

    public give_clue(playerId: string, targetId: string, clue: Clue) {
        const d = this.data;
        this.assert_turn(playerId);
        if (d.clues <= 0) throw new Error('No clue tokens left - discard or play instead.');
        if (targetId === playerId) throw new Error('You can\'t give yourself a clue.');
        if (!d.hands[targetId]) throw new Error('Unknown player.');
        if (clue.kind === 'value') {
            if (VALUES.indexOf(clue.value) === -1) throw new Error('Invalid value.');
        } else if (nameableColors(d.variant).indexOf(clue.color) === -1) {
            throw new Error(`You can't name ${colorName(clue.color)} in this game.`);
        }
        const touched = this.clue_targets(targetId, clue);
        if (touched.length === 0) throw new Error('A clue must point at least one card.');

        d.hands[targetId] = d.hands[targetId].map(h => ({
            card: h.card,
            know: applyClue(d.variant, h.know, clue, touched.indexOf(h.card.id) !== -1),
        }));
        d.clues--;

        const slots = d.hands[targetId]
            .map((h, i) => (touched.indexOf(h.card.id) !== -1 ? i + 1 : 0))
            .filter(x => x > 0);
        const n = touched.length;
        const what = clue.kind === 'color'
            ? `${n === 1 ? 'card is' : `${n} cards are`} ${colorName(clue.color)}`
            : `${n === 1 ? 'card is a' : `${n} cards are`} ${clue.value}${n === 1 ? '' : 's'}`;
        this.set_last({ type: 'clue', playerId, targetId, clue, touched, slots });
        this.log('clue', `{${playerId}} told {${targetId}}: ${what} (slot ${slots.join(', ')}).`, playerId, d.lastAction);
        this.end_turn();
    }

    public play_card(playerId: string, cardId: number) {
        const d = this.data;
        this.assert_turn(playerId);
        const { card, slot } = this.take_card(playerId, cardId);
        const ok = d.fireworks[card.color] === card.value - 1;
        if (ok) {
            d.fireworks[card.color] = card.value;
            const complete = card.value === 5;
            const bonus = complete && d.clues < MAX_CLUES;
            if (bonus) d.clues++;
            this.set_last({ type: 'play', playerId, card, success: true, slot, complete, bonus });
            this.log('play', `{${playerId}} played ${this.card_name(card)}.` +
                (bonus ? ' The firework is complete - a clue token returns.' : ''), playerId, d.lastAction);
        } else {
            d.discard.push(card);
            d.fuses--;
            this.set_last({ type: 'play', playerId, card, success: false, slot, fusesLeft: d.fuses });
            this.log('misplay', `{${playerId}} misplayed ${this.card_name(card)} - a fuse burns (${d.fuses} left).`, playerId, d.lastAction);
        }

        if (d.fuses <= 0) {
            return this.finish('fuses');
        }
        if (d.colors.every(c => d.fireworks[c] === 5)) {
            return this.finish('perfect');
        }
        this.draw_after_action(playerId);
        this.end_turn();
    }

    public discard_card(playerId: string, cardId: number) {
        const d = this.data;
        this.assert_turn(playerId);
        if (d.clues >= MAX_CLUES) throw new Error('All 8 clue tokens are available - you can\'t discard now.');
        const { card, slot } = this.take_card(playerId, cardId);
        d.discard.push(card);
        d.clues++;
        this.set_last({ type: 'discard', playerId, card, slot });
        this.log('discard', `{${playerId}} discarded ${this.card_name(card)}.`, playerId, d.lastAction);
        this.draw_after_action(playerId);
        this.end_turn();
    }

    /** Move one of your own cards to a new slot (memory aid; doesn't use your turn). */
    public move_card(playerId: string, cardId: number, toSlot: number) {
        const hand = this.data.hands[playerId];
        if (!hand) throw new Error('Unknown player.');
        const from = hand.findIndex(h => h.card.id === cardId);
        if (from === -1) throw new Error('That card is not in your hand.');
        const to = Math.max(0, Math.min(hand.length - 1, toSlot));
        const [h] = hand.splice(from, 1);
        hand.splice(to, 0, h);
    }

    // ---- internals -------------------------------------------------------

    private assert_turn(playerId: string) {
        if (this.data.phase !== Phase.Playing) throw new Error('The game is over.');
        if (this.current_player() !== playerId) throw new Error('It\'s not your turn.');
    }

    private take_card(playerId: string, cardId: number): { card: Card; slot: number } {
        const hand = this.data.hands[playerId];
        const slot = hand.findIndex(h => h.card.id === cardId);
        if (slot === -1) throw new Error('That card is not in your hand.');
        const [h] = hand.splice(slot, 1);
        return { card: h.card, slot };
    }

    /** New cards go to the left (slot 0). */
    private draw(playerId: string): boolean {
        const d = this.data;
        const card = d.deck.pop();
        if (!card) return false;
        d.hands[playerId].unshift({ card, know: freshKnowledge(d.variant) });
        return true;
    }

    private draw_after_action(playerId: string) {
        const d = this.data;
        if (this.draw(playerId) && d.deck.length === 0) {
            // Everyone, including this player, gets one more turn. end_turn() runs
            // right after and consumes one, so add one for this turn.
            d.finalTurnsLeft = d.playerIds.length + 1;
            this.log('info', 'The last card has been drawn - everyone takes one final turn.');
        }
    }

    private end_turn() {
        const d = this.data;
        d.turnCount++;
        if (d.finalTurnsLeft !== null) {
            d.finalTurnsLeft--;
            if (d.finalTurnsLeft <= 0) {
                return this.finish('deck');
            }
        }
        d.turnIndex = (d.turnIndex + 1) % d.playerIds.length;
    }

    private finish(result: 'perfect' | 'fuses' | 'deck') {
        const d = this.data;
        d.phase = Phase.Over;
        d.result = result;
        const score = this.score();
        const text = result === 'fuses'
            ? 'The third fuse burned - the show is a disaster. Score: 0.'
            : result === 'perfect'
                ? `Every firework is complete! A perfect ${score}.`
                : `The show is over. Final score: ${score} / ${this.max_score()}.`;
        this.log('end', text);
    }

    private set_last(a: Omit<LastAction, 'id'>) {
        this.data.lastAction = { id: this.data.nextId++, ...a };
    }

    private log(kind: LogEntry['kind'], text: string, playerId?: string, action?: LastAction | null) {
        const d = this.data;
        d.log.push({ id: d.nextId++, turn: d.turnCount, text, kind, playerId, ...(action ? { action } : {}) });
        if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
    }

    private card_name(card: Card): string {
        return `a ${colorName(card.color)} ${card.value}`;
    }
}
