/**
 * fresh.ts — first-sight bookkeeping, so an entrance animation plays once.
 *
 * A CSS entrance class replays whenever its node is remounted (a tab switch, a
 * view change). `fresh` answers "is this the first time this client has seen
 * this thing?" and stays true for a short window, so re-renders mid-animation
 * don't cut it off. Keyed by client because the debug page runs several clients
 * in one window. Include the game's id in `key` if ids repeat between games.
 */

const DEFAULT_WINDOW = 1600;
const SEEN = new Map<string, Map<string | number, number>>();

export function fresh(clientId: string, key: string | number, windowMs = DEFAULT_WINDOW): boolean {
    let seen = SEEN.get(clientId);
    if (!seen) {
        seen = new Map();
        SEEN.set(clientId, seen);
    }
    const now = Date.now();
    const at = seen.get(key);
    if (at === undefined) {
        seen.set(key, now);
        return true;
    }
    return now - at < windowMs;
}
