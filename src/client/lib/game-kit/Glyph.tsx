/**
 * Glyph.tsx — render one icon of a game's IconObject map at a pixel (or CSS) size.
 *
 * Icons that should follow the surrounding colour use the palette keys
 * 'primary' (takes `color`) and 'background' (takes `bg`); literal hex fills in
 * the icon stay fixed.
 */

import * as React from 'react';
import { ExpressiveIcon } from '../card-renderer/IconEngine';
import { IconObject, Palette } from '../card-renderer/types';

export function tintPalette(color: string, bg: string): Palette {
    return {
        id: 'gk_tint', name: 'tint', background: bg, border: color, primary: color, secondary: color,
        accent: color, charcoal: color, text: color, panelBg: bg, tertiary: color, success: color, danger: color
    };
}

export interface GlyphProps {
    icons: Record<string, IconObject>;
    id: string;
    /** Pixels. Omit to size it from CSS (the svg fills the span). */
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}

export const Glyph: React.FC<GlyphProps> = ({ icons, id, size, color = 'currentColor', bg = '#ffffff', className, title }) => (
    <span
        className={['gk-glyph', className || ''].join(' ')}
        style={{
            display: 'inline-flex', flex: '0 0 auto', verticalAlign: 'middle',
            ...(size !== undefined ? { width: size, height: size } : {})
        }}
        title={title}
        role={title ? 'img' : undefined}
        aria-label={title}
        aria-hidden={title ? undefined : true}
    >
        {icons[id] && (
            <ExpressiveIcon icon={icons[id]} palette={tintPalette(color, bg)} savedIcons={icons}
                style={{ width: '100%', height: '100%', display: 'block' }} />
        )}
    </span>
);
