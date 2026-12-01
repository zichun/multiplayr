/**
 * CockroachSound.ts — a tiny WebAudio synth for Cockroach Poker's sound cues.
 *
 * Everything is generated on the fly (no audio files): card slides, a peek
 * flip, your-turn chime, a bright "called it" / low "fooled" sting, a crown
 * sparkle for royal cascades and an end-of-game sting. Same synth core as
 * Critter Kitchen / Hooky. Safe to import in node tests — every call is a
 * no-op when there's no AudioContext. The mute switch is remembered per browser.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
    muted = typeof localStorage !== 'undefined' && localStorage.getItem('cp_muted') === '1';
} catch (e) { /* storage blocked */ }

export function isMuted(): boolean { return muted; }
export function setMuted(m: boolean) {
    muted = m;
    try { localStorage.setItem('cp_muted', m ? '1' : '0'); } catch (e) { /* ignore */ }
}

function ac(): AudioContext | null {
    if (muted || typeof window === 'undefined') return null;
    const AC: any = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    try {
        if (!ctx) {
            ctx = new AC() as AudioContext;
            master = ctx.createGain();
            master.gain.value = 0.55;
            master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => { /* needs a gesture */ });
    } catch (e) {
        return null;
    }
    return ctx;
}

interface ToneOpts {
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    slideTo?: number;
    attack?: number;
    lowpass?: number;
}

function tone(freq: number, dur: number, o: ToneOpts = {}) {
    const c = ac();
    if (!c || !master) return;
    const t0 = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t0 + dur);
    const peak = o.gain ?? 0.3;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out: AudioNode = g;
    if (o.lowpass) {
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = o.lowpass;
        g.connect(f);
        out = f;
    }
    osc.connect(g);
    out.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
}

function noise(dur: number, o: { delay?: number; gain?: number; band?: number; bandTo?: number; q?: number } = {}) {
    const c = ac();
    if (!c || !master) return;
    const t0 = c.currentTime + (o.delay || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = o.q ?? 1.2;
    f.frequency.setValueAtTime(o.band ?? 1200, t0);
    if (o.bandTo) f.frequency.exponentialRampToValueAtTime(o.bandTo, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(o.gain ?? 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
}

const C5 = 523, E5 = 659, G5 = 784, C6 = 1047;

export const sfx = {
    tap() { tone(1400, 0.03, { type: 'square', gain: 0.04 }); },
    /** A card slides across the table. */
    pass() { noise(0.26, { band: 900, bandTo: 2600, gain: 0.16, q: 0.8 }); },
    /** The card is peeked / flipped. */
    flip() { noise(0.18, { band: 1800, bandTo: 4200, gain: 0.14, q: 0.9 }); tone(880, 0.08, { type: 'triangle', gain: 0.06, delay: 0.08 }); },
    /** Something for you to do. */
    turn() {
        tone(988, 0.16, { type: 'triangle', gain: 0.2 });
        tone(1319, 0.26, { type: 'triangle', gain: 0.2, delay: 0.1 });
    },
    /** A card lands face-up in a tableau. */
    place() { tone(180, 0.09, { type: 'sine', gain: 0.22, slideTo: 90 }); noise(0.08, { band: 500, gain: 0.12 }); },
    /** The receiver called it right. */
    correct() { [C5, E5, G5].forEach((f, i) => tone(f * 1.5, 0.16, { type: 'triangle', gain: 0.15, delay: i * 0.07 })); },
    /** The receiver was fooled. */
    fooled() {
        tone(330, 0.2, { type: 'sawtooth', gain: 0.08, lowpass: 1200, slideTo: 220 });
        tone(247, 0.32, { type: 'sawtooth', gain: 0.08, lowpass: 1000, slideTo: 150, delay: 0.16 });
    },
    /** A royal drags penalty cards along. */
    royal(n = 1) {
        for (let i = 0; i < Math.min(n + 2, 6); i++) tone(1568 + i * 180, 0.12, { type: 'triangle', gain: 0.1, delay: 0.25 + i * 0.07 });
    },
    /** Danger: you are one card away from losing. */
    warn() { tone(660, 0.1, { type: 'square', gain: 0.06, lowpass: 1800 }); tone(660, 0.1, { type: 'square', gain: 0.06, lowpass: 1800, delay: 0.16 }); },
    /** Game over — you survived. */
    fanfare() {
        [C5, E5, G5, C6].forEach((f, i) => tone(f, 0.18, { type: 'square', gain: 0.09, delay: i * 0.09, lowpass: 3200 }));
        [C6, 1319, 1568].forEach(f => tone(f, 0.7, { type: 'triangle', gain: 0.12, delay: 0.38 }));
    },
    /** Game over — you lost. */
    lose() {
        [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.22, { type: 'triangle', gain: 0.16, delay: i * 0.22 }));
    }
};

export default sfx;
