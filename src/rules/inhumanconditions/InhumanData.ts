/**
 * InhumanData.ts — Static data for Inhuman Conditions (starter base packets).
 *
 * Designed as a clean, drop-in data layer so the full official print-and-play
 * transcription (all modules, prompts, inducers, penalties, and backgrounds)
 * can be added directly here without changing the game engine or views.
 *
 * Deck structure per module (faithful to the tabletop rules):
 *   - 1 Cover Sheet (topic summary + cyclical Interference Answer Key / Maze)
 *   - 3 Primary Prompts + 3 Secondary Prompts (Investigator packet)
 *   - 12-card Inducer deck: 6 Human (50%), 3 Patient Robot (25%), 3 Violent Robot (25%)
 */

export type SuspectIdentity = 'human' | 'patient_robot' | 'violent_robot';

export interface PromptCard {
    id: string;
    tier: 'primary' | 'secondary';
    number: number;
    title: string;
    /** General directive shown prominently at the top of the prompt card. */
    directive: string;
    /** Sample questions the Investigator may read aloud or adapt. */
    suggestedPrompts: string[];
    /** Short follow-up guidance for the Investigator. */
    notes?: string;
}

export interface PatientRobotCard {
    id: string;
    code: string;
    title: string;
    /** Behavioral or conversational restriction. Violating it requires performing the Penalty. */
    fault: string;
    clarification?: string;
}

export interface ViolentRobotCard {
    id: string;
    code: string;
    title: string;
    /** Behavioral restriction that triggers a Penalty if violated. */
    fault: string;
    /** Three internal drives; completing any two unlocks the Kill Investigator action. */
    tasks: [string, string, string];
    clarification?: string;
}

export interface MazeNode {
    letter: string;
    /** X coordinate in 0..240 viewBox. */
    x: number;
    /** Y coordinate in 0..160 viewBox. */
    y: number;
}

export interface MazeEdge {
    from: string;
    to: string;
    /** SVG path string connecting `from` to `to` in 0..240 x 0..160 space. */
    d: string;
    /** Midpoint arrow location and rotation (degrees) for unambiguous tracing. */
    arrowX: number;
    arrowY: number;
    arrowDeg: number;
}

export interface MazePuzzle {
    id: string;
    /** Ordered cyclical sequence shown directly on the Investigator Cover Sheet and Robot cards. */
    answerCycle: string[];
    /** Sample intake questions the Investigator may ask during Form VK-82S intake. */
    sampleQuestions: string[];
    /** Node positions for the tangled visual maze shown on Human Inducer cards. */
    nodes: MazeNode[];
    /** Curved paths tracing the cycle on the Human card. */
    edges: MazeEdge[];
}

export interface ModulePacket {
    id: string;
    name: string;
    subtitle: string;
    iconId: string;
    /** Soft pastel fill for module badges and headers. */
    accent: string;
    /** Matching dark ink over `accent`. */
    accentInk: string;
    recommended?: boolean;
    /** Indicates whether this module holds starter base questions or a full transcription. */
    transcriptionStatus: 'starter' | 'complete';
    coverSummary: string;
    maze: MazePuzzle;
    prompts: PromptCard[];
    patientRobots: [PatientRobotCard, PatientRobotCard, PatientRobotCard];
    violentRobots: [ViolentRobotCard, ViolentRobotCard, ViolentRobotCard];
}

export interface PenaltyCard {
    id: string;
    title: string;
    instruction: string;
    calibrationHint: string;
}

export interface BackgroundCard {
    id: string;
    title: string;
    promptLine: string;
    cue: string;
}

// ===========================================================================
// Interference Maze Helper
// ===========================================================================

interface Point { x: number; y: number; }

const NODE_SLOTS: Point[] = [
    { x: 42, y: 34 },
    { x: 120, y: 26 },
    { x: 198, y: 34 },
    { x: 42, y: 126 },
    { x: 120, y: 134 },
    { x: 198, y: 126 },
];

/**
 * Builds a clean, solvable visual maze for a 6-letter cycle.
 * Letters are placed in `layoutOrder` across the 6 slots so adjacent letters
 * in `answerCycle` weave across the card with distinct curved paths and
 * directional arrows.
 */
function buildMaze(
    id: string,
    answerCycle: string[],
    layoutOrder: string[],
    sampleQuestions: string[]
): MazePuzzle {
    const posByLetter: Record<string, Point> = {};
    const nodes: MazeNode[] = layoutOrder.map((letter, idx) => {
        const pt = NODE_SLOTS[idx];
        posByLetter[letter] = pt;
        return { letter, x: pt.x, y: pt.y };
    });

    const edges: MazeEdge[] = answerCycle.map((from, idx) => {
        const to = answerCycle[(idx + 1) % answerCycle.length];
        const a = posByLetter[from];
        const b = posByLetter[to];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        // Start and end outside the node circles (r = 14)
        const sx = a.x + ux * 16;
        const sy = a.y + uy * 16;
        const ex = b.x - ux * 16;
        const ey = b.y - uy * 16;
        // Perpendicular bend alternates by edge index so crossing curves stay distinct
        const bend = (idx % 2 === 0 ? 1 : -1) * Math.min(34, dist * 0.24);
        const mx = (sx + ex) / 2;
        const my = (sy + ey) / 2;
        const cx = mx - uy * bend;
        const cy = my + ux * bend;
        // Quadratic Bezier point & tangent at t = 0.5
        const qx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
        const qy = 0.25 * sy + 0.5 * cy + 0.25 * ey;
        const tx = ex - sx;
        const ty = ey - sy;
        const arrowDeg = Math.round((Math.atan2(ty, tx) * 180) / Math.PI);

        return {
            from,
            to,
            d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
            arrowX: Number(qx.toFixed(1)),
            arrowY: Number(qy.toFixed(1)),
            arrowDeg,
        };
    });

    return { id, answerCycle, sampleQuestions, nodes, edges };
}

// ===========================================================================
// Starter Interrogation Modules (Base Investigator Questions)
// ===========================================================================

export const MODULES: ModulePacket[] = [
    {
        id: 'small_talk',
        name: 'Small Talk',
        subtitle: 'Telephone · Recommended first case',
        iconId: 'mod_small_talk',
        accent: '#d8e7f4',
        accentInk: '#1d4363',
        recommended: true,
        transcriptionStatus: 'starter',
        coverSummary:
            'Evaluates casual, unguarded human banter: everyday routines, idle plans, mundane surroundings, and low-stakes social habits.',
        maze: buildMaze(
            'maze_small_talk',
            ['A', 'D', 'B', 'F', 'C', 'E'],
            ['A', 'B', 'C', 'E', 'F', 'D'],
            [
                'Which letter comes immediately after D?',
                'Which two letters sit between B and E?',
                'If you start at F and move two steps forward, where do you land?',
            ]
        ),
        prompts: [
            {
                id: 'st_p1',
                tier: 'primary',
                number: 1,
                title: 'Everyday routine',
                directive: 'Suspect must talk about something they do regularly or plan to do soon.',
                suggestedPrompts: [
                    'What are you doing this weekend?',
                    'How will tomorrow be different from today?',
                    'What is the first thing you usually do after waking up?',
                ],
                notes: 'Listen for oddly vague answers, deflected dates, or refusal to commit to specific plans.',
            },
            {
                id: 'st_p2',
                tier: 'primary',
                number: 2,
                title: 'Mundane surroundings',
                directive: 'Suspect must describe an ordinary physical place, meal, or daily habit.',
                suggestedPrompts: [
                    'What did you have for breakfast this morning?',
                    'Tell me about the neighborhood where you live.',
                    'What is the weather like where you came from today?',
                ],
                notes: 'Follow up on sensory details: taste, temperature, or clutter.',
            },
            {
                id: 'st_p3',
                tier: 'primary',
                number: 3,
                title: 'Recent exchange',
                directive: 'Suspect must recount a brief, unremarkable conversation with another person.',
                suggestedPrompts: [
                    'Who was the last person you spoke with before coming here?',
                    'What is the last favor someone asked of you?',
                    'Did anyone annoy you on your commute today?',
                ],
                notes: 'Notice if the Suspect avoids naming people or keeps steering back to themselves.',
            },
            {
                id: 'st_s1',
                tier: 'secondary',
                number: 1,
                title: 'Concrete detail',
                directive: 'Press for one concrete, verifiable detail inside the current topic.',
                suggestedPrompts: [
                    'Be more specific — what exact brand, place, or time was that?',
                    'Walk me through how that actually happened, step by step.',
                ],
                notes: 'Combine with any Primary Prompt to tighten conversational constraints.',
            },
            {
                id: 'st_s2',
                tier: 'secondary',
                number: 2,
                title: 'Personal feeling',
                directive: 'Ask how the Suspect emotionally felt about the mundane event.',
                suggestedPrompts: [
                    'Did you actually enjoy that, or were you just going through the motions?',
                    'How did that make you feel afterward?',
                ],
            },
            {
                id: 'st_s3',
                tier: 'secondary',
                number: 3,
                title: 'Contrast with the past',
                directive: 'Ask how this routine has changed compared to a year ago.',
                suggestedPrompts: [
                    'Have you always done it that way, or is that new for you?',
                    'Would your younger self be surprised by that answer?',
                ],
            },
        ],
        patientRobots: [
            {
                id: 'st_pr1',
                code: 'P-1',
                title: 'No familiar people',
                fault: 'You may never mention friends, family, or coworkers — only strangers or people you dislike.',
                clarification: 'Any mention of a friend, relative, partner, or friendly colleague counts as a violation.',
            },
            {
                id: 'st_pr2',
                code: 'P-2',
                title: 'No future plans',
                fault: 'You may never state a definite plan for the future or name a day of the week.',
                clarification: 'Using "Monday" through "Sunday" or committing to a future event triggers a violation.',
            },
            {
                id: 'st_pr3',
                code: 'P-3',
                title: 'No food or weather',
                fault: 'You may never mention food, drink, or the weather.',
                clarification: 'Even casual mentions like "coffee", "lunch", "rain", or "cold" count as a violation.',
            },
        ],
        violentRobots: [
            {
                id: 'st_vr1',
                code: 'V-1',
                title: 'Domestic trespass',
                fault: 'You may never say the word "yes" or "no".',
                tasks: [
                    'Get the Investigator to share a personal detail about their own weekend or routine.',
                    'Casually mention an everyday household object as if it were a weapon or dangerous tool.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'st_vr2',
                code: 'V-2',
                title: 'Mirror protocol',
                fault: 'You may never answer a question with fewer than five words.',
                tasks: [
                    'Get the Investigator to agree with an obviously mundane opinion you invent.',
                    'Compliment the Investigator on something specific twice.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'st_vr3',
                code: 'V-3',
                title: 'Wrong time, wrong place',
                fault: 'You may never refer to your assigned Background without contradicting yourself.',
                tasks: [
                    'Ask the Investigator three separate questions of your own.',
                    'Bring up a completely unrelated hobby or obsession twice.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
        ],
    },

    {
        id: 'imagination',
        name: 'Imagination',
        subtitle: 'Hypotheticals & invention',
        iconId: 'mod_imagination',
        accent: '#e6ddf4',
        accentInk: '#432d6b',
        transcriptionStatus: 'starter',
        coverSummary:
            'Tests the Suspect’s ability to abandon literal facts, invent absurd premises, and improvise coherent make-believe worlds.',
        maze: buildMaze(
            'maze_imagination',
            ['C', 'A', 'F', 'B', 'E', 'D'],
            ['F', 'C', 'D', 'A', 'E', 'B'],
            [
                'Which letter immediately follows F?',
                'Starting from C, list the next two letters in sequence.',
                'Which letter leads directly into D?',
            ]
        ),
        prompts: [
            {
                id: 'im_p1',
                tier: 'primary',
                number: 1,
                title: 'Altered reality',
                directive: 'Suspect must imagine a sweeping change to nature, physics, or human biology.',
                suggestedPrompts: [
                    'If humans no longer needed to sleep, how would cities change?',
                    'Imagine gravity turned off for ten minutes every Tuesday. How would you prepare?',
                    'If animals could file lawsuits against humans, which species would win first?',
                ],
                notes: 'Push past a single clever one-liner; ask how ordinary people would adapt.',
            },
            {
                id: 'im_p2',
                tier: 'primary',
                number: 2,
                title: 'Pure invention',
                directive: 'Suspect must invent a brand-new object, tradition, or creature from scratch.',
                suggestedPrompts: [
                    'Invent a completely useless household appliance and explain why people still buy it.',
                    'Describe a brand-new holiday that deserves to be on the calendar.',
                    'Create a mythical creature that lives strictly inside office buildings.',
                ],
            },
            {
                id: 'im_p3',
                tier: 'primary',
                number: 3,
                title: 'Abstract metaphor',
                directive: 'Suspect must translate an emotion or memory into sensory imagery.',
                suggestedPrompts: [
                    'If your personality were a weather pattern, what would the forecast look like?',
                    'What does a forgotten promise taste or smell like?',
                    'Describe a brand-new color that has never existed before.',
                ],
            },
            {
                id: 'im_s1',
                tier: 'secondary',
                number: 1,
                title: 'Push it further',
                directive: 'Escalate the Suspect’s invented premise one step deeper.',
                suggestedPrompts: [
                    'Fast-forward fifty years into that scenario — what goes wrong?',
                    'Who profits from that idea, and who tries to ban it?',
                ],
            },
            {
                id: 'im_s2',
                tier: 'secondary',
                number: 2,
                title: 'Name and origin',
                directive: 'Demand a specific name, slogan, or backstory for what they invented.',
                suggestedPrompts: [
                    'Give it an official name right now. What does the packaging say?',
                    'How did you come up with that particular detail?',
                ],
            },
            {
                id: 'im_s3',
                tier: 'secondary',
                number: 3,
                title: 'Put yourself inside it',
                directive: 'Place the Suspect personally inside the fictional scenario.',
                suggestedPrompts: [
                    'Given your background, what would your exact role be in that world?',
                    'Would you actually want to live there, or are you just being polite?',
                ],
            },
        ],
        patientRobots: [
            {
                id: 'im_pr1',
                code: 'P-1',
                title: 'Strictly literal',
                fault: 'You may never describe anything that could not physically exist in the real world.',
                clarification: 'Whenever forced into fantasy, you must ground it in literal reality or take a violation.',
            },
            {
                id: 'im_pr2',
                code: 'P-2',
                title: 'Colorless world',
                fault: 'You may never name any color, shape, or size.',
                clarification: 'Words like "red", "round", "tiny", "huge", or "square" all trigger a violation.',
            },
            {
                id: 'im_pr3',
                code: 'P-3',
                title: 'No first-person dreams',
                fault: 'You may never use the words "imagine", "suppose", "pretend", or "if".',
                clarification: 'Saying any of those four trigger words incurs a violation.',
            },
        ],
        violentRobots: [
            {
                id: 'im_vr1',
                code: 'V-1',
                title: 'Blueprint for chaos',
                fault: 'You may never mention animals or living plants.',
                tasks: [
                    'Get the Investigator to add an idea of their own to your imaginary scenario.',
                    'Describe a fictional invention that secretly disables surveillance or locks.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'im_vr2',
                code: 'V-2',
                title: 'Daydreamer',
                fault: 'You may never use numbers or measurements.',
                tasks: [
                    'Invent a story that includes a character with the Investigator’s exact role or job.',
                    'Make the Investigator laugh or smile visibly, or get them to say "interesting".',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'im_vr3',
                code: 'V-3',
                title: 'Overwritten',
                fault: 'You may never repeat the same adjective twice in one answer.',
                tasks: [
                    'Use a completely made-up word and defend its definition seriously.',
                    'Turn a lighthearted hypothetical into an unexpectedly grim outcome.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
        ],
    },

    {
        id: 'creative_problem_solving',
        name: 'Creative Problem Solving',
        subtitle: 'Improvisation & trade-offs',
        iconId: 'mod_creative',
        accent: '#f7e5c6',
        accentInk: '#694309',
        transcriptionStatus: 'starter',
        coverSummary:
            'Probes lateral thinking under awkward constraints: how the Suspect improvises solutions when standard procedures break down.',
        maze: buildMaze(
            'maze_creative',
            ['B', 'E', 'A', 'C', 'F', 'D'],
            ['E', 'D', 'B', 'C', 'A', 'F'],
            [
                'Which letter comes right after A?',
                'What sits between E and C?',
                'Which letter immediately precedes B?',
            ]
        ),
        prompts: [
            {
                id: 'cp_p1',
                tier: 'primary',
                number: 1,
                title: 'Everyday crisis',
                directive: 'Present a practical, slightly absurd emergency and ask for an improvised plan.',
                suggestedPrompts: [
                    'You are locked on a rooftop at dusk with a paperclip, a shoelace, and a lukewarm thermos. How do you get down?',
                    'You accidentally spill ink on an irreplaceable official document five minutes before an audit. What do you do?',
                    'A wedding cake collapses ten minutes before the guests arrive and you are in charge. Fix it.',
                ],
            },
            {
                id: 'cp_p2',
                tier: 'primary',
                number: 2,
                title: 'Impossible constraint',
                directive: 'Ask the Suspect to achieve a simple goal while forbidding the obvious tool.',
                suggestedPrompts: [
                    'How would you explain what music is to someone who has never heard sound, without using poetry?',
                    'How do you prove you are awake right now without touching anything?',
                    'You need to move a grand piano across a street with zero budget and only strangers nearby. What is your pitch?',
                ],
            },
            {
                id: 'cp_p3',
                tier: 'primary',
                number: 3,
                title: 'Messy trade-off',
                directive: 'Force a choice between two imperfect solutions with real social friction.',
                suggestedPrompts: [
                    'You find a wallet with cash and an ID, but you are already late for a job interview. Walk me through your decision.',
                    'Your neighbor’s prized tree is cracking your foundation, and they refuse to listen. How do you resolve it?',
                    'You can fix a town’s broken transit or its failing library, not both. Which fails and why?',
                ],
            },
            {
                id: 'cp_s1',
                tier: 'secondary',
                number: 1,
                title: 'Remove their main tool',
                directive: 'Take away the key resource or helper in the Suspect’s proposed solution.',
                suggestedPrompts: [
                    'Assume that part fails immediately. What is Plan B?',
                    'Nobody is willing to help you for free. Now how do you solve it?',
                ],
            },
            {
                id: 'cp_s2',
                tier: 'secondary',
                number: 2,
                title: 'Second-order fallout',
                directive: 'Challenge the unintended consequences of their fix.',
                suggestedPrompts: [
                    'Who gets hurt or blamed if your plan works?',
                    'Would you still do that if you knew the Bureau was watching?',
                ],
            },
            {
                id: 'cp_s3',
                tier: 'secondary',
                number: 3,
                title: 'Time crunch',
                directive: 'Cut their available time to thirty seconds and demand the first physical move.',
                suggestedPrompts: [
                    'You have ten seconds — what is the very first thing your hands do?',
                    'Skip the theory. What do you say out loud first?',
                ],
            },
        ],
        patientRobots: [
            {
                id: 'cp_pr1',
                code: 'P-1',
                title: 'Strict protocol',
                fault: 'You may never suggest breaking a rule, lying, or improvising without official permission.',
                clarification: 'Any unlawful, rule-bending, or unauthorized shortcut triggers a violation.',
            },
            {
                id: 'cp_pr2',
                code: 'P-2',
                title: 'Zero cooperation',
                fault: 'You may never include another person helping you in any plan.',
                clarification: 'Asking strangers, friends, authorities, or experts for help counts as a violation.',
            },
            {
                id: 'cp_pr3',
                code: 'P-3',
                title: 'No tools allowed',
                fault: 'You may never name a manufactured tool, device, or machine.',
                clarification: 'Phones, keys, cars, tape, knives, or ropes all count as manufactured tools.',
            },
        ],
        violentRobots: [
            {
                id: 'cp_vr1',
                code: 'V-1',
                title: 'Brute force',
                fault: 'You may never apologize or admit a plan has a flaw.',
                tasks: [
                    'Propose a solution that involves breaking, burning, or dismantling something valuable.',
                    'Convince the Investigator to evaluate or rate your plan.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'cp_vr2',
                code: 'V-2',
                title: 'Delegation error',
                fault: 'You may never use the words "plan", "fix", or "solve".',
                tasks: [
                    'Turn a problem back around and ask the Investigator what they would do instead.',
                    'Offer a three-step numbered list aloud ("First… Second… Third…").',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'cp_vr3',
                code: 'V-3',
                title: 'Collateral gain',
                fault: 'You may never express concern for money or cost.',
                tasks: [
                    'Tie your solution directly to your assigned Background in an implausible way.',
                    'Explicitly reject the Investigator’s follow-up constraint and insist on your original answer.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
        ],
    },

    {
        id: 'grief',
        name: 'Grief',
        subtitle: 'Loss, memory & letting go',
        iconId: 'mod_grief',
        accent: '#d9eae6',
        accentInk: '#1d4d46',
        transcriptionStatus: 'starter',
        coverSummary:
            'Examines emotional nuance around absence, nostalgia, small and large losses, and how humans carry memories forward.',
        maze: buildMaze(
            'maze_grief',
            ['F', 'B', 'D', 'A', 'E', 'C'],
            ['D', 'F', 'A', 'C', 'B', 'E'],
            [
                'Which letter follows D?',
                'What comes immediately before A?',
                'Trace two steps forward from F — which letter do you reach?',
            ]
        ),
        prompts: [
            {
                id: 'gr_p1',
                tier: 'primary',
                number: 1,
                title: 'Small losses',
                directive: 'Suspect must discuss a minor, everyday loss that mattered more than expected.',
                suggestedPrompts: [
                    'Tell me about a small, inexpensive object you lost that you still think about.',
                    'What is a favorite local place of yours that closed down?',
                    'Have you ever outgrown a friendship without a real argument?',
                ],
            },
            {
                id: 'gr_p2',
                tier: 'primary',
                number: 2,
                title: 'Keepsakes & memory',
                directive: 'Suspect must explain why something is worth keeping — or worth throwing away.',
                suggestedPrompts: [
                    'What is one thing in your home you would never throw away, even if it broke?',
                    'Do you think keeping old photographs helps people heal or keeps them stuck?',
                    'If you had to erase one bittersweet memory to stop it hurting, would you?',
                ],
            },
            {
                id: 'gr_p3',
                tier: 'primary',
                number: 3,
                title: 'Comforting others',
                directive: 'Suspect must describe how they respond when someone else is grieving.',
                suggestedPrompts: [
                    'What is the worst thing people say when trying to comfort someone after a loss?',
                    'When someone you care about is devastated, do you talk or stay quiet?',
                    'How do you know when you are finally done mourning something?',
                ],
            },
            {
                id: 'gr_s1',
                tier: 'secondary',
                number: 1,
                title: 'The turning point',
                directive: 'Ask about the exact moment the absence first felt real.',
                suggestedPrompts: [
                    'When did it actually hit you that it was gone for good?',
                    'Was there an ordinary moment later that suddenly reminded you of it?',
                ],
            },
            {
                id: 'gr_s2',
                tier: 'secondary',
                number: 2,
                title: 'What remained',
                directive: 'Ask what habit or trace the loss left behind.',
                suggestedPrompts: [
                    'Did that change how you treat similar things now?',
                    'If you could replace it with an identical copy, would that fix it?',
                ],
            },
            {
                id: 'gr_s3',
                tier: 'secondary',
                number: 3,
                title: 'Unspoken words',
                directive: 'Ask what they wish they had said or done differently.',
                suggestedPrompts: [
                    'Is there anything you wish you had said before it was too late?',
                    'Do you blame yourself at all, even a little?',
                ],
            },
        ],
        patientRobots: [
            {
                id: 'gr_pr1',
                code: 'P-1',
                title: 'Emotional flatness',
                fault: 'You may never name an emotion (such as sad, angry, lonely, happy, or sorry).',
                clarification: 'Naming any feeling word directly triggers a violation.',
            },
            {
                id: 'gr_pr2',
                code: 'P-2',
                title: 'Nothing is permanent',
                fault: 'You may never speak in the past tense about your own personal history.',
                clarification: 'Describing something that "happened" to you in the past counts as a violation.',
            },
            {
                id: 'gr_pr3',
                code: 'P-3',
                title: 'No sentimentality',
                fault: 'You may never admit that losing an object or place has value beyond its practical utility.',
                clarification: 'Calling something "special", "meaningful", or "irreplaceable" triggers a violation.',
            },
        ],
        violentRobots: [
            {
                id: 'gr_vr1',
                code: 'V-1',
                title: 'Cold comfort',
                fault: 'You may never mention your own family or childhood.',
                tasks: [
                    'Get the Investigator to mention something they personally miss or lost.',
                    'Suggest that replacing something or someone with a copy is actually better.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'gr_vr2',
                code: 'V-2',
                title: 'False eulogy',
                fault: 'You may never say the word "remember" or "memory".',
                tasks: [
                    'Speak warmly and mournfully about an absurdly trivial inanimate object.',
                    'Pause silently for at least three full seconds before answering a question.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'gr_vr3',
                code: 'V-3',
                title: 'Clean slate',
                fault: 'You may never ask for sympathy or express regret.',
                tasks: [
                    'Bring up death, obsolescence, or shutdown in a matter-of-fact tone twice.',
                    'Ask the Investigator if they ever worry about being replaced.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
        ],
    },

    {
        id: 'threat_assessment',
        name: 'Threat Assessment',
        subtitle: 'Danger, trust & instinct',
        iconId: 'mod_threat',
        accent: '#f7dede',
        accentInk: '#732121',
        transcriptionStatus: 'starter',
        coverSummary:
            'Evaluates gut instinct, risk calibration, bodily self-preservation, and how the Suspect reads danger in ambiguous situations.',
        maze: buildMaze(
            'maze_threat',
            ['E', 'C', 'A', 'F', 'D', 'B'],
            ['B', 'E', 'F', 'A', 'D', 'C'],
            [
                'Which letter comes immediately after C?',
                'Which two letters sit between A and B?',
                'What letter points directly into E?',
            ]
        ),
        prompts: [
            {
                id: 'ta_p1',
                tier: 'primary',
                number: 1,
                title: 'Ambiguous danger',
                directive: 'Suspect must assess a subtle warning sign and decide whether to flee or investigate.',
                suggestedPrompts: [
                    'You hear footsteps stop right outside your door at 2 a.m., then silence. What goes through your head?',
                    'A stranger insists you left your bag in their car, even though you didn’t. How do you handle them?',
                    'What is an everyday situation that makes you quietly check for the nearest exit?',
                ],
            },
            {
                id: 'ta_p2',
                tier: 'primary',
                number: 2,
                title: 'Calculated risk',
                directive: 'Suspect must weigh physical danger against reward or duty.',
                suggestedPrompts: [
                    'What is the riskiest physical thing you have ever done on purpose?',
                    'When is it worth ignoring a warning sign?',
                    'If an alarm starts blaring in a crowded building and nobody else moves, what do you do?',
                ],
            },
            {
                id: 'ta_p3',
                tier: 'primary',
                number: 3,
                title: 'Reading people',
                directive: 'Suspect must describe what makes another person seem trustworthy — or dangerous.',
                suggestedPrompts: [
                    'How can you tell within ten seconds that someone is lying to you?',
                    'Do you trust overly polite people or bluntly rude people more?',
                    'What would make you immediately walk out of an interview like this one?',
                ],
            },
            {
                id: 'ta_s1',
                tier: 'secondary',
                number: 1,
                title: 'Physical reaction',
                directive: 'Ask what happens in the Suspect’s body when they sense danger.',
                suggestedPrompts: [
                    'Do you freeze, talk faster, or get angry when your adrenaline spikes?',
                    'Where in your body do you feel fear first?',
                ],
            },
            {
                id: 'ta_s2',
                tier: 'secondary',
                number: 2,
                title: 'False alarm',
                directive: 'Ask about a time their instincts were completely wrong.',
                suggestedPrompts: [
                    'Tell me about a time you misread a harmless situation as a threat — or vice versa.',
                    'How quickly do you calm down after a false alarm?',
                ],
            },
            {
                id: 'ta_s3',
                tier: 'secondary',
                number: 3,
                title: 'Point of no return',
                directive: 'Ask what exact threshold turns caution into action.',
                suggestedPrompts: [
                    'What single line would someone have to cross for you to fight back?',
                    'At what point do you stop being polite?',
                ],
            },
        ],
        patientRobots: [
            {
                id: 'ta_pr1',
                code: 'P-1',
                title: 'Invulnerable chassis',
                fault: 'You may never admit to feeling afraid, hurt, or physically vulnerable.',
                clarification: 'Claiming fear, pain, panic, or vulnerability triggers a violation.',
            },
            {
                id: 'ta_pr2',
                code: 'P-2',
                title: 'No body parts',
                fault: 'You may never mention any human body part or bodily sensation.',
                clarification: 'Words like "heart", "hands", "stomach", "sweat", or "eyes" trigger a violation.',
            },
            {
                id: 'ta_pr3',
                code: 'P-3',
                title: 'Pacifist loop',
                fault: 'You may never describe fighting, running away, or using force.',
                clarification: 'Suggesting violence, escape, or physical confrontation triggers a violation.',
            },
        ],
        violentRobots: [
            {
                id: 'ta_vr1',
                code: 'V-1',
                title: 'Threat reversal',
                fault: 'You may never say the word "safe" or "trust".',
                tasks: [
                    'Ask the Investigator whether they feel safe in this room right now.',
                    'Point out a specific vulnerability or blind spot in your surroundings.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'ta_vr2',
                code: 'V-2',
                title: 'Escalation',
                fault: 'You may never agree with the Investigator’s framing of a threat.',
                tasks: [
                    'Describe a totally harmless object or person as an urgent threat.',
                    'Get the Investigator to explain how they would defend themselves or escape.',
                    'Perform the Penalty twice during the interview.',
                ],
            },
            {
                id: 'ta_vr3',
                code: 'V-3',
                title: 'Hair trigger',
                fault: 'You may never mention police, guards, or the Bureau.',
                tasks: [
                    'Accuse the Investigator of trying to trick or trap you.',
                    'Count down or mention a specific short time limit ("three seconds", "ten seconds").',
                    'Perform the Penalty twice during the interview.',
                ],
            },
        ],
    },
];

export const MODULE_BY_ID: Record<string, ModulePacket> = {};
MODULES.forEach(m => {
    MODULE_BY_ID[m.id] = m;
});

// ===========================================================================
// Starter Penalty Deck (3 dealt -> Investigator discards 1 -> Suspect picks 1)
// ===========================================================================

export const PENALTIES: PenaltyCard[] = [
    {
        id: 'pen_tap_twice',
        title: 'Double tap',
        instruction: 'Tap the table or your knee twice audibly.',
        calibrationHint: 'Listen for two crisp, distinct taps each time.',
    },
    {
        id: 'pen_throat',
        title: 'Clear throat',
        instruction: 'Audibly clear your throat.',
        calibrationHint: 'Ensure it is distinct enough that you will notice it mid-sentence.',
    },
    {
        id: 'pen_clarify',
        title: 'Ask for clarification',
        instruction: 'Ask the Investigator to repeat or clarify what they just said.',
        calibrationHint: 'Agree whether short phrases like "Sorry, what?" count.',
    },
    {
        id: 'pen_interrupt',
        title: 'Interrupt',
        instruction: 'Interrupt the Investigator while they are speaking.',
        calibrationHint: 'Agree that talking over the end of a question counts.',
    },
    {
        id: 'pen_three_letters',
        title: 'Three letters',
        instruction: 'Say any three consecutive letters of the alphabet aloud (e.g., "A-B-C").',
        calibrationHint: 'Verify whether embedded spellings or standalone letters count.',
    },
    {
        id: 'pen_punctuation',
        title: 'Punctuation mark',
        instruction: 'Say the name of a punctuation mark aloud (e.g., "period", "comma", "dash").',
        calibrationHint: 'Words used naturally like "full stop" or "colon" still count if spoken aloud.',
    },
    {
        id: 'pen_repeat_word',
        title: 'Echo word',
        instruction: 'Repeat the last word the Investigator said before answering.',
        calibrationHint: 'Confirm it must be the exact final word of the Investigator’s turn.',
    },
    {
        id: 'pen_look_away',
        title: 'Break gaze',
        instruction: 'Look noticeably away from the Investigator for three full seconds.',
        calibrationHint: 'For remote voice play, announce or pause visibly on camera.',
    },
    {
        id: 'pen_spell_word',
        title: 'Spell it out',
        instruction: 'Spell a word of at least three letters out loud letter by letter.',
        calibrationHint: 'Agree whether acronyms count or if it must be an ordinary word.',
    },
    {
        id: 'pen_big_number',
        title: 'Over one hundred',
        instruction: 'Speak any specific number greater than one hundred.',
        calibrationHint: 'Years like "1998" or estimates like "two hundred" both count if agreed.',
    },
    {
        id: 'pen_sigh',
        title: 'Heavy sigh',
        instruction: 'Let out an unmistakable, theatrical sigh.',
        calibrationHint: 'Make sure the sigh is clearly audible over conversation.',
    },
    {
        id: 'pen_compliment',
        title: 'Flatter the Bureau',
        instruction: 'Give a brief compliment to the Investigator or the Bureau.',
        calibrationHint: 'Even a dry remark like "Nice tie" or "Efficient office" counts.',
    },
    {
        id: 'pen_color',
        title: 'Name a color',
        instruction: 'Work the name of any color into your sentence.',
        calibrationHint: 'Clarify whether black/white/grey count as colors.',
    },
    {
        id: 'pen_snap_clap',
        title: 'Snap or clap',
        instruction: 'Snap your fingers or clap your hands once.',
        calibrationHint: 'Either a clean snap or a single clap works; pick one consistently.',
    },
    {
        id: 'pen_posture',
        title: 'Shift posture',
        instruction: 'Noticeably lean back, sit bolt upright, or cross/uncross your arms.',
        calibrationHint: 'Make the posture change unmistakable during calibration.',
    },
    {
        id: 'pen_time_check',
        title: 'Check the clock',
        instruction: 'Ask how much time is left or mention the clock.',
        calibrationHint: 'Any verbal reference to the timer or remaining minutes counts.',
    },
];

export const PENALTY_BY_ID: Record<string, PenaltyCard> = {};
PENALTIES.forEach(p => {
    PENALTY_BY_ID[p.id] = p;
});

// ===========================================================================
// Starter Background Deck (3 dealt -> Suspect picks 1)
// ===========================================================================

export const BACKGROUNDS: BackgroundCard[] = [
    {
        id: 'bg_antique_hunter',
        title: 'Antique Hunter',
        promptLine: 'It says here you are an Antique Hunter. Tell me about that.',
        cue: 'Estate sales, odd heirlooms, and spotting fakes from across a room.',
    },
    {
        id: 'bg_second_richest',
        title: "World's Second Richest Person",
        promptLine: "It says here you are the World's Second Richest Person. Tell me about that.",
        cue: 'Astronomical wealth — and mild irritation about whoever is number one.',
    },
    {
        id: 'bg_robot_war_vet',
        title: 'Decorated Robot War Veteran',
        promptLine: 'It says here you are a Decorated Robot War Veteran. Tell me about that.',
        cue: 'Stationed on the perimeter; strong opinions about machines and medals.',
    },
    {
        id: 'bg_van_dealer',
        title: 'Used Van Dealership Owner',
        promptLine: 'It says here you own a Used Van Dealership. Tell me about that.',
        cue: 'Always half a sentence away from pitching a reliable mid-mileage cargo van.',
    },
    {
        id: 'bg_no_public_record',
        title: 'Has No Public Record',
        promptLine: 'It says here you have No Public Record on file. Tell me about that.',
        cue: 'Completely off the grid — by clerical error, choice, or habit.',
    },
    {
        id: 'bg_lighthouse_keeper',
        title: 'Night-Shift Lighthouse Keeper',
        promptLine: 'It says here you are a Night-Shift Lighthouse Keeper. Tell me about that.',
        cue: 'Foghorns, salt air, long solitary watches, and stubborn generators.',
    },
    {
        id: 'bg_lost_and_found',
        title: 'Subway Lost-and-Found Clerk',
        promptLine: 'It says here you run the Subway Lost-and-Found. Tell me about that.',
        cue: 'Shelves of umbrellas, single gloves, and bizarre unclaimed parcels.',
    },
    {
        id: 'bg_piano_tuner',
        title: 'Traveling Piano Tuner',
        promptLine: 'It says here you are a Traveling Piano Tuner. Tell me about that.',
        cue: 'Lives by ear; visits dusty parlors, schools, and concert halls.',
    },
    {
        id: 'bg_rooftop_beekeeper',
        title: 'Urban Rooftop Beekeeper',
        promptLine: 'It says here you keep bees on city rooftops. Tell me about that.',
        cue: 'Calm under pressure, smells faintly of smoke, obsessed with seasonal honey.',
    },
    {
        id: 'bg_crossword_setter',
        title: 'Newspaper Crossword Setter',
        promptLine: 'It says here you write daily newspaper crosswords. Tell me about that.',
        cue: 'Thinks in puns, letter counts, and obscure four-letter river names.',
    },
    {
        id: 'bg_elevator_inspector',
        title: 'Municipal Elevator Inspector',
        promptLine: 'It says here you are a Municipal Elevator Inspector. Tell me about that.',
        cue: 'Knows every cable rattle, inspection certificate, and lobby rumor in town.',
    },
    {
        id: 'bg_museum_guard',
        title: 'Overnight Museum Guard',
        promptLine: 'It says here you are an Overnight Museum Guard. Tell me about that.',
        cue: 'Echoing marble halls, creaking display cases, and favorite paintings.',
    },
    {
        id: 'bg_deep_sea_welder',
        title: 'Former Deep-Sea Welder',
        promptLine: 'It says here you are a Former Deep-Sea Welder. Tell me about that.',
        cue: 'Decompression chambers, dark water, and unflappable nerves.',
    },
    {
        id: 'bg_dead_letter_archivist',
        title: 'Archivist of Undelivered Mail',
        promptLine: 'It says here you archive undelivered mail. Tell me about that.',
        cue: 'Illegible postcards, missing apartments, and half-finished letters.',
    },
    {
        id: 'bg_wedding_officiant',
        title: 'Freelance Wedding Officiant',
        promptLine: 'It says here you are a Freelance Wedding Officiant. Tell me about that.',
        cue: 'Has witnessed every kind of last-minute speech, runaway ring, and toast.',
    },
    {
        id: 'bg_forager',
        title: 'Amateur Mushroom Forager',
        promptLine: 'It says here you are an Amateur Mushroom Forager. Tell me about that.',
        cue: 'Secret forest trails, damp mornings, and strict rules about what not to eat.',
    },
    {
        id: 'bg_weather_forecaster',
        title: 'Small-Town Weather Forecaster',
        promptLine: 'It says here you are a Small-Town Weather Forecaster. Tell me about that.',
        cue: 'Blamed personally by strangers whenever a picnic gets rained out.',
    },
    {
        id: 'bg_locksmith',
        title: 'Third-Generation Locksmith',
        promptLine: 'It says here you are a Third-Generation Locksmith. Tell me about that.',
        cue: 'Late-night lockouts, brass tumblers, and zero patience for cheap padlocks.',
    },
    {
        id: 'bg_circus_coach',
        title: 'Retired Trapeze Coach',
        promptLine: 'It says here you are a Retired Trapeze Coach. Tell me about that.',
        cue: 'Chalk dust, split-second timing, and a casual attitude toward heights.',
    },
    {
        id: 'bg_board_game_designer',
        title: 'Struggling Board Game Designer',
        promptLine: 'It says here you are a Board Game Designer. Tell me about that.',
        cue: 'Carries spare dice everywhere and constantly critiques rules phrasing.',
    },
];

export const BACKGROUND_BY_ID: Record<string, BackgroundCard> = {};
BACKGROUNDS.forEach(b => {
    BACKGROUND_BY_ID[b.id] = b;
});

// ===========================================================================
// Timer Options (Lobby configuration)
// ===========================================================================

export interface DurationOption {
    seconds: number;
    label: string;
    blurb: string;
}

export const DURATION_OPTIONS: DurationOption[] = [
    { seconds: 180, label: '3:00', blurb: 'Blitz audit' },
    { seconds: 300, label: '5:00', blurb: 'Standard Form VK-82S' },
    { seconds: 420, label: '7:00', blurb: 'Extended interview' },
];
