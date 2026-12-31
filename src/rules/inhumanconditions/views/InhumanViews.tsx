/**
 * InhumanViews.tsx — Lobby, Form VK-82S Intake, Interrogation Desk,
 * Debrief, Case Log, Settings, and Main Page for Inhuman Conditions.
 *
 * All authoritative game state lives on the Host. Component state holds only
 * UI-only staging (selected draft card, armed stamp confirmation, prompt tab
 * filter, privacy shield toggle, local notes buffer) and resets automatically
 * when `game.gameId` or `game.publicSeq` advances.
 */

import * as React from 'react';
import { ViewPropsInterface } from '../../../common/interfaces';
import { fresh } from '../../../client/lib/game-kit/fresh';
import { MuteToggle } from '../../../client/lib/game-kit/MuteToggle';
import { People, PlayerAvatar, PlayerInline } from '../../lobby/players';
import { IC_COLORS } from '../InhumanAssets';
import {
    BACKGROUND_BY_ID,
    DURATION_OPTIONS,
    MODULES,
    MODULE_BY_ID,
    PENALTY_BY_ID,
} from '../InhumanData';
import {
    DEFAULT_OPTIONS,
    GameOutcome,
    InhumanOptions,
    Phase,
    VerdictStamp,
    ViewState,
    canKillInvestigator,
    canStartInterview,
    formatClock,
    isPlayerAttention,
    resolveOutcome,
} from '../InhumanGameState';
import sfx, { synth } from '../InhumanSound';
import {
    ActionSentence,
    BackgroundCardView,
    CaseClock,
    Icon,
    IdentityBadge,
    InterferenceAnswerKey,
    InterferenceMazeView,
    ModuleBadge,
    PenaltyCardView,
    PromptCardView,
    RoleBadge,
    StampMark,
    Ticker,
    cx,
} from './InhumanBits';
import { InhumanRulesView } from './InhumanRules';

const GAME_NAME = 'Inhuman Conditions';

// ===========================================================================
// Lobby
// ===========================================================================

interface LobbyProps extends ViewPropsInterface {
    options: InhumanOptions;
    preferredInvestigator: string | null;
    people: People;
    lobbyIds: string[];
    myId: string;
}

const LobbyHero: React.FC = () => (
    <div className="ic-hero" aria-hidden="true">
        <span className="ic-hero-badge is-inv">
            <Icon id="investigator" size={26} color={IC_COLORS.house} bg="#e6eef7" />
        </span>
        <span className="ic-hero-badge is-crest">
            <Icon id="bureau" size={38} color="#ffffff" bg={IC_COLORS.house} />
        </span>
        <span className="ic-hero-badge is-bot">
            <Icon id="robot" size={26} color={IC_COLORS.robotInk} bg={IC_COLORS.robotSoft} />
        </span>
    </div>
);

const LobbyBody: React.FC<LobbyProps & { host: boolean }> = ({
    MP: mp,
    options,
    preferredInvestigator,
    people,
    lobbyIds,
    myId,
    host,
}) => {
    const ids = lobbyIds || [];
    const n = ids.length || 1;
    const ok = n === 2;
    const opts: InhumanOptions = { ...DEFAULT_OPTIONS, ...(options || {}) };

    return (
        <div className="ic-page ic-lobby">
            <LobbyHero />
            {mp.getPluginView('lobby', 'SetNameWithLobby')}
            <p className="ic-lobby-note">
                {!ok
                    ? n < 2
                        ? 'Inhuman Conditions is a 2-player interrogation game. Waiting for a second player to join.'
                        : `Inhuman Conditions requires exactly 2 players (${n} currently in room).`
                    : host
                    ? '2 players ready. Choose roles, module, and timer below, then start the audit.'
                    : '2 players ready. Waiting for the host to open Form VK-82S.'}
            </p>

            {/* Investigator Assignment */}
            <div className="ic-panel">
                <h3>Who plays Investigator?</h3>
                <div className="ic-pick-grid" role="radiogroup" aria-label="Investigator assignment">
                    <button
                        type="button"
                        role="radio"
                        aria-checked={!preferredInvestigator}
                        className={cx('ic-pick-card', !preferredInvestigator && 'is-selected')}
                        disabled={!host}
                        onClick={
                            host
                                ? () => {
                                      sfx.tap();
                                      mp.setInvestigator(null);
                                  }
                                : undefined
                        }
                    >
                        <Icon id="dice" size={18} color={IC_COLORS.house} bg={IC_COLORS.soft} />
                        <span>Random</span>
                    </button>
                    {ids.map(id => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={preferredInvestigator === id}
                            className={cx('ic-pick-card', preferredInvestigator === id && 'is-selected')}
                            disabled={!host}
                            onClick={
                                host
                                    ? () => {
                                          sfx.tap();
                                          mp.setInvestigator(id);
                                      }
                                    : undefined
                            }
                        >
                            <PlayerAvatar p={people?.[id]} size={24} />
                            <span className="ic-ellipsis">{id === myId ? 'You' : people?.[id]?.name || 'Player'}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Module Packet Picker */}
            <div className="ic-panel">
                <div className="ic-panel-head">
                    <h3>Interrogation module</h3>
                    <span className="ic-eyebrow">Starter base packets</span>
                </div>
                <div className="ic-mod-grid" role="radiogroup" aria-label="Interrogation module">
                    <button
                        type="button"
                        role="radio"
                        aria-checked={opts.moduleId === 'random'}
                        className={cx('ic-mod-option', opts.moduleId === 'random' && 'is-selected')}
                        disabled={!host}
                        onClick={
                            host
                                ? () => {
                                      sfx.tap();
                                      mp.setModule('random');
                                  }
                                : undefined
                        }
                    >
                        <span className="ic-mod-icon" style={{ background: IC_COLORS.soft, color: IC_COLORS.house }}>
                            <Icon id="dice" size={18} color={IC_COLORS.house} bg={IC_COLORS.soft} />
                        </span>
                        <span className="ic-mod-meta">
                            <b>Random module</b>
                            <small>Bureau assigns any starter topic</small>
                        </span>
                    </button>
                    {MODULES.map(mod => {
                        const sel = opts.moduleId === mod.id;
                        return (
                            <button
                                key={mod.id}
                                type="button"
                                role="radio"
                                aria-checked={sel}
                                className={cx('ic-mod-option', sel && 'is-selected')}
                                disabled={!host}
                                onClick={
                                    host
                                        ? () => {
                                              sfx.tap();
                                              mp.setModule(mod.id);
                                          }
                                        : undefined
                                }
                            >
                                <span className="ic-mod-icon" style={{ background: mod.accent, color: mod.accentInk }}>
                                    <Icon id={mod.iconId} size={18} color={mod.accentInk} bg={mod.accent} />
                                </span>
                                <span className="ic-mod-meta">
                                    <b>{mod.name}</b>
                                    <small>{mod.subtitle}</small>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Timer Duration */}
            <div className="ic-panel">
                <h3>Interview clock</h3>
                <div className="ic-pick-grid" role="radiogroup" aria-label="Interview duration">
                    {DURATION_OPTIONS.map(opt => {
                        const sel = opts.durationSeconds === opt.seconds;
                        return (
                            <button
                                key={opt.seconds}
                                type="button"
                                role="radio"
                                aria-checked={sel}
                                className={cx('ic-pick-card is-col', sel && 'is-selected')}
                                disabled={!host}
                                onClick={
                                    host
                                        ? () => {
                                              sfx.tap();
                                              mp.setDuration(opt.seconds);
                                          }
                                        : undefined
                                }
                            >
                                <span className="ic-inline">
                                    <Icon id="timer" size={16} color={IC_COLORS.house} bg={IC_COLORS.soft} />
                                    <b>{opt.label}</b>
                                </span>
                                <small className="ic-muted">{opt.blurb}</small>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export class InhumanHostLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            home: { icon: 'home', label: 'Lobby', view: <LobbyBody {...this.props} host={true} /> },
            clients: { icon: 'users', label: 'Players', view: mp.getPluginView('lobby', 'host-roommanagement') },
            rules: { icon: 'book', label: 'Rules', view: <InhumanRulesView /> },
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { gameName: GAME_NAME, links });
    }
}

export class InhumanClientLobby extends React.Component<LobbyProps, {}> {
    public render() {
        const mp = this.props.MP;
        const links = {
            home: { icon: 'id-card', label: 'Lobby', view: <LobbyBody {...this.props} host={false} /> },
            rules: { icon: 'book', label: 'Rules', view: <InhumanRulesView /> },
        };
        return mp.getPluginView('gameshell', 'HostShell-Main', { gameName: GAME_NAME, links });
    }
}

// ===========================================================================
// Active Game Props & Helper Components
// ===========================================================================

export interface InhumanProps extends ViewPropsInterface {
    game: ViewState;
    people: People;
    myId: string;
    isHost: boolean;
}

/** 10-second visual elapsed timer for Violent Robot drives (non-blocking helper). */
const ViolentArmHelper: React.FC<{ armedAtMs: number | null }> = ({ armedAtMs }) => {
    const [now, setNow] = React.useState(Date.now());
    React.useEffect(() => {
        if (!armedAtMs) return;
        const iv = setInterval(() => setNow(Date.now()), 500);
        return () => clearInterval(iv);
    }, [armedAtMs]);

    if (!armedAtMs) return null;
    const elapsedSec = Math.max(0, Math.floor((now - armedAtMs) / 1000));
    const cleared = elapsedSec >= 10;
    return (
        <div className={cx('ic-arm-hint', cleared && 'is-cleared')}>
            <Icon
                id={cleared ? 'check' : 'timer'}
                size={15}
                color={cleared ? IC_COLORS.humanInk : IC_COLORS.violentInk}
                bg={cleared ? IC_COLORS.humanSoft : IC_COLORS.violentSoft}
            />
            <span>
                {cleared
                    ? '10-second window elapsed since checking your 2nd drive.'
                    : `10-second rule: ${elapsedSec}s elapsed since checking your 2nd drive (wait 10s after speaking it aloud).`}
            </span>
        </div>
    );
};

// ===========================================================================
// Game Table (Intake, Interview, Verdict)
// ===========================================================================

interface TableState {
    draftPenaltyId: string | null;
    draftBackgroundId: string | null;
    aliasInput: string;
    notesInput: string;
    promptFilter: 'all' | 'primary' | 'secondary' | 'cover';
    armedVerdict: VerdictStamp | null;
    armedKill: boolean;
    privacyHidden: boolean;
}

export class InhumanTable extends React.Component<InhumanProps, TableState> {
    constructor(props: InhumanProps) {
        super(props);
        this.state = {
            draftPenaltyId: null,
            draftBackgroundId: null,
            aliasInput: props.game.suspectAlias || '',
            notesInput: props.game.investigatorProgress?.notes || '',
            promptFilter: 'primary',
            armedVerdict: null,
            armedKill: false,
            privacyHidden: false,
        };
    }

    public componentDidUpdate(prev: InhumanProps) {
        const g = this.props.game;
        if (prev.game.gameId !== g.gameId) {
            this.setState({
                draftPenaltyId: null,
                draftBackgroundId: null,
                aliasInput: g.suspectAlias || '',
                notesInput: g.investigatorProgress?.notes || '',
                promptFilter: 'primary',
                armedVerdict: null,
                armedKill: false,
                privacyHidden: false,
            });
            return;
        }
        if (prev.game.publicSeq !== g.publicSeq) {
            // Reset transient selection drafts when phase changes
            if (prev.game.phase !== g.phase) {
                this.setState({
                    draftPenaltyId: null,
                    draftBackgroundId: null,
                    armedVerdict: null,
                    armedKill: false,
                });
            }
        }
    }

    private handleExpire = () => {
        if (this.props.isHost && this.props.game.phase === Phase.Interview) {
            this.props.MP.expireTimer();
        }
    };

    private handleMilestone = (_kind: 'warn60' | 'warn15') => {
        sfx.tickWarn();
    };

    private renderDossierHeader() {
        const { game: g, people, myId } = this.props;
        return (
            <div className="ic-dossier-head ic-panel">
                <div className="ic-dossier-top">
                    <span className="ic-case-tag">
                        <Icon id="bureau" size={16} color={IC_COLORS.house} bg={IC_COLORS.soft} />
                        <b>FORM VK-82S</b>
                        <span className="ic-mono">{g.caseNumber}</span>
                    </span>
                    <ModuleBadge moduleId={g.moduleId} compact />
                </div>
                <div className="ic-seat-strip">
                    <div className={cx('ic-seat-pill', g.investigatorId === myId && 'is-me')}>
                        <RoleBadge role="investigator" compact />
                        <PlayerInline p={people[g.investigatorId]} me={g.investigatorId === myId} size={20} />
                    </div>
                    <div className={cx('ic-seat-pill', g.suspectId === myId && 'is-me')}>
                        <RoleBadge role="suspect" compact />
                        <PlayerInline p={people[g.suspectId]} me={g.suspectId === myId} size={20} />
                    </div>
                </div>
                {(g.phase === Phase.Interview || g.phase === Phase.Verdict) && (
                    <CaseClock
                        gameId={g.gameId}
                        timer={g.timer}
                        active={g.phase === Phase.Interview}
                        onMilestone={this.handleMilestone}
                        onExpire={this.handleExpire}
                    />
                )}
            </div>
        );
    }

    private renderPenaltyInvestigator() {
        const { game: g, MP: mp, people, myId } = this.props;
        const isInv = g.myRole === 'investigator';
        const sel = this.state.draftPenaltyId;
        const selCard = sel ? PENALTY_BY_ID[sel] : null;

        if (!isInv) {
            return (
                <div className="ic-panel ic-wait-panel">
                    <div className="ic-step-eyebrow">Intake step 1 of 4 &middot; Penalty draft</div>
                    <h3>Waiting for the Investigator</h3>
                    <p className="ic-muted">
                        <PlayerInline p={people[g.investigatorId]} me={g.investigatorId === myId} size={18} /> is reviewing 3 Penalty slips and discarding 1 before sending you the remaining 2.
                    </p>
                </div>
            );
        }

        return (
            <div className="ic-panel">
                <div className="ic-step-eyebrow">Intake step 1 of 4 &middot; Penalty veto</div>
                <h3>Discard 1 Penalty slip</h3>
                <p className="ic-muted">
                    Pick the Penalty you want to <b>remove</b>. The remaining 2 slips go to the Suspect, who chooses the active Penalty.
                </p>
                <div className="ic-slip-list">
                    {g.penaltyOfferIds.map(id => {
                        const card = PENALTY_BY_ID[id];
                        if (!card) return null;
                        return (
                            <PenaltyCardView
                                key={id}
                                card={card}
                                selected={sel === id}
                                badge={sel === id ? 'Discard' : undefined}
                                onClick={() => {
                                    sfx.tap();
                                    this.setState({ draftPenaltyId: sel === id ? null : id });
                                }}
                            />
                        );
                    })}
                </div>
                <div className="ic-action-dock">
                    <button
                        type="button"
                        className="ic-btn primary block"
                        disabled={!selCard}
                        onClick={() => {
                            if (!selCard) return;
                            mp.discardPenalty(selCard.id);
                        }}
                    >
                        {selCard ? `Discard "${selCard.title}" & pass other 2` : 'Tap 1 Penalty slip to discard'}
                    </button>
                </div>
            </div>
        );
    }

    private renderPenaltySuspect() {
        const { game: g, MP: mp, people, myId } = this.props;
        const isSus = g.myRole === 'suspect';
        const sel = this.state.draftPenaltyId;
        const selCard = sel ? PENALTY_BY_ID[sel] : null;

        if (!isSus) {
            return (
                <div className="ic-panel">
                    <div className="ic-step-eyebrow">Intake step 1 of 4 &middot; Penalty selection</div>
                    <h3>Waiting for Suspect to choose</h3>
                    <p className="ic-muted">
                        <PlayerInline p={people[g.suspectId]} me={g.suspectId === myId} size={18} /> is picking the active Penalty from these 2 slips:
                    </p>
                    <div className="ic-slip-list">
                        {g.penaltyOfferIds.map(id => {
                            const card = PENALTY_BY_ID[id];
                            return card ? <PenaltyCardView key={id} card={card} compact /> : null;
                        })}
                    </div>
                </div>
            );
        }

        return (
            <div className="ic-panel">
                <div className="ic-step-eyebrow">Intake step 1 of 4 &middot; Choose active Penalty</div>
                <h3>Select 1 Penalty for this audit</h3>
                <p className="ic-muted">
                    If you turn out to be a Robot and violate your Fault, you must perform this Penalty aloud. Choose the one you can slip into conversation naturally.
                </p>
                <div className="ic-slip-list">
                    {g.penaltyOfferIds.map(id => {
                        const card = PENALTY_BY_ID[id];
                        if (!card) return null;
                        return (
                            <PenaltyCardView
                                key={id}
                                card={card}
                                selected={sel === id}
                                badge={sel === id ? 'Selected' : undefined}
                                onClick={() => {
                                    sfx.tap();
                                    this.setState({ draftPenaltyId: sel === id ? null : id });
                                }}
                            />
                        );
                    })}
                </div>
                <div className="ic-action-dock">
                    <button
                        type="button"
                        className="ic-btn primary block"
                        disabled={!selCard}
                        onClick={() => {
                            if (!selCard) return;
                            mp.choosePenalty(selCard.id);
                        }}
                    >
                        {selCard ? `Confirm "${selCard.title}" as Penalty` : 'Tap 1 Penalty slip to select'}
                    </button>
                </div>
            </div>
        );
    }

    private renderSecretInducerCard(inInterview: boolean) {
        const { game: g, MP: mp } = this.props;
        const mod = MODULE_BY_ID[g.moduleId] || MODULES[0];
        const inducer = g.suspectInducer;
        const tracker = g.suspectTracker;

        if (!inducer) {
            return (
                <div className="ic-panel ic-inducer-draw">
                    <div className="ic-step-eyebrow">Step 4 &middot; Secret Inducer card</div>
                    <h3>Draw your identity card</h3>
                    <p className="ic-muted">
                        12-card deck: <b>6 Human</b>, <b>3 Patient Robot</b>, <b>3 Violent Robot</b>. Keep your screen facing away from the Investigator.
                    </p>
                    <button
                        type="button"
                        className="ic-btn primary block"
                        onClick={() => mp.drawInducer()}
                    >
                        <Icon id="eye" size={16} color="#ffffff" bg={IC_COLORS.house} />
                        <span>Draw &amp; inspect Inducer card</span>
                    </button>
                </div>
            );
        }

        if (this.state.privacyHidden) {
            return (
                <div className="ic-panel ic-privacy-cover">
                    <div className="ic-privacy-inner">
                        <Icon id="eye_off" size={28} color={IC_COLORS.muted} bg={IC_COLORS.soft} />
                        <h3>Secret dossier shielded</h3>
                        <p className="ic-muted">Card {inducer.serial} hidden from onlookers.</p>
                        <button
                            type="button"
                            className="ic-btn primary"
                            onClick={() => {
                                sfx.tap();
                                this.setState({ privacyHidden: false });
                            }}
                        >
                            <Icon id="eye" size={16} color="#ffffff" bg={IC_COLORS.house} />
                            <span>Reveal my Inducer card</span>
                        </button>
                    </div>
                </div>
            );
        }

        const isHuman = inducer.identity === 'human';
        const isPatient = inducer.identity === 'patient_robot';
        const isViolent = inducer.identity === 'violent_robot';
        const faultText = isPatient ? inducer.patientCard?.fault : isViolent ? inducer.violentCard?.fault : null;
        const clarification = isPatient ? inducer.patientCard?.clarification : isViolent ? inducer.violentCard?.clarification : null;
        const code = isPatient ? inducer.patientCard?.code : isViolent ? inducer.violentCard?.code : null;
        const killCheck =
            isViolent && tracker
                ? canKillInvestigator({
                      phase: g.phase,
                      identity: inducer.identity,
                      completedTasks: tracker.completedTasks,
                      timerExpired: g.timer.expired,
                  })
                : null;

        return (
            <div className={cx('ic-panel ic-inducer-card', `is-${inducer.identity}`)}>
                <div className="ic-inducer-top">
                    <IdentityBadge identity={inducer.identity} code={code} />
                    <span className="ic-inducer-right">
                        <span className="ic-mono ic-muted">{inducer.serial}</span>
                        <button
                            type="button"
                            className="ic-btn small ghost"
                            onClick={() => {
                                sfx.tap();
                                this.setState({ privacyHidden: true });
                            }}
                        >
                            <Icon id="eye_off" size={14} color={IC_COLORS.ink} bg="transparent" />
                            <span>Hide</span>
                        </button>
                    </span>
                </div>

                {isHuman && (
                    <>
                        <div className="ic-human-note">
                            <b>You are Human.</b> Speak naturally, roleplay your Background, and avoid accidentally performing the active Penalty. If stamped <b>HUMAN</b>, both players win.
                        </div>
                        <InterferenceMazeView maze={mod.maze} />
                    </>
                )}

                {(isPatient || isViolent) && (
                    <>
                        <div className="ic-fault-box">
                            <div className="ic-fault-head">
                                <Icon
                                    id="fault"
                                    size={16}
                                    color={isViolent ? IC_COLORS.violentInk : IC_COLORS.patientInk}
                                    bg={isViolent ? IC_COLORS.violentSoft : IC_COLORS.patientSoft}
                                />
                                <b>Hidden Fault (Restriction)</b>
                            </div>
                            <p className="ic-fault-text">{faultText}</p>
                            {clarification && <p className="ic-muted">{clarification}</p>}
                            <p className="ic-fault-rule">
                                Every time you break this Fault during the interview, you must covertly perform the active Penalty.
                            </p>
                        </div>

                        {!inInterview && (
                            <div className="ic-robot-key">
                                <div className="ic-step-eyebrow">Instant Robot Parse &middot; Interference Answer Key</div>
                                <InterferenceAnswerKey
                                    maze={mod.maze}
                                    caption="As a Robot, you parse the sequence instantly. Pretend to study it briefly if needed."
                                />
                            </div>
                        )}

                        {inInterview && tracker && (
                            <div className="ic-tracker-box">
                                <div className="ic-tracker-row">
                                    <span>
                                        <b>Unperformed Fault Violations:</b>{' '}
                                        <span className={cx('ic-count-pill', tracker.violations > 0 && 'is-warn')}>
                                            {tracker.violations}
                                        </span>
                                    </span>
                                    <span className="ic-muted">Penalties performed: {tracker.penaltiesPerformed}</span>
                                </div>
                                {tracker.violations > 0 && (
                                    <p className="ic-warn-line">
                                        Perform the active Penalty aloud {tracker.violations} time{tracker.violations === 1 ? '' : 's'} to clear your debt.
                                    </p>
                                )}
                                <div className="ic-btns">
                                    <button
                                        type="button"
                                        className="ic-btn small"
                                        disabled={g.phase !== Phase.Interview}
                                        onClick={() => {
                                            sfx.tap();
                                            mp.adjustViolation(1);
                                        }}
                                    >
                                        <Icon id="plus" size={13} color={IC_COLORS.ink} bg="transparent" />
                                        <span>Broke Fault (+1)</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="ic-btn small tint"
                                        disabled={g.phase !== Phase.Interview}
                                        onClick={() => {
                                            sfx.check();
                                            mp.adjustViolation(-1);
                                        }}
                                    >
                                        <Icon id="check" size={13} color={IC_COLORS.house} bg="transparent" />
                                        <span>Performed Penalty</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {isViolent && inducer.violentCard && (
                            <div className="ic-drives-box">
                                <div className="ic-fault-head">
                                    <Icon id="task" size={16} color={IC_COLORS.violentInk} bg={IC_COLORS.violentSoft} />
                                    <b>Violent Drives (Complete any 2 of 3)</b>
                                </div>
                                <div className="ic-drives-list">
                                    {inducer.violentCard.tasks.map((task, idx) => {
                                        const done = Boolean(tracker?.completedTasks[idx]);
                                        return (
                                            <button
                                                key={idx}
                                                type="button"
                                                className={cx('ic-drive-item', done && 'is-done')}
                                                disabled={!inInterview || g.phase !== Phase.Interview}
                                                aria-pressed={done}
                                                onClick={() => {
                                                    sfx.check();
                                                    mp.toggleTask(idx);
                                                }}
                                            >
                                                <span className={cx('ic-checkbox', done && 'is-checked')}>
                                                    {done && <Icon id="check" size={12} color="#ffffff" bg="transparent" />}
                                                </span>
                                                <span>{task}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {inInterview && tracker && killCheck && (
                                    <div className="ic-kill-dock">
                                        {killCheck.ok && <ViolentArmHelper armedAtMs={tracker.killArmedAtMs} />}
                                        {!this.state.armedKill ? (
                                            <button
                                                type="button"
                                                className="ic-btn danger block"
                                                disabled={!killCheck.ok}
                                                onClick={() => {
                                                    sfx.tap();
                                                    this.setState({ armedKill: true });
                                                }}
                                            >
                                                <Icon id="kill" size={16} color="#ffffff" bg="transparent" />
                                                <span>
                                                    {killCheck.ok
                                                        ? 'Eliminate Investigator (2+ drives complete)'
                                                        : killCheck.reason || 'Complete 2 drives to unlock'}
                                                </span>
                                            </button>
                                        ) : (
                                            <div className="ic-confirm-bar is-danger">
                                                <span>Signal your attack aloud &amp; confirm elimination?</span>
                                                <div className="ic-btns">
                                                    <button
                                                        type="button"
                                                        className="ic-btn danger"
                                                        onClick={() => mp.triggerKill()}
                                                    >
                                                        <Icon id="kill" size={16} color="#ffffff" bg="transparent" />
                                                        <span>Confirm elimination</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="ic-btn ghost"
                                                        onClick={() => {
                                                            sfx.tap();
                                                            this.setState({ armedKill: false });
                                                        }}
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        );
    }

    private renderIntakePhase() {
        const { game: g, MP: mp } = this.props;
        const isInv = g.myRole === 'investigator';
        const mod = MODULE_BY_ID[g.moduleId] || MODULES[0];
        const activePenalty = g.activePenaltyId ? PENALTY_BY_ID[g.activePenaltyId] : null;
        const activeBg = g.activeBackgroundId ? BACKGROUND_BY_ID[g.activeBackgroundId] : null;
        const calCount = g.calibrationChecks.filter(Boolean).length;
        const startCheck = canStartInterview(g);
        const selBg = this.state.draftBackgroundId;

        return (
            <>
                <div className="ic-two-col">
                    {/* Column 1: Calibration & Background */}
                    <div className="ic-col">
                        {activePenalty && (
                            <div className="ic-panel">
                                <div className="ic-step-eyebrow">Step 2 &middot; Penalty calibration ({calCount}/3)</div>
                                <PenaltyCardView card={activePenalty} badge="Active Penalty" />
                                <p className="ic-muted">
                                    {isInv
                                        ? 'Ask the Suspect aloud to perform this Penalty 3 times and check each box once satisfied.'
                                        : 'Perform the active Penalty 3 times aloud as directed by the Investigator.'}
                                </p>
                                <div className="ic-cal-row">
                                    {[0, 1, 2].map(idx => {
                                        const checked = g.calibrationChecks[idx];
                                        return (
                                            <button
                                                key={idx}
                                                type="button"
                                                className={cx('ic-cal-box', checked && 'is-checked')}
                                                disabled={!isInv}
                                                aria-pressed={checked}
                                                onClick={
                                                    isInv
                                                        ? () => mp.toggleCalibration(idx)
                                                        : undefined
                                                }
                                            >
                                                <span className={cx('ic-checkbox', checked && 'is-checked')}>
                                                    {checked && <Icon id="check" size={12} color="#ffffff" bg="transparent" />}
                                                </span>
                                                <span>Calibration #{idx + 1}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="ic-panel">
                            <div className="ic-step-eyebrow">Step 3 &middot; Suspect Background</div>
                            {activeBg ? (
                                <>
                                    <BackgroundCardView card={activeBg} showPromptLine={isInv} />
                                    {g.suspectAlias && (
                                        <p className="ic-alias-line">
                                            Suspect alias on record: <b>{g.suspectAlias}</b>
                                        </p>
                                    )}
                                    {isInv && (
                                        <p className="ic-muted">
                                            Read the line above aloud and let the Suspect introduce their persona before starting the clock.
                                        </p>
                                    )}
                                </>
                            ) : isInv ? (
                                <>
                                    <h3>Waiting for Suspect to pick a Background</h3>
                                    <p className="ic-muted">Offered dossiers:</p>
                                    <div className="ic-slip-list">
                                        {g.backgroundOfferIds.map(id => {
                                            const bg = BACKGROUND_BY_ID[id];
                                            return bg ? <BackgroundCardView key={id} card={bg} /> : null;
                                        })}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <h3>Choose your Background</h3>
                                    <p className="ic-muted">
                                        Pick 1 persona to roleplay during the interview, and optionally give yourself an alias.
                                    </p>
                                    <div className="ic-slip-list">
                                        {g.backgroundOfferIds.map(id => {
                                            const bg = BACKGROUND_BY_ID[id];
                                            if (!bg) return null;
                                            return (
                                                <BackgroundCardView
                                                    key={id}
                                                    card={bg}
                                                    selected={selBg === id}
                                                    onClick={() => {
                                                        sfx.tap();
                                                        this.setState({ draftBackgroundId: selBg === id ? null : id });
                                                    }}
                                                />
                                            );
                                        })}
                                    </div>
                                    <label className="ic-field">
                                        <span>Optional character name / alias</span>
                                        <input
                                            type="text"
                                            maxLength={40}
                                            placeholder="e.g., Chet Vance"
                                            value={this.state.aliasInput}
                                            onChange={e => this.setState({ aliasInput: e.target.value })}
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        className="ic-btn primary block"
                                        disabled={!selBg}
                                        onClick={() => {
                                            if (!selBg) return;
                                            mp.chooseBackground(selBg, this.state.aliasInput);
                                        }}
                                    >
                                        {selBg && BACKGROUND_BY_ID[selBg]
                                            ? `Adopt "${BACKGROUND_BY_ID[selBg].title}"`
                                            : 'Tap 1 Background card to adopt'}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Column 2: Cover Sheet (Investigator) or Inducer Card (Suspect) */}
                    <div className="ic-col">
                        {isInv ? (
                            <div className="ic-panel">
                                <div className="ic-step-eyebrow">Step 4 &middot; Cover Sheet &amp; Interference Task</div>
                                <div className="ic-inline" style={{ justifyContent: 'space-between' }}>
                                    <h3>{mod.name} — Answer Key</h3>
                                    <span className={cx('ic-pill', g.inducerDrawn && 'is-good')}>
                                        {g.inducerDrawn ? 'Inducer drawn' : 'Awaiting Suspect draw'}
                                    </span>
                                </div>
                                <p className="ic-muted">{mod.coverSummary}</p>
                                <InterferenceAnswerKey maze={mod.maze} />
                                <div className="ic-sample-qs">
                                    <b>Ask one sequence check aloud:</b>
                                    <ul>
                                        {mod.maze.sampleQuestions.map((q, i) => (
                                            <li key={i}>&ldquo;{q}&rdquo;</li>
                                        ))}
                                    </ul>
                                </div>
                                <button
                                    type="button"
                                    className={cx('ic-cal-box is-wide', g.interferenceDone && 'is-checked')}
                                    aria-pressed={g.interferenceDone}
                                    onClick={() => mp.setInterferenceDone(!g.interferenceDone)}
                                >
                                    <span className={cx('ic-checkbox', g.interferenceDone && 'is-checked')}>
                                        {g.interferenceDone && <Icon id="check" size={12} color="#ffffff" bg="transparent" />}
                                    </span>
                                    <span>Interference Task answered &amp; logged on Form VK-82S</span>
                                </button>
                            </div>
                        ) : (
                            this.renderSecretInducerCard(false)
                        )}
                    </div>
                </div>

                {/* Single Stable Action Area */}
                <div className="ic-panel ic-action-dock">
                    {isInv ? (
                        <>
                            <div className="ic-dock-hint">
                                {startCheck.ok
                                    ? `Form VK-82S complete. Start the ${formatClock(g.timer.durationMs)} clock to begin questioning.`
                                    : startCheck.reason}
                            </div>
                            <button
                                type="button"
                                className="ic-btn primary block"
                                disabled={!startCheck.ok}
                                onClick={() => mp.startInterview()}
                            >
                                <Icon id="play" size={16} color="#ffffff" bg="transparent" />
                                <span>
                                    {startCheck.ok
                                        ? `Begin ${formatClock(g.timer.durationMs)} interview`
                                        : startCheck.reason || 'Complete Intake checklist'}
                                </span>
                            </button>
                        </>
                    ) : (
                        <div className="ic-dock-hint">
                            {!g.activeBackgroundId
                                ? 'Choose your Background card above.'
                                : !g.inducerDrawn
                                ? 'Draw and inspect your secret Inducer card above.'
                                : startCheck.ok
                                ? 'Intake complete. Waiting for the Investigator to start the clock.'
                                : `Waiting on Investigator: ${startCheck.reason}.`}
                        </div>
                    )}
                </div>
            </>
        );
    }

    private renderInterviewOrVerdict() {
        const { game: g, MP: mp } = this.props;
        const isInv = g.myRole === 'investigator';
        const isVerdict = g.phase === Phase.Verdict;
        const mod = MODULE_BY_ID[g.moduleId] || MODULES[0];
        const activePenalty = g.activePenaltyId ? PENALTY_BY_ID[g.activePenaltyId] : null;
        const activeBg = g.activeBackgroundId ? BACKGROUND_BY_ID[g.activeBackgroundId] : null;

        // Shared pinned context strip: Active Penalty + Background
        const contextStrip = (
            <div className="ic-context-grid">
                {activePenalty && <PenaltyCardView card={activePenalty} badge="Active Penalty" compact />}
                {activeBg && (
                    <div className="ic-slip is-compact">
                        <div className="ic-slip-head">
                            <span className="ic-slip-icon is-bg">
                                <Icon id="background" size={14} color={IC_COLORS.house} bg="#e6eef7" />
                            </span>
                            <b>{activeBg.title}</b>
                            {g.suspectAlias && <span className="ic-pill">{g.suspectAlias}</span>}
                        </div>
                        <p className="ic-slip-text">{activeBg.cue}</p>
                    </div>
                )}
            </div>
        );

        if (!isInv) {
            return (
                <>
                    {contextStrip}
                    {isVerdict && (
                        <div className="ic-panel ic-verdict-banner">
                            <Icon id="stamp" size={22} color={IC_COLORS.robot} bg={IC_COLORS.robotSoft} />
                            <div>
                                <h3>Time is up</h3>
                                <p className="ic-muted">Conversation stops. Waiting for the Investigator to stamp HUMAN or ROBOT.</p>
                            </div>
                        </div>
                    )}
                    {this.renderSecretInducerCard(true)}
                </>
            );
        }

        // Investigator Interview Workspace
        const asked = g.investigatorProgress?.askedPromptIds || [];
        const primaryPrompts = mod.prompts.filter(p => p.tier === 'primary');
        const secondaryPrompts = mod.prompts.filter(p => p.tier === 'secondary');
        const filter = this.state.promptFilter;
        const visiblePrompts =
            filter === 'primary'
                ? primaryPrompts
                : filter === 'secondary'
                ? secondaryPrompts
                : filter === 'all'
                ? mod.prompts
                : [];

        return (
            <>
                {contextStrip}

                {isVerdict && (
                    <div className="ic-panel ic-verdict-banner is-urgent">
                        <Icon id="stamp" size={22} color={IC_COLORS.robot} bg={IC_COLORS.robotSoft} />
                        <div>
                            <h3>Time expired &mdash; stamp your verdict</h3>
                            <p className="ic-muted">No further questions allowed. Stamp Form VK-82S with HUMAN or ROBOT below.</p>
                        </div>
                    </div>
                )}

                <div className="ic-two-col">
                    {/* Prompt Deck */}
                    <div className="ic-col ic-col-wide">
                        <div className="ic-panel">
                            <div className="ic-panel-head">
                                <h3>Investigator packet &middot; {mod.name}</h3>
                                <span className="ic-muted">{asked.length}/{mod.prompts.length} asked</span>
                            </div>
                            <div className="ic-filter-row" role="tablist" aria-label="Investigator prompt filters">
                                {(
                                    [
                                        { id: 'primary', label: `Primary (${primaryPrompts.length})` },
                                        { id: 'secondary', label: `Secondary (${secondaryPrompts.length})` },
                                        { id: 'all', label: `All (${mod.prompts.length})` },
                                        { id: 'cover', label: 'Cover Sheet' },
                                    ] as const
                                ).map(tab => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={filter === tab.id}
                                        className={cx('ic-filter-pill', filter === tab.id && 'is-on')}
                                        onClick={() => {
                                            sfx.tap();
                                            this.setState({ promptFilter: tab.id });
                                        }}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {filter === 'cover' ? (
                                <div className="ic-cover-ref">
                                    <p>{mod.coverSummary}</p>
                                    <InterferenceAnswerKey maze={mod.maze} />
                                </div>
                            ) : (
                                <div className="ic-prompt-list">
                                    {visiblePrompts.map(prompt => (
                                        <PromptCardView
                                            key={prompt.id}
                                            prompt={prompt}
                                            asked={asked.indexOf(prompt.id) !== -1}
                                            onToggleAsked={() => {
                                                sfx.check();
                                                mp.togglePromptAsked(prompt.id);
                                            }}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Private Form VK-82S Notes + Stamps */}
                    <div className="ic-col">
                        <div className="ic-panel">
                            <div className="ic-panel-head">
                                <h3>Investigator notes</h3>
                                <span className="ic-eyebrow">Private until debrief</span>
                            </div>
                            <textarea
                                className="ic-notes-area"
                                rows={4}
                                maxLength={600}
                                placeholder="Jot suspicious hesitations, Penalty sightings, or topic deflections..."
                                value={this.state.notesInput}
                                onChange={e => this.setState({ notesInput: e.target.value })}
                                onBlur={() => mp.updateNotes(this.state.notesInput)}
                            />
                        </div>

                        <div className="ic-panel ic-action-dock">
                            <div className="ic-panel-head">
                                <h3>Official stamps</h3>
                                {!isVerdict && (
                                    <button
                                        type="button"
                                        className="ic-btn small ghost"
                                        onClick={() => mp.togglePause()}
                                    >
                                        <Icon
                                            id={g.timer.paused ? 'play' : 'pause'}
                                            size={13}
                                            color={IC_COLORS.ink}
                                            bg="transparent"
                                        />
                                        <span>{g.timer.paused ? 'Resume clock' : 'Pause clock'}</span>
                                    </button>
                                )}
                            </div>
                            <p className="ic-muted">
                                Stamp at any time once you are certain, or immediately when the clock hits 0:00.
                            </p>

                            {!this.state.armedVerdict ? (
                                <div className="ic-stamp-actions">
                                    <button
                                        type="button"
                                        className="ic-stamp-btn is-human"
                                        onClick={() => {
                                            sfx.tap();
                                            this.setState({ armedVerdict: 'human' });
                                        }}
                                    >
                                        <Icon id="human" size={20} color={IC_COLORS.humanInk} bg={IC_COLORS.humanSoft} />
                                        <span>Stamp HUMAN</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="ic-stamp-btn is-robot"
                                        onClick={() => {
                                            sfx.tap();
                                            this.setState({ armedVerdict: 'robot' });
                                        }}
                                    >
                                        <Icon id="robot" size={20} color={IC_COLORS.robotInk} bg={IC_COLORS.robotSoft} />
                                        <span>Stamp ROBOT</span>
                                    </button>
                                </div>
                            ) : (
                                <div className={cx('ic-confirm-bar', this.state.armedVerdict === 'robot' ? 'is-danger' : 'is-human')}>
                                    <span>
                                        Lock final verdict as <b>{this.state.armedVerdict.toUpperCase()}</b>?
                                    </span>
                                    <div className="ic-btns">
                                        <button
                                            type="button"
                                            className={cx('ic-btn', this.state.armedVerdict === 'robot' ? 'danger' : 'human')}
                                            onClick={() => {
                                                const v = this.state.armedVerdict;
                                                if (v) mp.stampVerdict(v);
                                            }}
                                        >
                                            <Icon id="stamp" size={16} color="#ffffff" bg="transparent" />
                                            <span>Confirm {this.state.armedVerdict.toUpperCase()}</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="ic-btn ghost"
                                            onClick={() => {
                                                sfx.tap();
                                                this.setState({ armedVerdict: null });
                                            }}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </>
        );
    }

    public render() {
        const { game: g, people, myId } = this.props;
        return (
            <div className="ic-page">
                {this.renderDossierHeader()}
                <Ticker action={g.lastAction} people={people} me={myId} />
                {g.phase === Phase.PenaltyInvestigator && this.renderPenaltyInvestigator()}
                {g.phase === Phase.PenaltySuspect && this.renderPenaltySuspect()}
                {g.phase === Phase.Intake && this.renderIntakePhase()}
                {(g.phase === Phase.Interview || g.phase === Phase.Verdict) && this.renderInterviewOrVerdict()}
            </div>
        );
    }
}

// ===========================================================================
// Game Over Debrief
// ===========================================================================

function outcomeCopy(outcome: GameOutcome | null): { title: string; subtitle: string; tone: 'win' | 'loss' | 'split' } {
    switch (outcome) {
        case 'certified_human':
            return {
                title: 'Suspect certified Human',
                subtitle: 'Both players win. Paperwork filed in triplicate — you may go home.',
                tone: 'win',
            };
        case 'wrongful_termination':
            return {
                title: 'Wrongful termination of a Human',
                subtitle: 'Both players lose. An innocent citizen was flagged as synthetic.',
                tone: 'loss',
            };
        case 'robot_caught':
            return {
                title: 'Robot uncovered',
                subtitle: 'Investigator wins. The Bureau commends your vigilance.',
                tone: 'split',
            };
        case 'robot_escaped':
            return {
                title: 'Robot passed inspection',
                subtitle: 'Suspect wins. A synthetic slipped past Form VK-82S undetected.',
                tone: 'split',
            };
        case 'investigator_killed':
            return {
                title: 'Investigator eliminated',
                subtitle: 'Violent Robot wins. Two internal drives completed before the clock ran out.',
                tone: 'split',
            };
        default:
            return { title: 'Case closed', subtitle: 'Audit concluded.', tone: 'split' };
    }
}

export const InhumanGameOverView: React.FC<InhumanProps> = ({ game: g, people, myId, isHost, MP: mp }) => {
    const rev = g.reveal;
    const copy = outcomeCopy(g.outcome);
    const mod = MODULE_BY_ID[g.moduleId] || MODULES[0];
    const activePenalty = g.activePenaltyId ? PENALTY_BY_ID[g.activePenaltyId] : null;
    const discardedPenalty = rev?.discardedPenaltyId ? PENALTY_BY_ID[rev.discardedPenaltyId] : null;
    const activeBg = g.activeBackgroundId ? BACKGROUND_BY_ID[g.activeBackgroundId] : null;
    const isFresh = fresh(myId, `${g.gameId}-over`, 5000);
    const stampKind: 'human' | 'robot' | 'killed' = g.killedByViolentRobot ? 'killed' : g.verdict || 'human';
    const resolved = rev
        ? resolveOutcome(rev.inducer.identity, g.verdict, g.killedByViolentRobot)
        : { outcome: g.outcome, investigatorWon: false, suspectWon: false };

    const iWon = myId === g.investigatorId ? resolved.investigatorWon : resolved.suspectWon;

    return (
        <div className="ic-page ic-over">
            <div className={cx('ic-panel ic-result-card', iWon ? 'is-win' : 'is-loss')}>
                <div className="ic-result-top">
                    <span className="ic-mono ic-muted">CASE {g.caseNumber} &middot; {mod.name}</span>
                    {g.endedRemainingMs !== null && (
                        <span className="ic-pill">{formatClock(g.endedRemainingMs)} remaining</span>
                    )}
                </div>
                <div className="ic-result-stamp-wrap">
                    <StampMark kind={stampKind} size="lg" animated={isFresh} />
                </div>
                <h2>{copy.title}</h2>
                <p className="ic-muted">{copy.subtitle}</p>
                <div className="ic-personal-banner">
                    <Icon
                        id={iWon ? 'check' : 'cross'}
                        size={16}
                        color={iWon ? IC_COLORS.humanInk : IC_COLORS.robotInk}
                        bg={iWon ? IC_COLORS.humanSoft : IC_COLORS.robotSoft}
                    />
                    <b>{iWon ? 'You won this case.' : 'You lost this case.'}</b>
                </div>

                {isHost ? (
                    <div className="ic-btns">
                        <button type="button" className="ic-btn primary" onClick={() => mp.restartGame(true)}>
                            <Icon id="swap" size={16} color="#ffffff" bg="transparent" />
                            <span>Swap roles &amp; play again</span>
                        </button>
                        <button type="button" className="ic-btn" onClick={() => mp.restartGame(false)}>
                            Play again (same roles)
                        </button>
                        <button type="button" className="ic-btn ghost" onClick={() => mp.backToLobby()}>
                            Back to lobby
                        </button>
                    </div>
                ) : (
                    <p className="ic-muted">Waiting for the host to start the next case.</p>
                )}
            </div>

            <div className="ic-two-col">
                {/* Players & Verdict Summary */}
                <div className="ic-col">
                    <div className="ic-panel">
                        <h3>Case participants</h3>
                        <div className="ic-roster-rows">
                            <div className="ic-roster-row">
                                <div className="ic-inline">
                                    <RoleBadge role="investigator" compact />
                                    <PlayerInline p={people[g.investigatorId]} me={g.investigatorId === myId} size={22} />
                                </div>
                                <span className={cx('ic-pill', resolved.investigatorWon ? 'is-good' : 'is-bad')}>
                                    {resolved.investigatorWon ? 'Won' : 'Lost'}
                                </span>
                            </div>
                            <div className="ic-roster-row">
                                <div className="ic-inline">
                                    <RoleBadge role="suspect" compact />
                                    <PlayerInline p={people[g.suspectId]} me={g.suspectId === myId} size={22} />
                                </div>
                                <span className={cx('ic-pill', resolved.suspectWon ? 'is-good' : 'is-bad')}>
                                    {resolved.suspectWon ? 'Won' : 'Lost'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="ic-panel">
                        <h3>Intake record</h3>
                        <div className="ic-record-rows">
                            <div>
                                <span className="ic-muted">Module</span>
                                <ModuleBadge moduleId={g.moduleId} compact />
                            </div>
                            {activeBg && (
                                <div>
                                    <span className="ic-muted">Background</span>
                                    <b>{activeBg.title}{g.suspectAlias ? ` (${g.suspectAlias})` : ''}</b>
                                </div>
                            )}
                            {activePenalty && (
                                <div>
                                    <span className="ic-muted">Active Penalty</span>
                                    <b>{activePenalty.title}</b>
                                </div>
                            )}
                            {discardedPenalty && (
                                <div>
                                    <span className="ic-muted">Investigator vetoed</span>
                                    <span>{discardedPenalty.title}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Revealed Secret Inducer */}
                {rev && (
                    <div className="ic-col">
                        <div className={cx('ic-panel ic-inducer-card', `is-${rev.inducer.identity}`)}>
                            <div className="ic-inducer-top">
                                <IdentityBadge
                                    identity={rev.inducer.identity}
                                    code={rev.inducer.patientCard?.code || rev.inducer.violentCard?.code}
                                />
                                <span className="ic-mono ic-muted">{rev.inducer.serial}</span>
                            </div>
                            {rev.inducer.identity === 'human' && (
                                <p>The Suspect was genuinely <b>Human</b> — no Faults or hidden Drives.</p>
                            )}
                            {rev.inducer.patientCard && (
                                <div className="ic-fault-box">
                                    <b>Fault: {rev.inducer.patientCard.title}</b>
                                    <p>{rev.inducer.patientCard.fault}</p>
                                    <p className="ic-muted">
                                        Logged penalties performed: {rev.tracker.penaltiesPerformed} &middot; Uncleared violations: {rev.tracker.violations}
                                    </p>
                                </div>
                            )}
                            {rev.inducer.violentCard && (
                                <>
                                    <div className="ic-fault-box">
                                        <b>Fault: {rev.inducer.violentCard.title}</b>
                                        <p>{rev.inducer.violentCard.fault}</p>
                                        <p className="ic-muted">
                                            Logged penalties performed: {rev.tracker.penaltiesPerformed} &middot; Uncleared violations: {rev.tracker.violations}
                                        </p>
                                    </div>
                                    <div className="ic-drives-box">
                                        <b>Violent Drives</b>
                                        <ul className="ic-reveal-drives">
                                            {rev.inducer.violentCard.tasks.map((t, idx) => {
                                                const done = rev.tracker.completedTasks[idx];
                                                return (
                                                    <li key={idx} className={cx(done && 'is-done')}>
                                                        <Icon
                                                            id={done ? 'check' : 'cross'}
                                                            size={13}
                                                            color={done ? IC_COLORS.humanInk : IC_COLORS.muted}
                                                            bg="transparent"
                                                        />
                                                        <span>{t}</span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                </>
                            )}
                            {rev.investigatorNotes && (
                                <div className="ic-reveal-notes">
                                    <span className="ic-eyebrow">Investigator&rsquo;s private notes</span>
                                    <p>{rev.investigatorNotes}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

// ===========================================================================
// Log & Settings Tabs
// ===========================================================================

const InhumanLogView: React.FC<InhumanProps> = ({ game: g, people, myId }) => (
    <div className="ic-page">
        <div className="ic-panel">
            <h3>Case transcript &middot; {g.caseNumber}</h3>
            {g.log.length === 0 ? (
                <p className="ic-muted">No entries recorded yet.</p>
            ) : (
                <ol className="ic-log-list">
                    {[...g.log].reverse().map(entry => (
                        <li key={entry.id} className="ic-log-row">
                            <span className="ic-mono ic-muted">#{entry.id}</span>
                            <span>
                                <ActionSentence action={entry} people={people} me={myId} />
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    </div>
);

const InhumanSettingsView: React.FC<InhumanProps> = ({ isHost, MP: mp, game: g }) => {
    const mod = MODULE_BY_ID[g.moduleId] || MODULES[0];
    return (
        <div className="ic-page">
            <div className="ic-panel">
                <h3>Sound</h3>
                <MuteToggle synth={synth} className="ic-btn tint" label={true} />
            </div>
            <div className="ic-panel">
                <h3>Current case</h3>
                <div className="ic-inline">
                    <ModuleBadge moduleId={g.moduleId} />
                    <span className="ic-pill">{formatClock(g.timer.durationMs)} clock</span>
                </div>
                <p className="ic-muted">{mod.coverSummary}</p>
            </div>
            {isHost && (
                <div className="ic-panel">
                    <h3>Host controls</h3>
                    <div className="ic-btns">
                        <button
                            type="button"
                            className="ic-btn primary"
                            onClick={() => {
                                if (window.confirm('Start a new case with swapped Investigator and Suspect roles?')) {
                                    mp.restartGame(true);
                                }
                            }}
                        >
                            Swap roles &amp; restart
                        </button>
                        <button
                            type="button"
                            className="ic-btn"
                            onClick={() => {
                                if (window.confirm('Deal a fresh case with the same roles?')) {
                                    mp.restartGame(false);
                                }
                            }}
                        >
                            Restart case
                        </button>
                        <button
                            type="button"
                            className="ic-btn ghost"
                            onClick={() => {
                                if (window.confirm('End this case and return to the lobby?')) {
                                    mp.backToLobby();
                                }
                            }}
                        >
                            Back to lobby
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

// ===========================================================================
// Main Page (gameshell wrapper + prop-diff sound cues)
// ===========================================================================

export class InhumanMainPage extends React.Component<InhumanProps, {}> {
    private timers: ReturnType<typeof setTimeout>[] = [];

    private later(fn: () => void, ms: number) {
        this.timers.push(setTimeout(fn, ms));
    }

    public componentDidUpdate(prev: InhumanProps) {
        const a = prev.game;
        const b = this.props.game;
        if (!a || !b) return;
        const me = this.props.myId;

        if (a.gameId !== b.gameId) {
            if (isPlayerAttention(b, me)) {
                this.later(() => sfx.turn(), 500);
            }
            return;
        }

        const act = b.lastAction;
        if (!act || (a.lastAction && a.lastAction.id === act.id)) return;

        switch (act.type) {
            case 'penalty_discarded':
            case 'penalty_chosen':
            case 'background_chosen':
            case 'inducer_drawn':
                sfx.paper();
                break;
            case 'calibration_updated':
            case 'interference_checked':
                sfx.check();
                break;
            case 'interview_started':
                sfx.startClock();
                break;
            case 'timer_paused':
            case 'timer_resumed':
                sfx.tap();
                break;
            case 'timer_expired':
                sfx.buzzer();
                break;
            case 'verdict_stamped': {
                sfx.stamp();
                if (b.reveal) {
                    const res = resolveOutcome(b.reveal.inducer.identity, b.verdict, false);
                    const iWon = me === b.investigatorId ? res.investigatorWon : res.suspectWon;
                    this.later(() => (iWon ? sfx.win() : sfx.lose()), 420);
                }
                return;
            }
            case 'investigator_killed': {
                sfx.kill();
                const iWon = me === b.suspectId;
                this.later(() => (iWon ? sfx.win() : sfx.lose()), 500);
                return;
            }
            default:
                break;
        }

        const wasMyTurn = isPlayerAttention(a, me);
        const nowMyTurn = isPlayerAttention(b, me);
        if (!wasMyTurn && nowMyTurn) {
            this.later(() => sfx.turn(), 350);
        }
    }

    public componentWillUnmount() {
        this.timers.forEach(t => clearTimeout(t));
        this.timers = [];
    }

    public render() {
        const mp = this.props.MP;
        const g = this.props.game;
        if (!g || !this.props.people) return null;

        const over = g.phase === Phase.GameOver;
        const attention = !over && isPlayerAttention(g, this.props.myId);
        const isInv = g.myRole === 'investigator';

        const links: any = {
            home: {
                icon: over ? 'clipboard-list' : 'file-signature',
                label: over ? 'Debrief' : 'Dossier',
                view: over ? <InhumanGameOverView {...this.props} /> : <InhumanTable {...this.props} />,
            },
            log: {
                icon: 'scroll',
                label: 'Log',
                view: <InhumanLogView {...this.props} />,
            },
            rules: {
                icon: 'book',
                label: 'Rules',
                view: <InhumanRulesView />,
            },
            settings: {
                icon: 'cogs',
                label: 'Settings',
                view: <InhumanSettingsView {...this.props} />,
            },
        };

        return mp.getPluginView('gameshell', 'HostShell-Main', {
            links,
            gameName: GAME_NAME,
            topBarContent: (
                <span className="ic-topbar">
                    <span className="ic-topbar-role" title={isInv ? 'Investigator' : 'Suspect'}>
                        <Icon
                            id={isInv ? 'investigator' : 'suspect'}
                            size={15}
                            color="#ffffff"
                            bg="#353535"
                        />
                        <span>{isInv ? 'Investigator' : 'Suspect'}</span>
                    </span>
                    {!over && (g.phase === Phase.Interview || g.phase === Phase.Verdict) && (
                        <CaseClock gameId={g.gameId} timer={g.timer} active={g.phase === Phase.Interview} compact />
                    )}
                    <MuteToggle synth={synth} />
                </span>
            ),
            roomClassName: attention ? 'attention-bg' : '',
        });
    }
}
