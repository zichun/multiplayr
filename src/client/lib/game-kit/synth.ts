/**
 * synth.ts — a tiny WebAudio synth shared by games for their sound cues.
 *
 * Nothing is loaded: every cue is generated on the fly from `tone` and `noise`.
 * Safe to import in node tests — every call is a no-op without an AudioContext.
 * Each game owns a synth with its own mute key, remembered per browser:
 *
 *     const synth = createSynth('hb_muted');
 *     export const sfx = { tap() { synth.tone(1400, 0.03, { type: 'square', gain: 0.04 }); } };
 */

export interface ToneOpts {
    type?: OscillatorType;
    gain?: number;
    /** Seconds from now. */
    delay?: number;
    /** Glide to this frequency over the tone. */
    slideTo?: number;
    attack?: number;
    lowpass?: number;
}

export interface NoiseOpts {
    delay?: number;
    gain?: number;
    /** Band-pass centre, optionally sweeping to `bandTo`. */
    band?: number;
    bandTo?: number;
    q?: number;
}

export interface Synth {
    tone(freq: number, dur: number, o?: ToneOpts): void;
    noise(dur: number, o?: NoiseOpts): void;
    isMuted(): boolean;
    setMuted(m: boolean): void;
    onMuteChange(fn: (m: boolean) => void): () => void;
}

// Browsers cap the number of AudioContexts, so all games share one.
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AC: any = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    try {
        if (!ctx) ctx = new AC() as AudioContext;
        if (ctx.state === 'suspended') ctx.resume().catch(() => { /* needs a gesture */ });
    } catch (e) {
        return null;
    }
    return ctx;
}

export function createSynth(muteKey: string, volume = 0.55): Synth {
    let master: GainNode | null = null;
    let muted = false;
    try {
        muted = typeof localStorage !== 'undefined' && localStorage.getItem(muteKey) === '1';
    } catch (e) { /* storage blocked */ }
    const listeners = new Set<(m: boolean) => void>();

    const out = (): { c: AudioContext; m: GainNode } | null => {
        if (muted) return null;
        const c = audio();
        if (!c) return null;
        if (!master) {
            master = c.createGain();
            master.gain.value = volume;
            master.connect(c.destination);
        }
        return { c, m: master };
    };

    return {
        tone(freq, dur, o = {}) {
            const a = out();
            if (!a) return;
            const { c, m } = a;
            const t0 = c.currentTime + (o.delay || 0);
            const osc = c.createOscillator();
            const g = c.createGain();
            osc.type = o.type || 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t0 + dur);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t0 + (o.attack ?? 0.008));
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            let node: AudioNode = g;
            if (o.lowpass) {
                const f = c.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.value = o.lowpass;
                g.connect(f);
                node = f;
            }
            osc.connect(g);
            node.connect(m);
            osc.start(t0);
            osc.stop(t0 + dur + 0.05);
        },
        noise(dur, o = {}) {
            const a = out();
            if (!a) return;
            const { c, m } = a;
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
            g.connect(m);
            src.start(t0);
            src.stop(t0 + dur + 0.02);
        },
        isMuted: () => muted,
        setMuted(m) {
            muted = m;
            try { localStorage.setItem(muteKey, m ? '1' : '0'); } catch (e) { /* ignore */ }
            listeners.forEach(fn => fn(m));
        },
        onMuteChange(fn) {
            listeners.add(fn);
            return () => { listeners.delete(fn); };
        }
    };
}
