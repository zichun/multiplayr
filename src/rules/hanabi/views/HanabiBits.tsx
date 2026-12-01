/**
 * HanabiBits.tsx - Small presentational pieces: suit symbols, cards, tokens,
 * firework stacks and the discard grid.
 *
 * Every colour also has its own geometric symbol so the game stays playable
 * for colour-blind players.
 */

import * as React from 'react';
import { Color, Knowledge, Card, VALUES, Variant, copiesOf, colorName, MAX_CLUES, MAX_FUSES } from '../HanabiGameState';

// ---------------------------------------------------------------------------
// Suit symbols (0-100 viewBox)
// ---------------------------------------------------------------------------

const SYMBOL_PATHS: { [c: string]: React.ReactNode } = {
    red: <circle cx="50" cy="50" r="40" />,
    yellow: <polygon points="50,6 61,38 95,38 67,58 78,92 50,71 22,92 33,58 5,38 39,38" />,
    green: <polygon points="50,8 94,88 6,88" />,
    blue: <polygon points="50,4 94,50 50,96 6,50" />,
    white: <rect x="12" y="12" width="76" height="76" />,
    rainbow: (
        <g>
            <polygon points="50,2 58,36 92,22 66,50 92,78 58,64 50,98 42,64 8,78 34,50 8,22 42,36" />
        </g>
    ),
};

export const SuitSymbol: React.FC<{ color: Color; className?: string }> = ({ color, className }) => (
    <svg className={`hb-sym hb-sym-${color} ${className || ''}`} viewBox="0 0 100 100" aria-label={colorName(color)}>
        {SYMBOL_PATHS[color]}
    </svg>
);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export interface CardFaceProps {
    color: Color | null;
    value: number | null;
    know?: Knowledge;
    /** All colours in play (for the knowledge strip). */
    colors?: Color[];
    size?: 'sm' | 'md' | 'lg';
    selected?: boolean;
    /** Pointed at by the most recent clue. */
    flash?: boolean;
    /** Would be touched by the clue being drafted. */
    preview?: boolean;
    dim?: boolean;
    onClick?: () => void;
    /** Show what the holder knows under a face-up card. */
    showKnowledge?: boolean;
}

/** One card. Face-up when color/value are given; otherwise its back shows the holder's deductions. */
export const HCard: React.FC<CardFaceProps> = (p) => {
    const faceUp = p.color !== null && p.value !== null;
    const know = p.know;
    const knownColor = know && know.colors.length === 1 ? know.colors[0] : null;
    const knownValue = know && know.values.length === 1 ? know.values[0] : null;
    const cls = [
        'hb-card',
        `is-${p.size || 'md'}`,
        faceUp ? `is-face c-${p.color}` : `is-back ${knownColor ? `c-${knownColor}` : ''}`,
        know && know.clued ? 'is-clued' : '',
        p.selected ? 'is-selected' : '',
        p.flash ? 'is-flash' : '',
        p.preview ? 'is-preview' : '',
        p.dim ? 'is-dim' : '',
        p.onClick ? 'is-tappable' : '',
    ].join(' ');

    const body = faceUp ? (
        <>
            <span className="hb-card-corner"><SuitSymbol color={p.color as Color} /></span>
            <span className="hb-card-value">{p.value}</span>
            <span className="hb-card-corner is-bottom"><SuitSymbol color={p.color as Color} /></span>
        </>
    ) : (
        <>
            {knownColor && <span className="hb-card-corner"><SuitSymbol color={knownColor} /></span>}
            <span className={`hb-card-value ${knownValue ? '' : 'is-unknown'}`}>{knownValue || '?'}</span>
            {know && p.colors && <KnowledgeStrip know={know} colors={p.colors} />}
        </>
    );

    return (
        <div className="hb-card-wrap">
            <button type="button" className={cls} onClick={p.onClick} disabled={!p.onClick}>
                {body}
            </button>
            {faceUp && p.showKnowledge && know && p.colors && (
                <KnowledgeStrip know={know} colors={p.colors} external={true} />
            )}
        </div>
    );
};

/** Remaining possibilities for a card: colour pips and value digits. */
export const KnowledgeStrip: React.FC<{ know: Knowledge; colors: Color[]; external?: boolean }> = ({ know, colors, external }) => {
    const colorsKnown = know.colors.length === 1;
    const valuesKnown = know.values.length === 1;
    if (external && !know.clued && know.colors.length === colors.length && know.values.length === 5) {
        return <div className="hb-know is-external is-empty" />;
    }
    return (
        <div className={`hb-know ${external ? 'is-external' : ''}`}>
            {!(colorsKnown && !external) && (
                <div className="hb-know-colors">
                    {colors.map(c => (
                        <span key={c} className={`hb-pip c-${c} ${know.colors.indexOf(c) === -1 ? 'is-out' : ''}`} />
                    ))}
                </div>
            )}
            {!(valuesKnown && !external) && (
                <div className="hb-know-values">
                    {VALUES.map(v => (
                        <span key={v} className={know.values.indexOf(v) === -1 ? 'is-out' : ''}>{v}</span>
                    ))}
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------
// Tokens & status
// ---------------------------------------------------------------------------

export const ClueTokens: React.FC<{ clues: number }> = ({ clues }) => (
    <div className="hb-tokens" title={`${clues} clue tokens`}>
        <span className="hb-tokens-label">Clues</span>
        <div className="hb-token-row">
            {Array.from({ length: MAX_CLUES }, (_, i) => (
                <span key={i} className={`hb-token is-clue ${i < clues ? '' : 'is-spent'}`} />
            ))}
        </div>
        <span className="hb-tokens-count">{clues}</span>
    </div>
);

export const FuseTokens: React.FC<{ fuses: number }> = ({ fuses }) => (
    <div className="hb-tokens" title={`${fuses} fuses left`}>
        <span className="hb-tokens-label">Fuses</span>
        <div className="hb-token-row">
            {Array.from({ length: MAX_FUSES }, (_, i) => (
                <span key={i} className={`hb-token is-fuse ${i < fuses ? '' : 'is-spent'}`} />
            ))}
        </div>
        <span className="hb-tokens-count">{fuses}</span>
    </div>
);

// ---------------------------------------------------------------------------
// Fireworks
// ---------------------------------------------------------------------------

export const Fireworks: React.FC<{
    colors: Color[];
    fireworks: { [c: string]: number };
    justPlayed?: Card | null;
}> = ({ colors, fireworks, justPlayed }) => (
    <div className="hb-fireworks">
        {colors.map(c => {
            const top = fireworks[c] || 0;
            const pop = justPlayed && justPlayed.color === c && justPlayed.value === top;
            return (
                <div key={c} className={`hb-firework ${top === 5 ? 'is-complete' : ''}`}>
                    {top > 0 ? (
                        <HCard color={c} value={top} size="md" flash={!!pop} />
                    ) : (
                        <div className={`hb-slot c-${c}`}><SuitSymbol color={c} /></div>
                    )}
                    <div className="hb-firework-steps">
                        {VALUES.map(v => <span key={v} className={`c-${c} ${v <= top ? 'is-lit' : ''}`} />)}
                    </div>
                </div>
            );
        })}
    </div>
);

// ---------------------------------------------------------------------------
// Discard grid
// ---------------------------------------------------------------------------

/** colour x value grid: discarded / total copies, flagging lost and last-copy cards. */
export const DiscardGrid: React.FC<{
    variant: Variant;
    colors: Color[];
    discard: Card[];
    fireworks: { [c: string]: number };
}> = ({ variant, colors, discard, fireworks }) => (
    <div className="hb-discard-grid">
        <div className="hb-dg-row is-head">
            <span />
            {VALUES.map(v => <span key={v}>{v}</span>)}
        </div>
        {colors.map(c => {
            // Once a value is fully discarded nothing above it can be played.
            let lostFrom = 6;
            VALUES.forEach(v => {
                const n = discard.filter(d => d.color === c && d.value === v).length;
                if (n >= copiesOf(variant, c, v) && v > fireworks[c] && v < lostFrom) lostFrom = v;
            });
            return (
                <div key={c} className="hb-dg-row">
                    <span className={`hb-dg-color c-${c}`}><SuitSymbol color={c} /></span>
                    {VALUES.map(v => {
                        const total = copiesOf(variant, c, v);
                        const gone = discard.filter(d => d.color === c && d.value === v).length;
                        const played = fireworks[c] >= v;
                        const state = played ? 'is-played'
                            : v >= lostFrom ? 'is-lost'
                                : total - gone === 1 ? 'is-critical'
                                    : '';
                        return (
                            <span key={v} className={`hb-dg-cell ${state}`}
                                title={played ? 'On the firework' : `${total - gone} of ${total} left`}>
                                {Array.from({ length: total }, (_, i) => (
                                    <i key={i} className={i < gone ? 'is-gone' : ''} />
                                ))}
                            </span>
                        );
                    })}
                </div>
            );
        })}
    </div>
);
