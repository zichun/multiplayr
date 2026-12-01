/**
 * players.tsx — player identity for game views.
 *
 * Players pick a name, a colour and an icon in the lobby; games should show
 * them that way everywhere. The `player-tag` plugin view is the default for a
 * free-standing tag. In dense or animated views, pass identities as a prop and
 * use the small components below:
 *
 *     // onDataChange
 *     mp.setViewProps(clientId, 'people', lobbyPeople(mp, s.playerIds));
 *     // view
 *     <PlayerAvatar p={people[id]} size={28} />
 */

import * as React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { MPType } from '../../common/interfaces';
import { icons as LOBBY_ICONS } from './LobbyView';

export interface Person {
    id: string;
    name: string;
    accent: string;
    /** Index into the lobby's icon list. */
    icon: number;
}

export type People = { [id: string]: Person };

/** Used only when a player hasn't picked a colour, or picked one already taken. */
const FALLBACK_ACCENTS = ['#FF4136', '#0074D9', '#2ECC40', '#B10DC9', '#FF851B', '#39CCCC', '#8D6E63', '#F012BE'];

/** Host-side: everyone's lobby identity, with distinct colours. */
export function lobbyPeople(mp: MPType, ids: string[]): People {
    const read = (id: string, key: string) =>
        id === mp.hostId ? mp.getData(`lobby_${key}`) : mp.getPlayerData(id, `lobby_${key}`);
    const picked = ids.map(id => String(read(id, 'accent') || '').trim());
    const used = new Set<string>();
    const people: People = {};
    ids.forEach((id, i) => {
        const name = read(id, 'name');
        let accent = picked[i];
        if (!accent || used.has(accent)) {
            accent = FALLBACK_ACCENTS.find(c => !used.has(c) && picked.indexOf(c) === -1) || FALLBACK_ACCENTS[i % FALLBACK_ACCENTS.length];
        }
        used.add(accent);
        const icon = Number(read(id, 'icon'));
        people[id] = {
            id,
            name: name && String(name).trim() ? String(name) : `Player ${i + 1}`,
            accent,
            icon: isNaN(icon) ? 0 : icon
        };
    });
    return people;
}

/** Near-black or white, whichever reads better on `hex`. */
export function inkOn(hex: string): string {
    const h = (hex || '#888888').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(full.substr(i, 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) > 158 ? '#26222f' : '#ffffff';
}

const iconOf = (p?: Person): any => (p && LOBBY_ICONS[p.icon]) || 'user-circle';

/** The player's icon on a disc of their colour. Scales with `size`, or with CSS if omitted. */
export const PlayerAvatar: React.FC<{ p?: Person; size?: number; className?: string; title?: string }> = ({ p, size, className, title }) => {
    const accent = p ? p.accent : '#9a96a3';
    return (
        <span
            className={['lobby-avatar-disc', className || ''].join(' ')}
            style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
                borderRadius: '50%', background: accent, color: inkOn(accent), lineHeight: 1, verticalAlign: 'middle',
                ...(size !== undefined ? { width: size, height: size, fontSize: Math.round(size * 0.5) } : {})
            }}
            title={title !== undefined ? title : p ? p.name : undefined}
        >
            <FontAwesomeIcon icon={iconOf(p)} />
        </span>
    );
};

/** Avatar + name, for sentences and compact rows. */
export const PlayerInline: React.FC<{ p?: Person; me?: boolean; size?: number; className?: string; children?: React.ReactNode }> =
    ({ p, me, size = 20, className, children }) => (
        <span className={['lobby-player-inline', className || ''].join(' ')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.28), verticalAlign: 'middle', maxWidth: '100%', minWidth: 0 }}>
            <PlayerAvatar p={p} size={size} />
            <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {children || (me ? 'You' : p ? p.name : 'Someone')}
            </b>
        </span>
    );

/** Text with `{playerId}` placeholders, rendered with each player's icon and name. */
export const PeopleText: React.FC<{ text: string; people: People; me?: string; size?: number }> = ({ text, people, me, size = 18 }) => (
    <>
        {text.split(/(\{[^}]+\})/).map((part, i) => {
            const m = /^\{([^}]+)\}$/.exec(part);
            if (!m) return <React.Fragment key={i}>{part}</React.Fragment>;
            const mine = m[1] === me;
            return <PlayerInline key={i} p={people[m[1]]} size={size}>{mine ? (i > 1 ? 'you' : 'You') : undefined}</PlayerInline>;
        })}
    </>
);
