/**
 * CockroachBits.tsx — small shared visual primitives for Cockroach Poker:
 * icons, species coins, cards, hand stacks, player avatars and the claim picker.
 */

import * as React from 'react';
import { ExpressiveIcon } from '../../../client/lib/card-renderer/IconEngine';
import { PlayingCard } from '../../../client/lib/card-renderer/PlayingCard';
import { Palette } from '../../../client/lib/card-renderer/types';
import { Card, Claim } from '../CockroachGameState';
import {
    CP_ICONS, CLAIMS, KIND_COLORS, KIND_LABELS, Kind, INK, cardDef, backDef, isClaimTrue, tableauKind
} from '../CockroachAssets';

export interface CPPlayer {
    name: string;
    accent: string;
}

// ---------------------------------------------------------------------------
// icons
// ---------------------------------------------------------------------------

function tintPalette(color: string, bg: string): Palette {
    return {
        id: 'cp_tint', name: 'tint', background: bg, border: color, primary: color, secondary: color,
        accent: color, charcoal: INK, text: color, panelBg: bg, tertiary: color, success: color, danger: color
    };
}

/** Any icon from CP_ICONS. UI glyphs (check, eye, …) take `color`; art/coins carry their own colours. */
export const Icon: React.FC<{ id: string; size?: number; color?: string; bg?: string; className?: string; title?: string }> =
    ({ id, size = 20, color = INK, bg = '#ffffff', className, title }) => (
        <span className={['cp-icon', className || ''].join(' ')} style={{ width: size, height: size }} title={title}>
            {CP_ICONS[id] && <ExpressiveIcon icon={CP_ICONS[id]} palette={tintPalette(color, bg)} savedIcons={CP_ICONS} />}
        </span>
    );

/** The species/royal/special coin. */
export const Coin: React.FC<{ kind: Kind; size?: number; className?: string; title?: string }> =
    ({ kind, size = 24, className, title }) => (
        <Icon id={`coin_${kind}`} size={size} className={['cp-coin', className || ''].join(' ')} title={title || KIND_LABELS[kind]} />
    );

/** Inline "coin + name" for sentences. */
export const KindTag: React.FC<{ kind: Kind; size?: number }> = ({ kind, size = 18 }) => (
    <span className="cp-kindtag" style={{ ['--kind' as any]: KIND_COLORS[kind] }}>
        <Coin kind={kind} size={size} />
        <b>{KIND_LABELS[kind]}</b>
    </span>
);

// ---------------------------------------------------------------------------
// cards
// ---------------------------------------------------------------------------

export const CPCard: React.FC<{
    card: Card | null;
    width?: number;
    faceDown?: boolean;
    onClick?: () => void;
    selected?: boolean;
    className?: string;
    style?: React.CSSProperties;
}> = ({ card, width = 80, faceDown, onClick, selected, className, style }) => {
    // Only a card that can flip (faceDown is controlled) is built two-sided.
    const def = card ? cardDef(card, faceDown !== undefined) : backDef();
    const royal = card && card.type === 'royal';
    return (
        <div className={['cp-card', royal ? 'royal' : '', card ? `t-${card.type}` : 't-back', className || ''].join(' ')}
            style={{ width, ...style }}>
            <PlayingCard card={def} width={`${width}px`} customIcons={CP_ICONS}
                isFlipped={!!card && !!faceDown}
                hoverable={!!onClick} selectable={!!onClick} selected={selected}
                selectedStyle="outline" onClick={onClick} />
        </div>
    );
};

// ---------------------------------------------------------------------------
// hand grouping
// ---------------------------------------------------------------------------

export interface HandGroup {
    key: string;
    cards: Card[];
}

const KIND_ORDER = ['bat', 'fly', 'cockroach', 'toad', 'rat', 'scorpion', 'stinkbug'];

export function groupKey(c: Card): string {
    return `${c.type}:${c.species || ''}`;
}

/** Identical cards collapse into one stack: animals by species, then royals, then specials. */
export function groupHand(hand: Card[]): HandGroup[] {
    const map: { [k: string]: Card[] } = {};
    for (const c of hand) {
        const k = groupKey(c);
        (map[k] = map[k] || []).push(c);
    }
    const rank = (k: string) => {
        const [type, sp] = k.split(':');
        const base = type === 'animal' ? 0 : type === 'royal' ? 10 : type === 'joker' ? 20 : 21;
        return base + (sp ? KIND_ORDER.indexOf(sp) : 0);
    };
    return Object.keys(map).sort((a, b) => rank(a) - rank(b)).map(key => ({ key, cards: map[key] }));
}

export const HandStack: React.FC<{
    group: HandGroup;
    width?: number;
    picked?: number;
    selected?: boolean;
    onTap?: () => void;
    dim?: boolean;
    lethal?: boolean;
}> = ({ group, width = 80, picked = 0, selected, onTap, dim, lethal }) => {
    const n = group.cards.length;
    const layers = Math.min(n - 1, 3);
    return (
        <div className={['cp-stack', onTap ? 'is-tap' : '', selected || picked ? 'is-sel' : '', dim ? 'is-dim' : ''].join(' ')}
            style={{ ['--layers' as any]: layers }}>
            {Array.from({ length: layers }).map((_, i) => (
                <span key={i} className="cp-stack-ghost" style={{
                    background: KIND_COLORS[group.cards[0].type === 'joker' || group.cards[0].type === 'blank' ? group.cards[0].type : group.cards[0].species as Kind],
                    transform: `translate(${(i + 1) * 3}px, ${-(i + 1) * 3}px)`,
                    zIndex: -1 - i
                }} />
            ))}
            <CPCard card={group.cards[0]} width={width} onClick={onTap} selected={selected || picked > 0} />
            {n > 1 && <span className="cp-stack-count">×{n}</span>}
            {picked > 0 && <span className="cp-stack-picked" key={picked}>{picked}</span>}
            {lethal && <span className="cp-stack-lethal" title="Someone at the table is one of these away from losing"><Icon id="skull" size={14} color="#ffffff" bg="#e2504a" /></span>}
        </div>
    );
};

// ---------------------------------------------------------------------------
// players
// ---------------------------------------------------------------------------

export const Avatar: React.FC<{ player?: CPPlayer; size?: number; className?: string }> = ({ player, size = 28, className }) => {
    const name = player ? player.name : '?';
    return (
        <span className={['cp-avatar', className || ''].join(' ')}
            style={{ width: size, height: size, fontSize: Math.round(size * 0.46), ['--acc' as any]: player ? player.accent : '#999' }}
            title={name}>
            {name.trim().charAt(0).toUpperCase() || '?'}
        </span>
    );
};

export const Who: React.FC<{ player?: CPPlayer; you?: boolean; size?: number }> = ({ player, you, size = 22 }) => (
    <span className="cp-who" style={{ ['--acc' as any]: player ? player.accent : '#999' }}>
        <Avatar player={player} size={size} />
        <b>{you ? 'You' : player ? player.name : 'Someone'}</b>
    </span>
);

/** Count cards per tableau column (7 species + royal). */
export function tableauCounts(cards: Card[]): { [k in Claim]?: number } {
    const counts: { [k in Claim]?: number } = {};
    for (const c of cards) {
        const k = tableauKind(c);
        if (k) counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
}

/** A coin with a count and a pip meter towards the losing threshold. */
export const TallyChip: React.FC<{ kind: Claim; count: number; threshold: number; size?: number; highlight?: boolean }> =
    ({ kind, count, threshold, size = 26, highlight }) => {
        const level = count >= threshold ? 'dead' : count === threshold - 1 ? 'danger' : count === threshold - 2 ? 'warm' : '';
        return (
            <span className={['cp-tally', level, highlight ? 'hl' : ''].join(' ')} style={{ ['--kind' as any]: KIND_COLORS[kind] }}
                title={`${KIND_LABELS[kind]}: ${count} of ${threshold}`}>
                <Coin kind={kind} size={size} />
                <span className="cp-tally-n" key={count}>{count}</span>
                <span className="cp-tally-pips">
                    {Array.from({ length: threshold }).map((_, i) => <i key={i} className={i < count ? 'on' : ''} />)}
                </span>
            </span>
        );
    };

// ---------------------------------------------------------------------------
// claim picker
// ---------------------------------------------------------------------------

/**
 * The eight things you can say. When the real card is known (sender / peeker),
 * claims that would be TRUE are marked so a bluff is always a conscious choice.
 */
export const ClaimPicker: React.FC<{
    value: Claim | null;
    onChange: (c: Claim) => void;
    truthCard?: Card | null;
}> = ({ value, onChange, truthCard }) => (
    <div className="cp-claims">
        {CLAIMS.map(c => {
            const truth = truthCard ? isClaimTrue(truthCard, c) : null;
            return (
                <button key={c} type="button"
                    className={['cp-claim', value === c ? 'on' : '', truth ? 'true' : ''].join(' ')}
                    style={{ ['--kind' as any]: KIND_COLORS[c] }}
                    onClick={() => onChange(c)}>
                    <Coin kind={c} size={34} />
                    <span className="cp-claim-label">{KIND_LABELS[c]}</span>
                    {truth && <span className="cp-claim-truth" title="This claim would be the truth"><Icon id="check" size={11} color="#ffffff" /></span>}
                </button>
            );
        })}
    </div>
);

/** "Truth" / "Bluff" tag for a (card, claim) pair. */
export const HonestyTag: React.FC<{ card: Card | null; claim: Claim | null }> = ({ card, claim }) => {
    if (!card || !claim) return null;
    const truth = isClaimTrue(card, claim);
    return <span className={['cp-honesty', truth ? 'truth' : 'bluff'].join(' ')} key={`${card.id}-${claim}`}>{truth ? 'Truth' : 'Bluff'}</span>;
};
