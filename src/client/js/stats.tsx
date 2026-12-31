/**
 * stats.tsx
 *
 * Multiplayr Meta Statistics & Match History Page.
 * Reads completed games recorded locally in IndexedDB (propagated automatically
 * from hosts to all connected devices when a match ends) and renders overview
 * KPIs, 1st/2nd/3rd placements, activity calendar & time-of-play charts,
 * per-game performance, player leaderboard, and full match history.
 */

import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrophy } from '@fortawesome/free-solid-svg-icons/faTrophy';
import { faGamepad } from '@fortawesome/free-solid-svg-icons/faGamepad';
import { faClock } from '@fortawesome/free-solid-svg-icons/faClock';
import { faUsers } from '@fortawesome/free-solid-svg-icons/faUsers';
import { faHistory } from '@fortawesome/free-solid-svg-icons/faHistory';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faUpload } from '@fortawesome/free-solid-svg-icons/faUpload';
import { faTrash } from '@fortawesome/free-solid-svg-icons/faTrash';
import { faFire } from '@fortawesome/free-solid-svg-icons/faFire';
import { faChartBar } from '@fortawesome/free-solid-svg-icons/faChartBar';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';

import {
    GameRecord,
    GameRecordPlayer,
    GameResultMode
} from '../../common/interfaces';
import { getStatsStore } from '../lib/gamestats';
import {
    computeStatsSummary,
    createStatsExport,
    DayActivityBucket,
    formatDuration,
    localDateKey,
    ordinal,
    parseStatsExport,
    resolveFocusPlayer,
    StatsDateRange,
    statsExportFileName,
    StatsPerspective,
    StatsSummary
} from '../lib/gamestats.analytics';
import { iconToSvg } from '../lib/card-renderer/iconToSvg';
import { icons as LOBBY_ICONS } from '../../rules/lobby/icons';
import { inkOn } from '../../rules/lobby/players';

import '../css/stats.scss';

/* eslint-disable no-var */
declare var _mprules: any;

const CARD_ACCENTS = [
    { bg: '#e3a81e', fg: '#221f1a', tint: '#f6ecd2' }, // mustard
    { bg: '#1c8c7d', fg: '#fbf8f1', tint: '#d7e9e5' }, // teal
    { bg: '#e1553a', fg: '#fbf8f1', tint: '#f8ded7' }, // coral
    { bg: '#33507a', fg: '#fbf8f1', tint: '#dbe2ec' }, // navy
    { bg: '#6e8b3d', fg: '#fbf8f1', tint: '#e7ecd8' }, // olive
    { bg: '#7b4b72', fg: '#fbf8f1', tint: '#ece0e9' }  // plum
];

function accentFor(ruleName: string) {
    let hash = 0;
    for (let i = 0; i < ruleName.length; i++) {
        hash = (hash * 31 + ruleName.charCodeAt(i)) >>> 0;
    }
    return CARD_ACCENTS[hash % CARD_ACCENTS.length];
}

function glyphSvgFor(ruleName: string): string | null {
    try {
        const rules = typeof _mprules !== 'undefined' && _mprules && _mprules.MPRULES;
        const entry = rules && rules[ruleName];
        if (entry && entry.glyph) {
            const acc = accentFor(ruleName);
            return iconToSvg(entry.glyph, { primary: acc.bg, background: acc.tint });
        }
    } catch (e) {
        // fallback handled below
    }
    return null;
}

function formatDateTime(ts: number): string {
    return new Date(ts).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function formatDateHeader(ts: number): string {
    return new Date(ts).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
}

function formatTimeOnly(ts: number): string {
    return new Date(ts).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit'
    });
}

function formatDateKeyLabel(dateKey: string): string {
    const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return dateKey;
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

function pct(val: number | null): string {
    if (val === null || !Number.isFinite(val)) return '—';
    return Math.round(val * 100) + '%';
}

function modeLabel(mode: GameResultMode): string {
    if (mode === 'cooperative') return 'Cooperative';
    if (mode === 'team') return 'Team';
    return 'Competitive';
}

function perspectiveKey(p: StatsPerspective): string {
    if (p === 'me') return 'me';
    if (p === 'all') return 'all';
    return 'player:' + p.playerName.toLowerCase();
}

function GameGlyphBadge({ ruleName }: { ruleName: string }) {
    const acc = accentFor(ruleName);
    const svg = React.useMemo(() => glyphSvgFor(ruleName), [ruleName]);
    return (
        <div
            className="mps-game-glyph"
            style={{ backgroundColor: acc.tint, color: acc.bg }}
            aria-hidden="true"
        >
            {svg ? (
                <span style={{ display: 'block', width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
                <FontAwesomeIcon icon={faGamepad} />
            )}
        </div>
    );
}

function PlayerBadgeAvatar({ icon, accent, name }: { icon?: number; accent?: string; name?: string }) {
    const bg = accent && accent.trim() ? accent : '#6b6455';
    const iconName = (typeof icon === 'number' && LOBBY_ICONS[icon]) ? LOBBY_ICONS[icon] : 'user-circle';
    return (
        <span
            className="mps-avatar"
            style={{ backgroundColor: bg, color: inkOn(bg) }}
            title={name}
            aria-hidden="true"
        >
            <FontAwesomeIcon icon={iconName as any} />
        </span>
    );
}

interface HeatmapProps {
    byDay: DayActivityBucket[];
    selectedDay: string | null;
    onSelectDay: (dateKey: string | null) => void;
}

function ActivityHeatmap({ byDay, selectedDay, onSelectDay }: HeatmapProps) {
    const dayLookup = React.useMemo(() => {
        const m: { [k: string]: DayActivityBucket } = {};
        byDay.forEach((b) => { m[b.dateKey] = b; });
        return m;
    }, [byDay]);

    // Build a 16-week grid ending on the end of the current week (Saturday).
    const cells = React.useMemo(() => {
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        const todayKey = localDateKey(today.getTime());
        const endDate = new Date(today.getTime());
        endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

        const weeks = 18;
        const totalDays = weeks * 7;
        const startDate = new Date(endDate.getTime());
        startDate.setDate(startDate.getDate() - (totalDays - 1));

        const out: { dateKey: string; count: number; isFuture: boolean }[] = [];
        for (let i = 0; i < totalDays; i++) {
            const d = new Date(startDate.getTime());
            d.setDate(startDate.getDate() + i);
            const key = localDateKey(d.getTime());
            const bucket = dayLookup[key];
            out.push({
                dateKey: key,
                count: bucket ? bucket.count : 0,
                isFuture: key > todayKey
            });
        }
        return out;
    }, [dayLookup]);

    const maxCount = React.useMemo(
        () => Math.max(1, ...byDay.map((b) => b.count)),
        [byDay]
    );

    const levelOf = (count: number): number => {
        if (count <= 0) return 0;
        const ratio = count / maxCount;
        if (ratio <= 0.25) return 1;
        if (ratio <= 0.5) return 2;
        if (ratio <= 0.75) return 3;
        return 4;
    };

    const selectedBucket = selectedDay ? dayLookup[selectedDay] || null : null;

    return (
        <div>
            <div className="mps-heatmap-wrap">
                <div className="mps-heatmap-grid" role="grid" aria-label="Games played per day over the last 18 weeks">
                    {cells.map((c) => {
                        const lvl = levelOf(c.count);
                        const clickable = c.count > 0;
                        const isSel = selectedDay === c.dateKey;
                        const cls = [
                            'mps-heat-cell',
                            lvl > 0 ? 'lvl-' + lvl : '',
                            clickable ? 'is-clickable' : '',
                            isSel ? 'is-selected' : '',
                            c.isFuture ? 'is-future' : ''
                        ].filter(Boolean).join(' ');
                        const title = c.count > 0
                            ? `${formatDateKeyLabel(c.dateKey)}: ${c.count} ${c.count === 1 ? 'game' : 'games'}`
                            : `${formatDateKeyLabel(c.dateKey)}: no games`;
                        return (
                            <button
                                key={c.dateKey}
                                type="button"
                                className={cls}
                                title={title}
                                aria-label={title}
                                disabled={!clickable}
                                onClick={() => onSelectDay(isSel ? null : c.dateKey)}
                            />
                        );
                    })}
                </div>
            </div>

            <div className="mps-heatmap-legend">
                <span>Tap any highlighted day to inspect which games were played.</span>
                <span className="mps-legend-scale" aria-hidden="true">
                    <span>Less</span>
                    <span className="mps-heat-cell" />
                    <span className="mps-heat-cell lvl-1" />
                    <span className="mps-heat-cell lvl-2" />
                    <span className="mps-heat-cell lvl-3" />
                    <span className="mps-heat-cell lvl-4" />
                    <span>More</span>
                </span>
            </div>

            {selectedBucket && (
                <div className="mps-day-detail">
                    <div className="mps-day-detail-head">
                        <h4>
                            {formatDateKeyLabel(selectedBucket.dateKey)} &middot; {selectedBucket.count} {selectedBucket.count === 1 ? 'game' : 'games'} ({formatDuration(selectedBucket.durationMs)})
                        </h4>
                        <button
                            type="button"
                            className="mps-chip"
                            onClick={() => onSelectDay(null)}
                        >
                            Close
                        </button>
                    </div>
                    <div className="mps-day-detail-list">
                        {selectedBucket.records.map((rec) => (
                            <div className="mps-day-mini-row" key={rec.matchId}>
                                <div>
                                    <strong>{rec.gameName}</strong>
                                    <span style={{ color: '#6b6455', marginLeft: 8 }}>
                                        {formatTimeOnly(rec.endedAt)} &middot; {formatDuration(rec.durationMs)}
                                    </span>
                                </div>
                                <div style={{ color: '#6b6455', fontWeight: 600 }}>
                                    {rec.resultSummary || modeLabel(rec.mode)}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function SimpleBarChart({
    items,
    emptyText
}: {
    items: { key: string; label: string; value: number; title?: string }[];
    emptyText: string;
}) {
    if (items.length === 0) {
        return <p style={{ color: '#6b6455', margin: 0 }}>{emptyText}</p>;
    }
    const max = Math.max(1, ...items.map((i) => i.value));
    return (
        <div className="mps-chart-bars">
            {items.map((item) => {
                const heightPct = item.value > 0 ? Math.max(8, Math.round((item.value / max) * 100)) : 0;
                const isPeak = item.value > 0 && item.value === max;
                return (
                    <div className="mps-chart-col" key={item.key} title={item.title || `${item.label}: ${item.value}`}>
                        <span className="mps-chart-val">{item.value > 0 ? item.value : ''}</span>
                        <div className="mps-chart-bar-track">
                            <div
                                className={`mps-chart-bar ${isPeak ? 'is-peak' : ''} ${item.value === 0 ? 'is-zero' : ''}`}
                                style={{ height: item.value > 0 ? `${heightPct}%` : '2px' }}
                            />
                        </div>
                        <span className="mps-chart-lbl">{item.label}</span>
                    </div>
                );
            })}
        </div>
    );
}

function MatchCard({
    record,
    perspective,
    onDelete
}: {
    record: GameRecord;
    perspective: StatsPerspective;
    onDelete: (rec: GameRecord) => void;
}) {
    const acc = accentFor(record.ruleName);
    const focus = resolveFocusPlayer(record, perspective);

    let focusBadge: React.ReactNode = null;
    if (focus) {
        if (record.mode === 'competitive' && typeof focus.position === 'number') {
            const pCls = focus.position === 1 ? 'badge-1st'
                : focus.position === 2 ? 'badge-2nd'
                : focus.position === 3 ? 'badge-3rd' : '';
            focusBadge = (
                <span className={`mps-badge ${pCls}`}>
                    {ordinal(focus.position)} place
                </span>
            );
        } else if (record.outcome === 'draw') {
            focusBadge = <span className="mps-badge badge-draw">Draw</span>;
        } else if (focus.won === true) {
            focusBadge = <span className="mps-badge badge-win">Won</span>;
        } else if (focus.won === false) {
            focusBadge = <span className="mps-badge badge-loss">Lost</span>;
        }
    } else if (record.mode === 'cooperative') {
        if (record.outcome === 'win') {
            focusBadge = <span className="mps-badge badge-win">Victory</span>;
        } else if (record.outcome === 'loss') {
            focusBadge = <span className="mps-badge badge-loss">Defeat</span>;
        }
    }

    const sortedPlayers = React.useMemo(() => {
        const list = (record.players || []).slice();
        if (record.mode === 'competitive') {
            list.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
        } else if (record.mode === 'team') {
            list.sort((a, b) => Number(!!b.won) - Number(!!a.won));
        }
        return list;
    }, [record]);

    return (
        <article className="mps-match-card" style={{ borderLeftColor: acc.bg }}>
            <div className="mps-match-top">
                <div className="mps-match-ident">
                    <GameGlyphBadge ruleName={record.ruleName} />
                    <div className="mps-match-title-wrap">
                        <h4 className="mps-match-title">
                            <span>{record.gameName}</span>
                            <span className="mps-badge">{modeLabel(record.mode)}</span>
                        </h4>
                        <div className="mps-match-meta">
                            <span>{formatDateTime(record.endedAt)}</span>
                            <span>&middot;</span>
                            <span>{formatDuration(record.durationMs)}</span>
                            <span>&middot;</span>
                            <span>{record.players.length} {record.players.length === 1 ? 'player' : 'players'}</span>
                            {record.wasHost && !record.selfClientId && (
                                <>
                                    <span>&middot;</span>
                                    <span>Table host</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="mps-match-right">
                    {focusBadge}
                    <button
                        type="button"
                        className="mps-icon-btn"
                        title="Delete this match record"
                        aria-label={`Delete ${record.gameName} record`}
                        onClick={() => onDelete(record)}
                    >
                        <FontAwesomeIcon icon={faTrash} />
                    </button>
                </div>
            </div>

            {(record.resultSummary || record.details) && (
                <div className="mps-match-summary">
                    {record.resultSummary}
                    {record.details && (
                        <span className="mps-match-details">
                            {record.resultSummary ? ' — ' : ''}{record.details}
                        </span>
                    )}
                </div>
            )}

            <div className="mps-match-players">
                {sortedPlayers.map((p: GameRecordPlayer, idx: number) => {
                    const isSelf = record.selfClientId !== null && p.clientId === record.selfClientId;
                    const isWinner = !!p.won || (record.mode === 'competitive' && p.position === 1 && record.outcome !== 'draw');
                    const pillCls = [
                        'mps-player-pill',
                        isWinner ? 'is-winner' : '',
                        isSelf ? 'is-self' : ''
                    ].filter(Boolean).join(' ');

                    const detailParts: string[] = [];
                    if (p.team) detailParts.push(p.team);
                    if (p.scoreLabel) detailParts.push(p.scoreLabel);
                    else if (typeof p.score === 'number') detailParts.push(String(p.score));
                    if (p.resultLabel && !p.scoreLabel) detailParts.push(p.resultLabel);

                    return (
                        <span className={pillCls} key={p.clientId + '-' + idx}>
                            <PlayerBadgeAvatar icon={p.icon} accent={p.accent} name={p.name} />
                            {record.mode === 'competitive' && typeof p.position === 'number' && (
                                <span className="mps-pill-pos">{ordinal(p.position)}</span>
                            )}
                            <span>{p.name || 'Player'}</span>
                            {isSelf && <span className="mps-badge badge-you">You</span>}
                            {detailParts.length > 0 && (
                                <span className="mps-pill-score">{detailParts.join(' · ')}</span>
                            )}
                        </span>
                    );
                })}
            </div>
        </article>
    );
}

type MainTab = 'history' | 'games' | 'players';

function StatsApp() {
    const [records, setRecords] = React.useState<GameRecord[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [storageError, setStorageError] = React.useState<string | null>(null);
    const [notice, setNotice] = React.useState<{ text: string; isError?: boolean } | null>(null);

    const [perspective, setPerspective] = React.useState<StatsPerspective>('all');
    const [initializedPerspective, setInitializedPerspective] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<StatsDateRange>('all');
    const [modeFilter, setModeFilter] = React.useState<'all' | GameResultMode>('all');
    const [gameFilter, setGameFilter] = React.useState<string>('all');
    const [search, setSearch] = React.useState<string>('');
    const [activeTab, setActiveTab] = React.useState<MainTab>('history');
    const [groupBySession, setGroupBySession] = React.useState<boolean>(true);
    const [selectedDay, setSelectedDay] = React.useState<string | null>(null);

    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const loadRecords = React.useCallback(async () => {
        const store = getStatsStore();
        if (!store) {
            setStorageError('IndexedDB is unavailable in this browser, so local game statistics cannot be loaded.');
            setLoading(false);
            return;
        }
        try {
            const list = await store.list();
            setRecords(list);
            setStorageError(null);
            if (!initializedPerspective) {
                const hasSelf = list.some((r) => r.selfClientId !== null);
                setPerspective(hasSelf ? 'me' : 'all');
                setInitializedPerspective(true);
            }
        } catch (e) {
            console.error('Failed to load game stats', e);
            setStorageError('Could not load recorded game statistics.');
        } finally {
            setLoading(false);
        }
    }, [initializedPerspective]);

    React.useEffect(() => {
        loadRecords();
    }, [loadRecords]);

    // Global baseline summary (used to populate available games & players dropdown/chips)
    const baseSummary = React.useMemo<StatsSummary>(
        () => computeStatsSummary(records, { perspective: 'all' }),
        [records]
    );

    const summary = React.useMemo<StatsSummary>(
        () => computeStatsSummary(records, {
            perspective,
            dateRange,
            mode: modeFilter,
            ruleName: gameFilter,
            search
        }),
        [records, perspective, dateRange, modeFilter, gameFilter, search]
    );

    const hasFocusPlayer = perspective !== 'all';

    const handleExport = () => {
        try {
            const payload = createStatsExport(records);
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = statsExportFileName(payload.exportedAt);
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setNotice({ text: `Exported ${records.length} recorded ${records.length === 1 ? 'game' : 'games'}.` });
        } catch (e) {
            setNotice({ text: 'Could not export stats file.', isError: true });
        }
    };

    const handleImportFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
        const file = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!file) return;
        const store = getStatsStore();
        if (!store) {
            setNotice({ text: 'Storage is unavailable in this browser.', isError: true });
            return;
        }
        try {
            const text = await file.text();
            const parsed = parseStatsExport(text);
            const res = await store.importRecords(parsed);
            await loadRecords();
            setNotice({
                text: `Imported ${res.added} new, updated ${res.updated}, skipped ${res.skipped} duplicate ${res.skipped === 1 ? 'entry' : 'entries'}.`
            });
        } catch (e: any) {
            setNotice({ text: (e && e.message) || 'Could not import that file.', isError: true });
        }
    };

    const handleDeleteOne = async (rec: GameRecord) => {
        if (!confirm(`Delete the ${rec.gameName} match from ${formatDateTime(rec.endedAt)}?`)) {
            return;
        }
        const store = getStatsStore();
        if (!store) return;
        await store.remove(rec.matchId);
        await loadRecords();
    };

    const handleClearAll = async () => {
        if (!confirm(`Clear all ${records.length} recorded games from this device? Export a backup first if you want to keep them.`)) {
            return;
        }
        const store = getStatsStore();
        if (!store) return;
        await store.clear();
        setSelectedDay(null);
        await loadRecords();
        setNotice({ text: 'Cleared all recorded game statistics on this device.' });
    };

    const clearFilters = () => {
        setDateRange('all');
        setModeFilter('all');
        setGameFilter('all');
        setSearch('');
        setSelectedDay(null);
    };

    const filtersActive = dateRange !== 'all' || modeFilter !== 'all' || gameFilter !== 'all' || search.trim() !== '';

    const monthChartItems = React.useMemo(() => {
        return summary.byMonth.slice(-12).map((m) => ({
            key: m.monthKey,
            label: m.label.split(' ')[0],
            value: m.count,
            title: `${m.label}: ${m.count} ${m.count === 1 ? 'game' : 'games'} (${formatDuration(m.durationMs)})`
        }));
    }, [summary.byMonth]);

    const weekdayChartItems = React.useMemo(() => {
        return summary.byWeekday.map((w) => ({
            key: String(w.weekday),
            label: w.label,
            value: w.count,
            title: `${w.label}: ${w.count} ${w.count === 1 ? 'game' : 'games'} (${formatDuration(w.durationMs)})`
        }));
    }, [summary.byWeekday]);

    const hourBlocks = React.useMemo(() => {
        const blocks = [
            { label: '0–3', from: 0, to: 3 },
            { label: '4–7', from: 4, to: 7 },
            { label: '8–11', from: 8, to: 11 },
            { label: '12–15', from: 12, to: 15 },
            { label: '16–19', from: 16, to: 19 },
            { label: '20–23', from: 20, to: 23 }
        ];
        return blocks.map((b) => {
            let count = 0;
            for (let h = b.from; h <= b.to; h++) {
                count += summary.byHour[h] ? summary.byHour[h].count : 0;
            }
            return {
                key: b.label,
                label: b.label,
                value: count,
                title: `${b.from}:00–${b.to}:59: ${count} ${count === 1 ? 'game' : 'games'}`
            };
        });
    }, [summary.byHour]);

    const topPlayersChips = React.useMemo(() => baseSummary.byPlayer.slice(0, 8), [baseSummary.byPlayer]);

    const p = summary.placements;
    const o = summary.outcomes;
    const ov = summary.overview;

    const perspectiveLabel = perspective === 'me'
        ? 'This device'
        : perspective === 'all'
            ? 'All table games'
            : perspective.playerName;

    return (
        <div className="mps-root">
            <nav className="mps-topnav" aria-label="Multiplayr navigation">
                <div className="mps-nav-links">
                    <a className="mps-nav-link" href="index.html">
                        <FontAwesomeIcon icon={faArrowLeft} />
                        Multiplayr
                    </a>
                    <a className="mps-nav-link" href="host_p2p.html">Host a room</a>
                    <a className="mps-nav-link" href="join_p2p.html">Join a game</a>
                </div>
            </nav>

            <header className="mps-header">
                <div>
                    <div className="mps-marks" aria-hidden="true">
                        <span className="mps-m-sq" />
                        <span className="mps-m-cir" />
                        <span className="mps-m-tri" />
                        <span className="mps-m-navy" />
                    </div>
                    <h1 className="mps-title">Game stats</h1>
                    <p className="mps-subtitle">
                        Completed matches are recorded automatically on every connected device at game end.
                    </p>
                </div>

                <div className="mps-header-actions">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.mpstats.json,application/json"
                        hidden
                        onChange={handleImportFile}
                    />
                    <button
                        type="button"
                        className="mps-btn mps-btn-ghost"
                        onClick={() => fileInputRef.current && fileInputRef.current.click()}
                    >
                        <FontAwesomeIcon icon={faUpload} />
                        Import
                    </button>
                    {records.length > 0 && (
                        <>
                            <button type="button" className="mps-btn" onClick={handleExport}>
                                <FontAwesomeIcon icon={faDownload} />
                                Export
                            </button>
                            <button type="button" className="mps-btn mps-btn-danger" onClick={handleClearAll}>
                                <FontAwesomeIcon icon={faTrash} />
                                Clear
                            </button>
                        </>
                    )}
                </div>
            </header>

            {notice && (
                <div className={`mps-notice ${notice.isError ? 'is-error' : ''}`} role="status">
                    <span>{notice.text}</span>
                    <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>&times;</button>
                </div>
            )}

            {storageError && (
                <div className="mps-notice is-error" role="alert">
                    <span>{storageError}</span>
                </div>
            )}

            {loading ? (
                <div className="mps-empty">
                    <h2>Loading your stats&hellip;</h2>
                </div>
            ) : records.length === 0 ? (
                <section className="mps-empty">
                    <h2>No games recorded yet</h2>
                    <p>
                        Finish any game on Multiplayr and the results &mdash; game name, timestamp, duration,
                        players, placements, and scores &mdash; are sent to every device and saved here automatically.
                    </p>
                    <div className="mps-empty-actions">
                        <a className="mps-btn mps-btn-coral" href="host_p2p.html">Host a room</a>
                        <a className="mps-btn mps-btn-teal" href="join_p2p.html">Join a game</a>
                        <button
                            type="button"
                            className="mps-btn mps-btn-ghost"
                            onClick={() => fileInputRef.current && fileInputRef.current.click()}
                        >
                            <FontAwesomeIcon icon={faUpload} />
                            Import backup
                        </button>
                    </div>
                </section>
            ) : (
                <>
                    {/* Filter Bar */}
                    <section className="mps-filters" aria-label="Filter statistics">
                        <div className="mps-filter-row">
                            <span className="mps-filter-label">View as</span>
                            <div className="mps-chips">
                                {baseSummary.selfRecordCount > 0 && (
                                    <button
                                        type="button"
                                        className={`mps-chip ${perspectiveKey(perspective) === 'me' ? 'is-active' : ''}`}
                                        onClick={() => setPerspective('me')}
                                    >
                                        This device
                                        <span className="mps-chip-count">{baseSummary.selfRecordCount}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={`mps-chip ${perspectiveKey(perspective) === 'all' ? 'is-active' : ''}`}
                                    onClick={() => setPerspective('all')}
                                >
                                    All table games
                                    <span className="mps-chip-count">{records.length}</span>
                                </button>
                                {topPlayersChips.map((pl) => {
                                    const active = perspectiveKey(perspective) === 'player:' + pl.normalizedName;
                                    return (
                                        <button
                                            key={pl.normalizedName}
                                            type="button"
                                            className={`mps-chip ${active ? 'is-active' : ''}`}
                                            onClick={() => setPerspective({ playerName: pl.name })}
                                        >
                                            {pl.name}
                                            <span className="mps-chip-count">{pl.gamesPlayed}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="mps-filter-row">
                            <span className="mps-filter-label">When</span>
                            <div className="mps-chips">
                                {([
                                    ['all', 'All time'],
                                    ['7d', 'Last 7 days'],
                                    ['30d', 'Last 30 days'],
                                    ['90d', 'Last 90 days'],
                                    ['year', 'Past year']
                                ] as [StatsDateRange, string][]).map(([val, lbl]) => (
                                    <button
                                        key={String(val)}
                                        type="button"
                                        className={`mps-chip ${dateRange === val ? 'is-active' : ''}`}
                                        onClick={() => { setDateRange(val); setSelectedDay(null); }}
                                    >
                                        {lbl}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="mps-filter-row">
                            <span className="mps-filter-label">Filter</span>
                            <div className="mps-filter-controls">
                                <select
                                    className="mps-select"
                                    aria-label="Filter by game"
                                    value={gameFilter}
                                    onChange={(e) => setGameFilter(e.target.value)}
                                >
                                    <option value="all">All games ({baseSummary.byGame.length})</option>
                                    {baseSummary.byGame.map((g) => (
                                        <option key={g.ruleName} value={g.ruleName}>
                                            {g.gameName} ({g.plays})
                                        </option>
                                    ))}
                                </select>

                                <select
                                    className="mps-select"
                                    aria-label="Filter by mode"
                                    value={modeFilter}
                                    onChange={(e) => setModeFilter(e.target.value as any)}
                                >
                                    <option value="all">All modes</option>
                                    <option value="competitive">Competitive</option>
                                    <option value="cooperative">Cooperative</option>
                                    <option value="team">Team</option>
                                </select>

                                <input
                                    type="search"
                                    className="mps-search"
                                    placeholder="Search game, player, result…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />

                                {filtersActive && (
                                    <button type="button" className="mps-chip" onClick={clearFilters}>
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>

                    {ov.totalGames === 0 ? (
                        <section className="mps-empty">
                            <h2>No matches for these filters</h2>
                            <p>Try widening the time window or switching perspective.</p>
                            <div className="mps-empty-actions">
                                <button type="button" className="mps-btn" onClick={clearFilters}>Clear filters</button>
                                {perspective !== 'all' && (
                                    <button type="button" className="mps-btn mps-btn-ghost" onClick={() => setPerspective('all')}>
                                        Show all table games
                                    </button>
                                )}
                            </div>
                        </section>
                    ) : (
                        <>
                            {/* KPI Strip */}
                            <section className="mps-kpi-grid" aria-label="Key metrics">
                                <div className="mps-kpi accent-coral">
                                    <div className="mps-kpi-label">
                                        <FontAwesomeIcon icon={faGamepad} />
                                        Games played
                                    </div>
                                    <div className="mps-kpi-value">{ov.totalGames}</div>
                                    <div className="mps-kpi-sub">
                                        {ov.uniqueGames} distinct {ov.uniqueGames === 1 ? 'game' : 'games'} across {ov.activeDays} {ov.activeDays === 1 ? 'day' : 'days'}
                                    </div>
                                </div>

                                <div className="mps-kpi accent-teal">
                                    <div className="mps-kpi-label">
                                        <FontAwesomeIcon icon={faClock} />
                                        Time played
                                    </div>
                                    <div className="mps-kpi-value">{formatDuration(ov.totalDurationMs)}</div>
                                    <div className="mps-kpi-sub">
                                        Avg {formatDuration(ov.avgDurationMs)} per match
                                        {ov.longestGame ? ` · longest ${formatDuration(ov.longestGame.durationMs)}` : ''}
                                    </div>
                                </div>

                                {hasFocusPlayer ? (
                                    <div className="mps-kpi accent-mustard">
                                        <div className="mps-kpi-label">
                                            <FontAwesomeIcon icon={faTrophy} />
                                            Win rate
                                        </div>
                                        <div className="mps-kpi-value">{pct(o.overallWinRate)}</div>
                                        <div className="mps-kpi-sub">
                                            {o.totalWins}W &ndash; {o.totalLosses}L
                                            {o.totalDraws > 0 ? ` – ${o.totalDraws}D` : ''}
                                            {o.bestWinStreak > 1 ? ` · best streak ${o.bestWinStreak}` : ''}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="mps-kpi accent-mustard">
                                        <div className="mps-kpi-label">
                                            <FontAwesomeIcon icon={faFire} />
                                            Most played
                                        </div>
                                        <div className="mps-kpi-value" style={{ fontSize: '1.55rem' }}>
                                            {summary.byGame[0] ? summary.byGame[0].gameName : '—'}
                                        </div>
                                        <div className="mps-kpi-sub">
                                            {summary.byGame[0]
                                                ? `${summary.byGame[0].plays} ${summary.byGame[0].plays === 1 ? 'play' : 'plays'} · ${formatDuration(summary.byGame[0].totalDurationMs)}`
                                                : ''}
                                        </div>
                                    </div>
                                )}

                                {hasFocusPlayer ? (
                                    <div className="mps-kpi accent-navy">
                                        <div className="mps-kpi-label">
                                            <FontAwesomeIcon icon={faChartBar} />
                                            Podium finishes
                                        </div>
                                        <div className="mps-kpi-value">
                                            {p.totalRanked > 0 ? pct(p.podiumRate) : '—'}
                                        </div>
                                        <div className="mps-kpi-sub">
                                            {p.totalRanked > 0
                                                ? `${p.first} 1st · ${p.second} 2nd · ${p.third} 3rd (avg #${p.avgPosition?.toFixed(2)})`
                                                : 'No ranked competitive games yet'}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="mps-kpi accent-navy">
                                        <div className="mps-kpi-label">
                                            <FontAwesomeIcon icon={faUsers} />
                                            Players tracked
                                        </div>
                                        <div className="mps-kpi-value">{summary.byPlayer.length}</div>
                                        <div className="mps-kpi-sub">
                                            {ov.competitiveGames} competitive &middot; {ov.cooperativeGames} co-op &middot; {ov.teamGames} team
                                        </div>
                                    </div>
                                )}
                            </section>

                            {/* Placements & Mode Outcomes */}
                            {hasFocusPlayer && (
                                <div className="mps-panels-row">
                                    <section className="mps-panel">
                                        <div className="mps-panel-head">
                                            <h2 className="mps-panel-title">Competitive placements</h2>
                                            <span className="mps-panel-sub">
                                                {perspectiveLabel} &middot; {p.totalRanked} ranked {p.totalRanked === 1 ? 'game' : 'games'}
                                            </span>
                                        </div>

                                        {p.totalRanked === 0 ? (
                                            <p style={{ color: '#6b6455', margin: 0 }}>
                                                No competitive ranked games recorded for {perspectiveLabel} yet.
                                            </p>
                                        ) : (
                                            <>
                                                <div className="mps-podium-grid">
                                                    <div className="mps-place-card is-1st">
                                                        <div className="mps-place-rank">1st</div>
                                                        <div className="mps-place-count">{p.first}</div>
                                                        <div className="mps-place-pct">{pct(p.first / p.totalRanked)}</div>
                                                    </div>
                                                    <div className="mps-place-card is-2nd">
                                                        <div className="mps-place-rank">2nd</div>
                                                        <div className="mps-place-count">{p.second}</div>
                                                        <div className="mps-place-pct">{pct(p.second / p.totalRanked)}</div>
                                                    </div>
                                                    <div className="mps-place-card is-3rd">
                                                        <div className="mps-place-rank">3rd</div>
                                                        <div className="mps-place-count">{p.third}</div>
                                                        <div className="mps-place-pct">{pct(p.third / p.totalRanked)}</div>
                                                    </div>
                                                    <div className="mps-place-card is-4th">
                                                        <div className="mps-place-rank">4th+</div>
                                                        <div className="mps-place-count">{p.fourthPlus}</div>
                                                        <div className="mps-place-pct">{pct(p.fourthPlus / p.totalRanked)}</div>
                                                    </div>
                                                </div>
                                                <div className="mps-bar-stack" aria-hidden="true">
                                                    {p.first > 0 && <div className="mps-bar-seg seg-1st" style={{ width: `${(p.first / p.totalRanked) * 100}%` }} />}
                                                    {p.second > 0 && <div className="mps-bar-seg seg-2nd" style={{ width: `${(p.second / p.totalRanked) * 100}%` }} />}
                                                    {p.third > 0 && <div className="mps-bar-seg seg-3rd" style={{ width: `${(p.third / p.totalRanked) * 100}%` }} />}
                                                    {p.fourthPlus > 0 && <div className="mps-bar-seg seg-4th" style={{ width: `${(p.fourthPlus / p.totalRanked) * 100}%` }} />}
                                                </div>
                                            </>
                                        )}
                                    </section>

                                    <section className="mps-panel">
                                        <div className="mps-panel-head">
                                            <h2 className="mps-panel-title">Results by mode</h2>
                                            <span className="mps-panel-sub">
                                                {o.currentWinStreak > 0 ? `Current win streak: ${o.currentWinStreak}` : `Best streak: ${o.bestWinStreak}`}
                                            </span>
                                        </div>
                                        <div className="mps-stat-lines">
                                            <div className="mps-stat-line">
                                                <div className="mps-stat-line-top">
                                                    <span>Competitive 1st place</span>
                                                    <span>
                                                        {p.totalRanked > 0 ? `${p.first}/${p.totalRanked} (${pct(p.winRate)})` : '0 games'}
                                                    </span>
                                                </div>
                                                <div className="mps-meter">
                                                    <div className="mps-meter-fill fill-mustard" style={{ width: `${(p.winRate || 0) * 100}%` }} />
                                                </div>
                                            </div>

                                            <div className="mps-stat-line">
                                                <div className="mps-stat-line-top">
                                                    <span>Cooperative victories</span>
                                                    <span>
                                                        {o.coopGames > 0 ? `${o.coopWins}/${o.coopGames} (${pct(o.coopWinRate)})` : '0 games'}
                                                    </span>
                                                </div>
                                                <div className="mps-meter">
                                                    <div className="mps-meter-fill fill-olive" style={{ width: `${(o.coopWinRate || 0) * 100}%` }} />
                                                </div>
                                            </div>

                                            <div className="mps-stat-line">
                                                <div className="mps-stat-line-top">
                                                    <span>Team victories</span>
                                                    <span>
                                                        {o.teamGames > 0 ? `${o.teamWins}/${o.teamGames} (${pct(o.teamWinRate)})` : '0 games'}
                                                    </span>
                                                </div>
                                                <div className="mps-meter">
                                                    <div className="mps-meter-fill fill-navy" style={{ width: `${(o.teamWinRate || 0) * 100}%` }} />
                                                </div>
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* When Games Were Played */}
                            <section className="mps-panel">
                                <div className="mps-panel-head">
                                    <h2 className="mps-panel-title">When you played</h2>
                                    <span className="mps-panel-sub">
                                        {summary.sessions.length} game {summary.sessions.length === 1 ? 'session' : 'sessions'} &middot; {ov.activeDays} active {ov.activeDays === 1 ? 'day' : 'days'}
                                    </span>
                                </div>
                                <ActivityHeatmap
                                    byDay={summary.byDay}
                                    selectedDay={selectedDay}
                                    onSelectDay={setSelectedDay}
                                />
                            </section>

                            <div className="mps-panels-row">
                                <section className="mps-panel">
                                    <div className="mps-panel-head">
                                        <h2 className="mps-panel-title">Games by month</h2>
                                        <span className="mps-panel-sub">Last {monthChartItems.length} active {monthChartItems.length === 1 ? 'month' : 'months'}</span>
                                    </div>
                                    <SimpleBarChart items={monthChartItems} emptyText="No monthly data yet." />
                                </section>

                                <section className="mps-panel">
                                    <div className="mps-panel-head">
                                        <h2 className="mps-panel-title">Day of week</h2>
                                        <span className="mps-panel-sub">Peak game nights</span>
                                    </div>
                                    <SimpleBarChart items={weekdayChartItems} emptyText="No weekday data yet." />
                                </section>

                                <section className="mps-panel">
                                    <div className="mps-panel-head">
                                        <h2 className="mps-panel-title">Time of day</h2>
                                        <span className="mps-panel-sub">Local 24-hour blocks</span>
                                    </div>
                                    <SimpleBarChart items={hourBlocks} emptyText="No time-of-day data yet." />
                                </section>
                            </div>

                            {/* Deep-Dive Tabs */}
                            <div className="mps-tabs" role="tablist">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'history'}
                                    className={`mps-tab ${activeTab === 'history' ? 'is-active' : ''}`}
                                    onClick={() => setActiveTab('history')}
                                >
                                    <FontAwesomeIcon icon={faHistory} />
                                    Match history ({summary.records.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'games'}
                                    className={`mps-tab ${activeTab === 'games' ? 'is-active' : ''}`}
                                    onClick={() => setActiveTab('games')}
                                >
                                    <FontAwesomeIcon icon={faGamepad} />
                                    By game ({summary.byGame.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'players'}
                                    className={`mps-tab ${activeTab === 'players' ? 'is-active' : ''}`}
                                    onClick={() => setActiveTab('players')}
                                >
                                    <FontAwesomeIcon icon={faUsers} />
                                    Players ({summary.byPlayer.length})
                                </button>
                            </div>

                            {activeTab === 'history' && (
                                <section aria-label="Match history">
                                    <div className="mps-subtabs">
                                        <span style={{ color: '#6b6455', fontSize: '0.9rem', fontWeight: 600 }}>
                                            Showing {summary.records.length} {summary.records.length === 1 ? 'match' : 'matches'} (newest first)
                                        </span>
                                        <div className="mps-chips">
                                            <button
                                                type="button"
                                                className={`mps-chip ${groupBySession ? 'is-active' : ''}`}
                                                onClick={() => setGroupBySession(true)}
                                            >
                                                By game night
                                            </button>
                                            <button
                                                type="button"
                                                className={`mps-chip ${!groupBySession ? 'is-active' : ''}`}
                                                onClick={() => setGroupBySession(false)}
                                            >
                                                Chronological list
                                            </button>
                                        </div>
                                    </div>

                                    {groupBySession ? (
                                        summary.sessions.map((sess) => (
                                            <div className="mps-session-block" key={sess.id}>
                                                <div className="mps-session-header">
                                                    <h3>{formatDateHeader(sess.endedAt)}</h3>
                                                    <span>
                                                        {sess.records.length} {sess.records.length === 1 ? 'game' : 'games'} &middot; {formatDuration(sess.totalDurationMs)} total play
                                                    </span>
                                                </div>
                                                <div className="mps-match-list">
                                                    {sess.records.map((rec) => (
                                                        <MatchCard
                                                            key={rec.matchId}
                                                            record={rec}
                                                            perspective={perspective}
                                                            onDelete={handleDeleteOne}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="mps-match-list">
                                            {summary.records.map((rec) => (
                                                <MatchCard
                                                    key={rec.matchId}
                                                    record={rec}
                                                    perspective={perspective}
                                                    onDelete={handleDeleteOne}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </section>
                            )}

                            {activeTab === 'games' && (
                                <section className="mps-games-grid" aria-label="Statistics by game">
                                    {summary.byGame.map((g) => (
                                        <button
                                            key={g.ruleName}
                                            type="button"
                                            className="mps-game-stat-card"
                                            onClick={() => {
                                                setGameFilter(gameFilter === g.ruleName ? 'all' : g.ruleName);
                                                setActiveTab('history');
                                            }}
                                            title="Click to filter match history to this game"
                                        >
                                            <div className="mps-game-stat-head">
                                                <GameGlyphBadge ruleName={g.ruleName} />
                                                <div>
                                                    <h3 className="mps-game-stat-name">{g.gameName}</h3>
                                                    <div className="mps-game-stat-meta">
                                                        {g.plays} {g.plays === 1 ? 'play' : 'plays'} &middot; avg {formatDuration(g.avgDurationMs)} &middot; last {formatDateHeader(g.lastPlayedAt)}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mps-game-stat-metrics">
                                                {hasFocusPlayer && g.mode === 'competitive' && (
                                                    <>
                                                        <span>1st: {g.first}</span>
                                                        <span>2nd: {g.second}</span>
                                                        <span>3rd: {g.third}</span>
                                                        {g.avgPosition !== null && <span>Avg #{g.avgPosition.toFixed(1)}</span>}
                                                    </>
                                                )}
                                                {(g.mode === 'cooperative' || (hasFocusPlayer && g.mode === 'team')) && g.decidedGames > 0 && (
                                                    <span>
                                                        {g.wins}W &ndash; {g.losses}L ({pct(g.winRate)})
                                                    </span>
                                                )}
                                                {g.bestScore !== null && (
                                                    <span>Best: {g.bestScore}</span>
                                                )}
                                                <span>Total: {formatDuration(g.totalDurationMs)}</span>
                                            </div>
                                        </button>
                                    ))}
                                </section>
                            )}

                            {activeTab === 'players' && (
                                <section className="mps-table-wrap" aria-label="Player leaderboard">
                                    <table className="mps-table">
                                        <thead>
                                            <tr>
                                                <th>Player</th>
                                                <th className="col-num">Games</th>
                                                <th className="col-num">Wins</th>
                                                <th className="col-num">Win %</th>
                                                <th className="col-num">1st</th>
                                                <th className="col-num">2nd</th>
                                                <th className="col-num">3rd</th>
                                                <th className="col-num">Avg Pos</th>
                                                <th>Favorite game</th>
                                                <th className="col-num">Time</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {summary.byPlayer.map((pl) => (
                                                <tr
                                                    key={pl.normalizedName}
                                                    title={`Click to view ${pl.name}'s stats`}
                                                    onClick={() => setPerspective({ playerName: pl.name })}
                                                >
                                                    <td>
                                                        <span className="mps-player-cell">
                                                            <PlayerBadgeAvatar icon={pl.icon} accent={pl.accent} name={pl.name} />
                                                            <span>{pl.name}</span>
                                                            {pl.selfGames > 0 && <span className="mps-badge badge-you">You</span>}
                                                        </span>
                                                    </td>
                                                    <td className="col-num">{pl.gamesPlayed}</td>
                                                    <td className="col-num">{pl.totalWins}</td>
                                                    <td className="col-num">{pct(pl.winRate)}</td>
                                                    <td className="col-num">{pl.first}</td>
                                                    <td className="col-num">{pl.second}</td>
                                                    <td className="col-num">{pl.third}</td>
                                                    <td className="col-num">{pl.avgPosition !== null ? '#' + pl.avgPosition.toFixed(2) : '—'}</td>
                                                    <td>{pl.favoriteGame ? `${pl.favoriteGame.gameName} (${pl.favoriteGame.plays})` : '—'}</td>
                                                    <td className="col-num">{formatDuration(pl.totalDurationMs)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </section>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    );
}

function mount() {
    const el = document.getElementById('stats-root');
    if (!el) return;
    const root = createRoot(el);
    root.render(<StatsApp />);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
    mount();
}
