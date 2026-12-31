/**
 * InhumanBits.tsx — Reusable visual building blocks for Inhuman Conditions.
 *
 * Flat minimalist bureaucratic dossier components: vector icons via Glyph,
 * rubber stamps, module badges, Interference Maze & Answer Key diagrams,
 * synchronized drift-free countdown clock, prompt cards, and structured ticker.
 */

import * as React from 'react';
import { Glyph } from '../../../client/lib/game-kit/Glyph';
import { People, PlayerInline } from '../../lobby/players';
import { IC_COLORS, IC_ICONS } from '../InhumanAssets';
import {
    BACKGROUND_BY_ID,
    BackgroundCard,
    MODULE_BY_ID,
    MazePuzzle,
    PENALTY_BY_ID,
    PenaltyCard,
    PromptCard,
    SuspectIdentity,
} from '../InhumanData';
import {
    ActionRecord,
    Role,
    VerdictStamp,
    ViewTimer,
    formatClock,
} from '../InhumanGameState';

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

// ===========================================================================
// Icons & Badges
// ===========================================================================

export const Icon: React.FC<{
    id: string;
    size?: number;
    color?: string;
    bg?: string;
    className?: string;
    title?: string;
}> = ({ id, size = 18, color = 'currentColor', bg = '#ffffff', className, title }) => (
    <Glyph icons={IC_ICONS} id={id} size={size} color={color} bg={bg} className={className} title={title} />
);

export const RoleBadge: React.FC<{ role: Role; compact?: boolean }> = ({ role, compact }) => {
    const isInv = role === 'investigator';
    return (
        <span className={cx('ic-badge', isInv ? 'is-inv' : 'is-sus', compact && 'is-compact')}>
            <Icon
                id={isInv ? 'investigator' : 'suspect'}
                size={compact ? 14 : 16}
                color={isInv ? IC_COLORS.house : IC_COLORS.amberInk}
                bg={isInv ? '#e6eef7' : IC_COLORS.amberSoft}
            />
            <span>{isInv ? 'Investigator' : 'Suspect'}</span>
        </span>
    );
};

export const IdentityBadge: React.FC<{ identity: SuspectIdentity; code?: string | null }> = ({ identity, code }) => {
    const meta =
        identity === 'human'
            ? { label: 'Human', icon: 'human', cls: 'is-human', color: IC_COLORS.humanInk, bg: IC_COLORS.humanSoft }
            : identity === 'patient_robot'
            ? {
                  label: 'Patient Robot',
                  icon: 'patient',
                  cls: 'is-patient',
                  color: IC_COLORS.patientInk,
                  bg: IC_COLORS.patientSoft,
              }
            : {
                  label: 'Violent Robot',
                  icon: 'violent',
                  cls: 'is-violent',
                  color: IC_COLORS.violentInk,
                  bg: IC_COLORS.violentSoft,
              };
    return (
        <span className={cx('ic-id-badge', meta.cls)}>
            <Icon id={meta.icon} size={16} color={meta.color} bg={meta.bg} />
            <span>{meta.label}</span>
            {code && <span className="ic-code">{code}</span>}
        </span>
    );
};

export const ModuleBadge: React.FC<{ moduleId: string; compact?: boolean }> = ({ moduleId, compact }) => {
    const mod = MODULE_BY_ID[moduleId];
    if (!mod) return null;
    return (
        <span
            className={cx('ic-mod-badge', compact && 'is-compact')}
            style={{ background: mod.accent, color: mod.accentInk }}
        >
            <Icon id={mod.iconId} size={compact ? 14 : 16} color={mod.accentInk} bg={mod.accent} />
            <span>{mod.name}</span>
        </span>
    );
};

export const StampMark: React.FC<{
    kind: 'human' | 'robot' | 'killed';
    size?: 'sm' | 'lg';
    animated?: boolean;
}> = ({ kind, size = 'lg', animated }) => {
    const label = kind === 'human' ? 'HUMAN' : kind === 'robot' ? 'ROBOT' : 'ELIMINATED';
    const iconId = kind === 'human' ? 'human' : kind === 'robot' ? 'robot' : 'kill';
    const color =
        kind === 'human' ? IC_COLORS.human : kind === 'robot' ? IC_COLORS.robot : IC_COLORS.violent;
    const bg =
        kind === 'human' ? IC_COLORS.humanSoft : kind === 'robot' ? IC_COLORS.robotSoft : IC_COLORS.violentSoft;
    return (
        <span className={cx('ic-stamp', `is-${kind}`, `sz-${size}`, animated && 'is-slam')}>
            <Icon id={iconId} size={size === 'lg' ? 22 : 14} color={color} bg={bg} />
            <span>{label}</span>
        </span>
    );
};

// ===========================================================================
// Interference Answer Key (Investigator Cover Sheet & Robot Cards)
// ===========================================================================

export const InterferenceAnswerKey: React.FC<{ maze: MazePuzzle; caption?: string }> = ({ maze, caption }) => {
    const n = maze.answerCycle.length;
    const cxCenter = 90;
    const cyCenter = 76;
    const radius = 50;

    const coords = maze.answerCycle.map((letter, idx) => {
        const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
        return {
            letter,
            x: cxCenter + radius * Math.cos(angle),
            y: cyCenter + radius * Math.sin(angle),
        };
    });

    return (
        <div className="ic-answer-key">
            <svg viewBox="0 0 180 152" className="ic-key-svg" role="img" aria-label={`Letter sequence: ${maze.answerCycle.join(' to ')}`}>
                <circle cx={cxCenter} cy={cyCenter} r={radius} fill="none" stroke={IC_COLORS.line} strokeWidth="2" strokeDasharray="4 4" />
                {coords.map((pt, idx) => {
                    const next = coords[(idx + 1) % n];
                    const dx = next.x - pt.x;
                    const dy = next.y - pt.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const ux = dx / dist;
                    const uy = dy / dist;
                    const sx = pt.x + ux * 16;
                    const sy = pt.y + uy * 16;
                    const ex = next.x - ux * 17;
                    const ey = next.y - uy * 17;
                    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
                    const mx = (sx + ex) / 2;
                    const my = (sy + ey) / 2;
                    return (
                        <g key={`${pt.letter}-${next.letter}`}>
                            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={IC_COLORS.house} strokeWidth="2.2" strokeLinecap="round" />
                            <polygon
                                points="-4,-3.5 4,0 -4,3.5"
                                fill={IC_COLORS.house}
                                transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${deg.toFixed(1)})`}
                            />
                        </g>
                    );
                })}
                {coords.map(pt => (
                    <g key={pt.letter}>
                        <circle cx={pt.x} cy={pt.y} r="13" fill="#ffffff" stroke={IC_COLORS.house} strokeWidth="2.2" />
                        <text
                            x={pt.x}
                            y={pt.y + 4.5}
                            textAnchor="middle"
                            fontSize="12.5"
                            fontWeight="800"
                            fill={IC_COLORS.ink}
                            fontFamily="Outfit, Inter, sans-serif"
                        >
                            {pt.letter}
                        </text>
                    </g>
                ))}
            </svg>
            <div className="ic-key-linear">
                {maze.answerCycle.map((letter, idx) => (
                    <React.Fragment key={letter}>
                        <span className="ic-key-pill">{letter}</span>
                        {idx < maze.answerCycle.length - 1 && <span className="ic-key-arrow" aria-hidden="true">&rarr;</span>}
                    </React.Fragment>
                ))}
                <span className="ic-key-arrow" aria-hidden="true">&rarr;</span>
                <span className="ic-key-pill is-loop">{maze.answerCycle[0]}</span>
            </div>
            {caption && <p className="ic-muted ic-key-caption">{caption}</p>}
        </div>
    );
};

// ===========================================================================
// Interference Maze (Human Inducer Card Only — Visually Tangled Paths)
// ===========================================================================

const MAZE_STROKES = ['#2f4d6e', '#237455', '#8a5a14', '#5b4b8a', '#2e6d82', '#9b4242'];

export const InterferenceMazeView: React.FC<{ maze: MazePuzzle }> = ({ maze }) => (
    <div className="ic-maze-box">
        <div className="ic-maze-head">
            <Icon id="maze" size={16} color={IC_COLORS.humanInk} bg={IC_COLORS.humanSoft} />
            <b>Interference Task</b>
            <span className="ic-muted">Follow the arrows to answer the Investigator&rsquo;s sequence check.</span>
        </div>
        <svg viewBox="0 0 240 160" className="ic-maze-svg" role="img" aria-label="Letter sequence maze">
            <rect x="2" y="2" width="236" height="156" rx="10" fill="#faf7f0" stroke={IC_COLORS.line} strokeWidth="1.5" />
            {maze.edges.map((edge, idx) => {
                const col = MAZE_STROKES[idx % MAZE_STROKES.length];
                return (
                    <g key={`${edge.from}-${edge.to}`}>
                        {/* Halo underpass so crossing strands stay readable */}
                        <path d={edge.d} fill="none" stroke="#faf7f0" strokeWidth="6" strokeLinecap="round" />
                        <path d={edge.d} fill="none" stroke={col} strokeWidth="2.4" strokeLinecap="round" />
                        <polygon
                            points="-4.5,-3.6 4.5,0 -4.5,3.6"
                            fill={col}
                            transform={`translate(${edge.arrowX}, ${edge.arrowY}) rotate(${edge.arrowDeg})`}
                        />
                    </g>
                );
            })}
            {maze.nodes.map(node => (
                <g key={node.letter}>
                    <circle cx={node.x} cy={node.y} r="14" fill="#ffffff" stroke={IC_COLORS.ink} strokeWidth="2" />
                    <text
                        x={node.x}
                        y={node.y + 4.8}
                        textAnchor="middle"
                        fontSize="13.5"
                        fontWeight="800"
                        fill={IC_COLORS.ink}
                        fontFamily="Outfit, Inter, sans-serif"
                    >
                        {node.letter}
                    </text>
                </g>
            ))}
        </svg>
    </div>
);

// ===========================================================================
// Synchronized Countdown Clock (Clock-Skew Immune)
// ===========================================================================

interface CaseClockProps {
    gameId: number;
    timer: ViewTimer;
    active: boolean;
    compact?: boolean;
    onMilestone?: (kind: 'warn60' | 'warn15') => void;
    onExpire?: () => void;
}

interface CaseClockState {
    displayMs: number;
}

export class CaseClock extends React.Component<CaseClockProps, CaseClockState> {
    private anchorLocalMs = Date.now();
    private anchorRemainingMs = 0;
    private interval: ReturnType<typeof setInterval> | null = null;
    private warned60 = false;
    private warned15 = false;
    private expireFired = false;

    constructor(props: CaseClockProps) {
        super(props);
        this.anchorLocalMs = Date.now();
        this.anchorRemainingMs = props.timer.remainingMs;
        this.state = { displayMs: props.timer.remainingMs };
    }

    public componentDidMount() {
        this.syncInterval();
    }

    public componentDidUpdate(prev: CaseClockProps) {
        const gameChanged = prev.gameId !== this.props.gameId;
        const syncChanged = prev.timer.syncSeq !== this.props.timer.syncSeq;
        const activeChanged = prev.active !== this.props.active;

        if (gameChanged) {
            this.warned60 = false;
            this.warned15 = false;
            this.expireFired = false;
        }
        if (gameChanged || syncChanged || activeChanged) {
            this.anchorLocalMs = Date.now();
            this.anchorRemainingMs = this.props.timer.remainingMs;
            if (this.props.timer.remainingMs > 60_000) this.warned60 = false;
            if (this.props.timer.remainingMs > 15_000) this.warned15 = false;
            if (!this.props.timer.expired && this.props.timer.remainingMs > 0) this.expireFired = false;
            this.setState({ displayMs: this.props.timer.remainingMs });
            this.syncInterval();
        }
    }

    public componentWillUnmount() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }

    private syncInterval() {
        const shouldRun = this.props.active && !this.props.timer.paused && !this.props.timer.expired;
        if (shouldRun && !this.interval) {
            this.interval = setInterval(() => this.tick(), 250);
        } else if (!shouldRun && this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }

    private tick() {
        const elapsed = Date.now() - this.anchorLocalMs;
        const rem = Math.max(0, this.anchorRemainingMs - elapsed);
        if (rem !== this.state.displayMs) {
            this.setState({ displayMs: rem });
        }
        if (rem <= 60_000 && rem > 15_000 && !this.warned60) {
            this.warned60 = true;
            if (this.props.onMilestone) this.props.onMilestone('warn60');
        }
        if (rem <= 15_000 && rem > 0 && !this.warned15) {
            this.warned15 = true;
            if (this.props.onMilestone) this.props.onMilestone('warn15');
        }
        if (rem <= 0 && !this.expireFired) {
            this.expireFired = true;
            if (this.props.onExpire) this.props.onExpire();
        }
    }

    public render() {
        const { timer, active, compact } = this.props;
        const ms = active ? this.state.displayMs : timer.remainingMs;
        const pct = timer.durationMs > 0 ? Math.max(0, Math.min(100, (ms / timer.durationMs) * 100)) : 0;
        const low = active && ms <= 60_000 && ms > 15_000;
        const urgent = (active && ms <= 15_000) || timer.expired;

        if (compact) {
            return (
                <span className={cx('ic-topclock', low && 'is-low', urgent && 'is-urgent', timer.paused && 'is-paused')}>
                    <Icon id="timer" size={15} color="#ffffff" bg="#353535" />
                    <span>{formatClock(ms)}</span>
                </span>
            );
        }

        return (
            <div className={cx('ic-clock-bar', low && 'is-low', urgent && 'is-urgent', timer.paused && 'is-paused')}>
                <div className="ic-clock-row">
                    <span className="ic-clock-left">
                        <Icon
                            id={timer.paused ? 'pause' : 'timer'}
                            size={18}
                            color={urgent ? IC_COLORS.robot : low ? IC_COLORS.amber : IC_COLORS.house}
                            bg="#ffffff"
                        />
                        <b className="ic-clock-digits">{formatClock(ms)}</b>
                        <span className="ic-clock-status">
                            {timer.expired
                                ? 'Time expired — stamp immediately'
                                : timer.paused
                                ? 'Paused'
                                : active
                                ? 'Interview in progress'
                                : 'Ready for Intake'}
                        </span>
                    </span>
                    <span className="ic-clock-total">{formatClock(timer.durationMs)} total</span>
                </div>
                <div className="ic-clock-track" aria-hidden="true">
                    <div className="ic-clock-fill" style={{ width: `${pct}%` }} />
                </div>
            </div>
        );
    }
}

// ===========================================================================
// Cards: Penalty, Background, Investigator Prompt
// ===========================================================================

export const PenaltyCardView: React.FC<{
    card: PenaltyCard;
    selected?: boolean;
    badge?: string;
    onClick?: () => void;
    compact?: boolean;
}> = ({ card, selected, badge, onClick, compact }) => {
    const body = (
        <>
            <div className="ic-slip-head">
                <span className="ic-slip-icon is-penalty">
                    <Icon id="penalty" size={compact ? 14 : 16} color={IC_COLORS.amberInk} bg={IC_COLORS.amberSoft} />
                </span>
                <b>{card.title}</b>
                {badge && <span className="ic-pill">{badge}</span>}
            </div>
            <p className="ic-slip-text">{card.instruction}</p>
            {!compact && card.calibrationHint && <p className="ic-slip-hint">{card.calibrationHint}</p>}
        </>
    );

    if (onClick) {
        return (
            <button
                type="button"
                className={cx('ic-slip ic-slip-btn', selected && 'is-selected', compact && 'is-compact')}
                onClick={onClick}
            >
                {body}
            </button>
        );
    }
    return <div className={cx('ic-slip', compact && 'is-compact')}>{body}</div>;
};

export const BackgroundCardView: React.FC<{
    card: BackgroundCard;
    selected?: boolean;
    onClick?: () => void;
    showPromptLine?: boolean;
}> = ({ card, selected, onClick, showPromptLine }) => {
    const body = (
        <>
            <div className="ic-slip-head">
                <span className="ic-slip-icon is-bg">
                    <Icon id="background" size={16} color={IC_COLORS.house} bg="#e6eef7" />
                </span>
                <b>{card.title}</b>
            </div>
            <p className="ic-slip-text">{showPromptLine ? card.promptLine : card.cue}</p>
        </>
    );
    if (onClick) {
        return (
            <button type="button" className={cx('ic-slip ic-slip-btn', selected && 'is-selected')} onClick={onClick}>
                {body}
            </button>
        );
    }
    return <div className="ic-slip">{body}</div>;
};

export const PromptCardView: React.FC<{
    prompt: PromptCard;
    asked: boolean;
    onToggleAsked: () => void;
}> = ({ prompt, asked, onToggleAsked }) => {
    const isPrimary = prompt.tier === 'primary';
    return (
        <div className={cx('ic-prompt-card', isPrimary ? 'is-primary' : 'is-secondary', asked && 'is-asked')}>
            <div className="ic-prompt-top">
                <span className={cx('ic-prompt-tag', isPrimary ? 'is-primary' : 'is-secondary')}>
                    <Icon
                        id={isPrimary ? 'prompt_primary' : 'prompt_secondary'}
                        size={14}
                        color={isPrimary ? IC_COLORS.house : IC_COLORS.patientInk}
                        bg={isPrimary ? '#e6eef7' : IC_COLORS.patientSoft}
                    />
                    <span>{isPrimary ? `Primary ${prompt.number}` : `Secondary ${prompt.number}`}</span>
                </span>
                <b className="ic-prompt-title">{prompt.title}</b>
                <button
                    type="button"
                    className={cx('ic-asked-btn', asked && 'is-on')}
                    onClick={onToggleAsked}
                    aria-pressed={asked}
                >
                    <Icon id="check" size={12} color={asked ? '#ffffff' : IC_COLORS.muted} bg="transparent" />
                    <span>{asked ? 'Asked' : 'Mark asked'}</span>
                </button>
            </div>
            <p className="ic-prompt-directive">{prompt.directive}</p>
            <ul className="ic-prompt-questions">
                {prompt.suggestedPrompts.map((q, i) => (
                    <li key={i}>&ldquo;{q}&rdquo;</li>
                ))}
            </ul>
            {prompt.notes && <p className="ic-prompt-note">{prompt.notes}</p>}
        </div>
    );
};

// ===========================================================================
// Move Ticker & Structured Log Line
// ===========================================================================

export const ActionSentence: React.FC<{ action: ActionRecord; people: People; me: string }> = ({ action, people, me }) => {
    const actor = <PlayerInline p={people[action.playerId]} me={action.playerId === me} size={18} />;

    switch (action.type) {
        case 'game_start':
            return (
                <>
                    {actor} opened Form VK-82S as <b>Investigator</b>.
                </>
            );
        case 'penalty_discarded':
            return (
                <>
                    {actor} discarded one Penalty slip and passed two to the Suspect.
                </>
            );
        case 'penalty_chosen': {
            const p = action.penaltyId ? PENALTY_BY_ID[action.penaltyId] : null;
            return (
                <>
                    {actor} selected active Penalty: <b>{p ? p.title : 'Penalty'}</b>.
                </>
            );
        }
        case 'background_chosen': {
            const bg = action.backgroundId ? BACKGROUND_BY_ID[action.backgroundId] : null;
            return (
                <>
                    {actor} established Background: <b>{bg ? bg.title : 'Background'}</b>.
                </>
            );
        }
        case 'calibration_updated':
            return (
                <>
                    {actor} logged Penalty calibration <b>{action.calibrationCount || 0}/3</b>.
                </>
            );
        case 'inducer_drawn':
            return (
                <>
                    {actor} drew and inspected their secret Inducer card.
                </>
            );
        case 'interference_checked':
            return (
                <>
                    {actor} updated the Interference Task check on Form VK-82S.
                </>
            );
        case 'interview_started':
            return (
                <>
                    {actor} started the interview clock. Interrogation is live.
                </>
            );
        case 'timer_paused':
            return (
                <>
                    {actor} paused the interview clock.
                </>
            );
        case 'timer_resumed':
            return (
                <>
                    {actor} resumed the interview clock.
                </>
            );
        case 'timer_expired':
            return (
                <>
                    Interview timer reached <b>0:00</b>. Investigator must stamp a verdict.
                </>
            );
        case 'verdict_stamped': {
            const v: VerdictStamp = action.verdict || 'human';
            return (
                <>
                    {actor} stamped Form VK-82S: <StampMark kind={v} size="sm" />
                </>
            );
        }
        case 'investigator_killed':
            return (
                <>
                    {actor} completed Violent Robot drives and <b>eliminated the Investigator</b>.
                </>
            );
        default:
            return <>{actor} updated the dossier.</>;
    }
};

export const Ticker: React.FC<{ action: ActionRecord | null; people: People; me: string }> = ({ action, people, me }) => {
    if (!action) return null;
    const iconId =
        action.type === 'verdict_stamped'
            ? 'stamp'
            : action.type === 'investigator_killed'
            ? 'kill'
            : action.type === 'interview_started' || action.type === 'timer_expired'
            ? 'timer'
            : action.type === 'penalty_chosen' || action.type === 'penalty_discarded'
            ? 'penalty'
            : 'clipboard';
    return (
        <div key={action.id} className="ic-ticker" aria-live="polite">
            <Icon id={iconId} size={16} color={IC_COLORS.house} bg={IC_COLORS.soft} />
            <span className="ic-ticker-body">
                <ActionSentence action={action} people={people} me={me} />
            </span>
        </div>
    );
};
