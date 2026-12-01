/**
 * JaipurPlan.ts - Works out which move a selection of cards amounts to.
 *
 * The table has one action button: the player just taps cards, and this decides
 * whether that is a take, a camel round-up, an exchange or a sale, whether it is
 * legal yet, and what is still missing. Pure (no React, no engine instance) so it
 * can be unit tested against the engine's own rules.
 */

import {
    Card, CardType, EMPTY_STACKS_TO_END, GOODS, Good, HAND_LIMIT, isExpensive
} from './JaipurGameState';

export type TokenStacks = { [key in CardType]?: number[] };
export type BonusSizes = { '3': number; '4': number; '5': number };

export interface Selection {
    /** Market card ids. */
    market: number[];
    /** Hand card ids. */
    hand: number[];
    /** Number of camels offered from the herd. */
    camels: number;
}

export const EMPTY_SELECTION: Selection = { market: [], hand: [], camels: 0 };

export interface SalePreview {
    type: Good;
    count: number;
    /** Goods tokens that would be collected, best first. */
    tokens: number[];
    total: number;
    /** Bonus pile earned, if any is left. */
    bonus: '3' | '4' | '5' | null;
    /** This sale would empty the stack that ends the round. */
    endsRound: boolean;
}

export type Plan =
    | { kind: 'idle' }
    | { kind: 'take'; ready: boolean; type: Good; reason?: string }
    | { kind: 'camels'; ready: boolean; count: number }
    | {
        kind: 'exchange'; ready: boolean; taken: CardType[]; given: CardType[]; need: number; reason?: string;
    }
    | { kind: 'sell'; ready: boolean; sale: SalePreview | null; reason?: string };

export const BONUS_RANGE: { [key in '3' | '4' | '5']: string } = { '3': '1–3', '4': '4–6', '5': '8–10' };

export function emptyStacks(tokens: TokenStacks): number {
    return GOODS.filter(g => (tokens[g] || []).length === 0).length;
}

export function previewSale(type: Good, count: number, tokens: TokenStacks, bonuses: BonusSizes): SalePreview {
    const stack = tokens[type] || [];
    const earned = stack.slice(0, count);
    const pile = count >= 5 ? '5' : count === 4 ? '4' : count === 3 ? '3' : null;
    const empties = earned.length > 0 && earned.length === stack.length;
    return {
        type,
        count,
        tokens: earned,
        total: earned.reduce((a, b) => a + b, 0),
        bonus: pile && bonuses[pile] > 0 ? pile : null,
        endsRound: empties && emptyStacks(tokens) + 1 >= EMPTY_STACKS_TO_END
    };
}

export interface PlanInput {
    market: Card[];
    hand: Card[];
    herdSize: number;
    tokens: TokenStacks;
    bonuses: BonusSizes;
    selection: Selection;
}

export function planMove({ market, hand, herdSize, tokens, bonuses, selection }: PlanInput): Plan {
    const taken = market.filter(c => selection.market.includes(c.id)).map(c => c.type);
    const givenHand = hand.filter(c => selection.hand.includes(c.id)).map(c => c.type);
    const camels = Math.min(selection.camels, herdSize);
    const given: CardType[] = [...givenHand, ...Array.from({ length: camels }, () => 'camels' as CardType)];

    if (taken.length === 0 && given.length === 0) return { kind: 'idle' };

    // Camels: all or nothing, and never mixed with anything else
    if (taken.includes('camels')) {
        return { kind: 'camels', ready: true, count: market.filter(c => c.type === 'camels').length };
    }

    // Sale
    if (taken.length === 0) {
        if (givenHand.length === 0) {
            return { kind: 'sell', ready: false, sale: null, reason: 'Camels can’t be sold. Pick market goods to trade them for.' };
        }
        const type = givenHand[0] as Good;
        if (camels > 0 || givenHand.some(t => t !== type)) {
            return { kind: 'sell', ready: false, sale: null, reason: 'Sell one kind at a time, or pick market goods to trade for.' };
        }
        const sale = previewSale(type, givenHand.length, tokens, bonuses);
        if (sale.tokens.length === 0) {
            return { kind: 'sell', ready: false, sale, reason: 'No tokens left for these goods.' };
        }
        if (isExpensive(type) && givenHand.length < 2) {
            return { kind: 'sell', ready: false, sale, reason: 'Sell at least two of these at once.' };
        }
        return { kind: 'sell', ready: true, sale };
    }

    // Take one
    if (taken.length === 1 && given.length === 0) {
        const full = hand.length + 1 > HAND_LIMIT;
        return {
            kind: 'take', ready: !full, type: taken[0] as Good,
            reason: full ? 'Your hand is full. Trade or sell instead.' : undefined
        };
    }

    // Exchange
    const base = { kind: 'exchange' as const, taken, given, need: taken.length - given.length };
    const clash = given.find(t => taken.includes(t));
    if (clash) return { ...base, ready: false, reason: 'You can’t give back goods you are also taking.' };
    if (taken.length < 2) return { ...base, ready: false, reason: 'Trade at least two. Pick another market good.' };
    // A finished exchange grows the hand by exactly the number of camels given.
    if (hand.length + camels > HAND_LIMIT) {
        return { ...base, ready: false, reason: `That would leave more than ${HAND_LIMIT} cards in hand. Give goods instead of camels.` };
    }
    if (base.need > 0) return { ...base, ready: false, reason: `Give ${base.need} more card${base.need === 1 ? '' : 's'} or camel${base.need === 1 ? '' : 's'}.` };
    if (base.need < 0) return { ...base, ready: false, reason: `Take ${-base.need} more, or give fewer.` };
    return { ...base, ready: true };
}
