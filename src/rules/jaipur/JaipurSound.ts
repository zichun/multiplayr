/**
 * JaipurSound.ts — a tiny WebAudio synth for Jaipur's sound cues.
 *
 * Everything is generated on the fly (no audio files): card picks and swaps,
 * camel bells and hoofs, coins chinking per token sold, a your-turn chime, a
 * wax-seal thump and end-of-game stings. Same synth core as Cockroach Poker.
 * Safe to import in node tests — every call is a no-op when there's no
 * AudioContext. The mute switch is remembered per browser.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
    muted = typeof localStorage !== 'undefined' && localStorage.getItem('jp_muted') === '1';
} catch (e) { /* storage blocked */ }

export function isMuted(): boolean { return muted; }
export function setMuted(m: boolean) {
    muted = m;
    try { localStorage.setItem('jp_muted', m ? '1' : '0'); } catch (e) { /* ignore */ }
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
    /** A single good slides from the market. */
    take() { noise(0.22, { band: 900, bandTo: 2600, gain: 0.16, q: 0.8 }); },
    /** Cards cross both ways. */
    swap() {
        noise(0.2, { band: 900, bandTo: 2600, gain: 0.15, q: 0.8 });
        noise(0.2, { band: 2400, bandTo: 800, gain: 0.13, q: 0.8, delay: 0.14 });
    },
    /** Camel bells over a couple of hoof falls. */
    camels(n = 1) {
        for (let i = 0; i < Math.min(n + 1, 5); i++) {
            tone(150, 0.07, { gain: 0.2, slideTo: 80, delay: i * 0.13 });
            tone(1760 + (i % 2) * 220, 0.2, { type: 'triangle', gain: 0.07, delay: i * 0.13 + 0.03 });
        }
    },
    /** One chink per token. */
    coins(n = 1, bonus = false) {
        for (let i = 0; i < Math.min(n, 7); i++) {
            tone(2093 + (i % 3) * 180, 0.12, { type: 'triangle', gain: 0.12, delay: i * 0.1 });
            tone(3136 + (i % 3) * 240, 0.08, { gain: 0.06, delay: i * 0.1 + 0.02 });
        }
        if (bonus) [C6, 1319, 1568].forEach((f, i) => tone(f, 0.16, { type: 'triangle', gain: 0.11, delay: n * 0.1 + 0.08 + i * 0.07 }));
    },
    /** Something for you to do. */
    turn() {
        tone(988, 0.16, { type: 'triangle', gain: 0.2 });
        tone(1319, 0.26, { type: 'triangle', gain: 0.2, delay: 0.1 });
    },
    /** A wax seal is stamped. */
    seal() { tone(140, 0.16, { gain: 0.34, slideTo: 60 }); noise(0.12, { band: 400, gain: 0.18 }); },
    fanfare() {
        [C5, E5, G5, C6].forEach((f, i) => tone(f, 0.18, { type: 'square', gain: 0.09, delay: i * 0.09, lowpass: 3200 }));
        [C6, 1319, 1568].forEach(f => tone(f, 0.7, { type: 'triangle', gain: 0.12, delay: 0.38 }));
    },
    lose() {
        [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.22, { type: 'triangle', gain: 0.16, delay: i * 0.22 }));
    }
};

export default sfx;
