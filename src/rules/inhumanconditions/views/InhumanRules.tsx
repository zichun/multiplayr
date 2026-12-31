/**
 * InhumanRules.tsx — Icon-led rules reference for Inhuman Conditions.
 *
 * Uses the game's real badges, icons, and stamp marks so the reference matches
 * what players see on the table (DESIGN_GUIDE §13.4).
 */

import * as React from 'react';
import { IC_COLORS } from '../InhumanAssets';
import { MODULES } from '../InhumanData';
import { Icon, IdentityBadge, InterferenceAnswerKey, RoleBadge, StampMark } from './InhumanBits';

export const InhumanRulesView: React.FC = () => (
    <div className="ic-page ic-rules">
        <div className="ic-panel">
            <div className="ic-rules-head">
                <span className="ic-rules-crest">
                    <Icon id="bureau" size={28} color={IC_COLORS.house} bg="#e6eef7" />
                </span>
                <div>
                    <h2>Inhuman Conditions</h2>
                    <p className="ic-muted">
                        A 2-player, 5-minute conversational interrogation game of bureaucratic deduction. Talk aloud in person or over voice chat while using your devices for private dossiers.
                    </p>
                </div>
            </div>
        </div>

        <div className="ic-panel">
            <h3>The two roles</h3>
            <div className="ic-rules-grid">
                <div className="ic-rule-card">
                    <RoleBadge role="investigator" />
                    <p>
                        Interrogate the Suspect using the module&rsquo;s Primary and Secondary prompt cards. Before time runs out, stamp Form VK-82S with <StampMark kind="human" size="sm" /> or <StampMark kind="robot" size="sm" />.
                    </p>
                </div>
                <div className="ic-rule-card">
                    <RoleBadge role="suspect" />
                    <p>
                        Secretly draw 1 card from the 12-card Inducer deck (<b>6 Human</b>, <b>3 Patient Robot</b>, <b>3 Violent Robot</b>) and roleplay your assigned Background while following your hidden rules.
                    </p>
                </div>
            </div>
        </div>

        <div className="ic-panel">
            <h3>Intake procedure (Form VK-82S)</h3>
            <ol className="ic-rule-steps">
                <li>
                    <b>Select a Penalty:</b> The Investigator sees 3 Penalty slips and discards 1. The Suspect chooses 1 of the remaining 2 as the active Penalty.
                </li>
                <li>
                    <b>Calibrate 3 times:</b> The Investigator asks the Suspect to perform the active Penalty 3 times aloud, checking off each box so both players agree what counts.
                </li>
                <li>
                    <b>Establish Background:</b> The Suspect picks 1 of 3 Background cards and answers the Investigator&rsquo;s opening background prompt.
                </li>
                <li>
                    <b>Inducer &amp; Interference Task:</b> The Suspect draws their secret Inducer card. The Investigator asks a sequence question from the Cover Sheet Answer Key. Humans trace a visual maze; Robots parse the cycle instantly while reading their hidden rules.
                </li>
                <li>
                    <b>Begin the 5-minute interview:</b> Robot Faults and Violent Drives apply strictly once the clock starts.
                </li>
            </ol>
            <div className="ic-rules-key-sample">
                <InterferenceAnswerKey
                    maze={MODULES[0].maze}
                    caption="Example Cover Sheet Answer Key: ask which letter follows another in the loop."
                />
            </div>
        </div>

        <div className="ic-panel">
            <h3>The three Suspect identities</h3>
            <div className="ic-rules-stack">
                <div className="ic-rule-row">
                    <IdentityBadge identity="human" />
                    <p>
                        <b>6 of 12 cards (50%).</b> Speak freely and avoid accidentally performing the Penalty. You win together with the Investigator if stamped <b>HUMAN</b>; both players lose if you are stamped <b>ROBOT</b>.
                    </p>
                </div>
                <div className="ic-rule-row">
                    <IdentityBadge identity="patient_robot" code="P" />
                    <p>
                        <b>3 of 12 cards (25%).</b> Bound by a secret <b>Fault</b> (conversational restriction). Each time you violate your Fault, you must covertly perform the active Penalty before the interview ends. Win by getting stamped <b>HUMAN</b>.
                    </p>
                </div>
                <div className="ic-rule-row">
                    <IdentityBadge identity="violent_robot" code="V" />
                    <p>
                        <b>3 of 12 cards (25%).</b> Has both a <b>Fault</b> and <b>3 Drives</b>. Complete any <b>2 of 3 Drives</b>, wait 10 seconds, and trigger <b>Eliminate Investigator</b> before the clock hits 0:00 to win outright — or win by getting stamped <b>HUMAN</b>.
                    </p>
                </div>
            </div>
        </div>

        <div className="ic-panel">
            <h3>How the case ends</h3>
            <div className="ic-outcome-table">
                <div className="ic-outcome-row">
                    <span><IdentityBadge identity="human" /> + <StampMark kind="human" size="sm" /></span>
                    <b className="ic-good">Both players win</b>
                </div>
                <div className="ic-outcome-row">
                    <span><IdentityBadge identity="human" /> + <StampMark kind="robot" size="sm" /></span>
                    <b className="ic-bad">Both players lose</b>
                </div>
                <div className="ic-outcome-row">
                    <span><IdentityBadge identity="patient_robot" /> / <IdentityBadge identity="violent_robot" /> + <StampMark kind="robot" size="sm" /></span>
                    <b className="ic-house-txt">Investigator wins</b>
                </div>
                <div className="ic-outcome-row">
                    <span><IdentityBadge identity="patient_robot" /> / <IdentityBadge identity="violent_robot" /> + <StampMark kind="human" size="sm" /></span>
                    <b className="ic-bad">Robot wins</b>
                </div>
                <div className="ic-outcome-row">
                    <span><IdentityBadge identity="violent_robot" /> completes 2/3 Drives &amp; eliminates</span>
                    <b className="ic-bad">Violent Robot wins</b>
                </div>
            </div>
        </div>
    </div>
);
