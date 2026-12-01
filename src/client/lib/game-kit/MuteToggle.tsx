/**
 * MuteToggle.tsx — a speaker button for the game shell's top bar.
 */

import * as React from 'react';
import { Synth } from './synth';

export const MuteToggle: React.FC<{ synth: Synth; className?: string; label?: boolean }> = ({ synth, className, label }) => {
    const [muted, setMuted] = React.useState(synth.isMuted());
    React.useEffect(() => synth.onMuteChange(setMuted), [synth]);
    const text = muted ? 'Sound off' : 'Sound on';
    return (
        <button
            type="button"
            className={['gk-mute', className || ''].join(' ')}
            style={className ? undefined : {
                appearance: 'none', border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer',
                padding: 6, display: 'inline-flex', alignItems: 'center', gap: 8, font: 'inherit'
            }}
            title={text}
            aria-label={text}
            aria-pressed={muted}
            onClick={(e) => { e.stopPropagation(); synth.setMuted(!muted); }}
        >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 9 h4 l5 -4 v14 l-5 -4 h-4 Z" fill="currentColor" />
                {muted
                    ? <path d="M16 9 l5 6 M21 9 l-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                    : <path d="M15.5 8.5 q3 3.5 0 7 M18 6 q5.5 6 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />}
            </svg>
            {label && <span>{text}</span>}
        </button>
    );
};
