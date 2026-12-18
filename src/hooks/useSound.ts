import { useCallback, useEffect, useRef, useState } from 'react';

export type SoundEffectName =
  | 'cardHover'
  | 'cardDeal'
  | 'cardFlip'
  | 'cardPlay'
  | 'cardPlayHeavy'
  | 'shuffle'
  | 'pageTurn'
  | 'damage'
  | 'heal'
  | 'skill'
  | 'turnStart'
  | 'victory'
  | 'defeat'
  | 'click';

/**
 * Physical-modeled tabletop Foley & warm storybook acoustic audio engine.
 * Strictly avoids harsh 8-bit square/sawtooth beeps; uses filtered pink/brown noise
 * for realistic paper friction, cardstock snaps, wooden tabletop impacts, and warm
 * plucked acoustic harmonics with subtle room reverb.
 */
class StorybookFoleyEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.72;
  private unlocked = false;

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  public setVolume(val: number): void {
    this.volume = Math.min(1, Math.max(0, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  public unlock(): void {
    if (this.unlocked && this.ctx?.state === 'running') return;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);
        this.buildBuffers();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
    } catch {
      // Ignore audio init issues in restricted environments
    }
  }

  private buildBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    // 1. White noise buffer (1.5s)
    const whiteLen = Math.floor(sr * 1.5);
    const wb = this.ctx.createBuffer(1, whiteLen, sr);
    const wd = wb.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wd[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = wb;

    // 2. Pink noise buffer (Paul Kellet's filter — warm organic paper/wood friction!)
    const pb = this.ctx.createBuffer(1, whiteLen, sr);
    const pd = pb.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < whiteLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    this.pinkNoiseBuffer = pb;

    // 3. Cozy wooden room impulse response (0.65s warm tail)
    const irLen = Math.floor(sr * 0.65);
    const ir = this.ctx.createBuffer(2, irLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1 - i / irLen, 3.2);
        d[i] = (Math.random() * 2 - 1) * decay * 0.32;
      }
    }
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = ir;
    const revGain = this.ctx.createGain();
    revGain.gain.value = 0.24;
    this.reverbNode.connect(revGain);
    revGain.connect(this.masterGain!);
  }

  private playFilteredNoise(opts: {
    startOffset?: number;
    duration: number;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    gainPeak: number;
    attack?: number;
    pink?: boolean;
    filterType?: BiquadFilterType;
    sendReverb?: boolean;
  }): void {
    if (!this.ctx || !this.masterGain) return;
    const buf = opts.pink ? this.pinkNoiseBuffer : this.noiseBuffer;
    if (!buf) return;

    const now = this.ctx.currentTime + (opts.startOffset ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    filter.Q.value = opts.q ?? 1.8;
    filter.frequency.setValueAtTime(opts.freqStart, now);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);
    }

    const gain = this.ctx.createGain();
    const atk = opts.attack ?? 0.008;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.gainPeak, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (opts.sendReverb && this.reverbNode) {
      gain.connect(this.reverbNode);
    }

    const offset = Math.random() * Math.max(0.05, buf.duration - opts.duration - 0.05);
    src.start(now, offset, opts.duration + 0.03);
  }

  /** Warm wooden marimba / storybook harp tone (additive soft sine+triangle harmonics, no harsh beeps!) */
  private playAcousticNote(
    freq: number,
    startOffset: number,
    duration: number,
    peak: number,
    bright = false
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + startOffset;

    const partials = bright
      ? [
          { ratio: 1, amp: 0.72 },
          { ratio: 2, amp: 0.24 },
          { ratio: 3.01, amp: 0.08 },
        ]
      : [
          { ratio: 1, amp: 0.85 },
          { ratio: 2, amp: 0.14 },
        ];

    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(peak, now + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    // Gentle low-pass to keep tone warm & acoustic
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 3600 : 1800, now);
    lp.frequency.exponentialRampToValueAtTime(600, now + duration);

    out.connect(lp);
    lp.connect(this.masterGain);
    if (this.reverbNode) lp.connect(this.reverbNode);

    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.ratio, now);
      const pg = this.ctx.createGain();
      pg.gain.value = p.amp;
      osc.connect(pg);
      pg.connect(out);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    }
  }

  public play(name: SoundEffectName): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    switch (name) {
      case 'cardHover':
        // Subtle soft paper edge whisper
        this.playFilteredNoise({
          duration: 0.055,
          freqStart: 3200,
          freqEnd: 2100,
          q: 2.2,
          gainPeak: 0.12,
          attack: 0.01,
          pink: true,
        });
        break;

      case 'cardDeal':
        // Crisp card sliding smoothly across tabletop felt
        this.playFilteredNoise({
          duration: 0.11,
          freqStart: 2800,
          freqEnd: 950,
          q: 1.4,
          gainPeak: 0.34,
          attack: 0.012,
          pink: true,
          sendReverb: true,
        });
        break;

      case 'cardFlip':
        // Two-part tactile card flick + air snap
        this.playFilteredNoise({
          duration: 0.065,
          freqStart: 1600,
          freqEnd: 3800,
          q: 1.6,
          gainPeak: 0.36,
          attack: 0.005,
          pink: true,
        });
        this.playFilteredNoise({
          startOffset: 0.045,
          duration: 0.085,
          freqStart: 2600,
          freqEnd: 1100,
          q: 2.0,
          gainPeak: 0.28,
          attack: 0.004,
          pink: false,
          sendReverb: true,
        });
        break;

      case 'cardPlay':
        // Realistic cardstock placement slap on wooden felt table
        this.playFilteredNoise({
          duration: 0.075,
          freqStart: 1850,
          freqEnd: 650,
          q: 1.2,
          gainPeak: 0.45,
          attack: 0.003,
          pink: true,
          sendReverb: true,
        });
        this.playAcousticNote(155, 0, 0.09, 0.22, false);
        break;

      case 'cardPlayHeavy':
        // Decisive attack / trick slam on wood table
        this.playFilteredNoise({
          duration: 0.11,
          freqStart: 2400,
          freqEnd: 480,
          q: 1.1,
          gainPeak: 0.58,
          attack: 0.002,
          pink: true,
          sendReverb: true,
        });
        this.playAcousticNote(118, 0, 0.14, 0.34, false);
        this.playAcousticNote(175, 0.01, 0.1, 0.18, false);
        break;

      case 'shuffle':
        // Cascading physical riffle shuffle (8 micro paper flutters)
        for (let i = 0; i < 8; i++) {
          this.playFilteredNoise({
            startOffset: i * 0.042,
            duration: 0.06,
            freqStart: 2400 + (i % 3) * 450,
            freqEnd: 1100,
            q: 2.0,
            gainPeak: 0.26,
            attack: 0.004,
            pink: true,
            sendReverb: true,
          });
        }
        break;

      case 'pageTurn':
        // Authentic storybook paper page rustle
        this.playFilteredNoise({
          duration: 0.18,
          freqStart: 1200,
          freqEnd: 2900,
          q: 1.1,
          gainPeak: 0.28,
          attack: 0.045,
          pink: true,
          sendReverb: true,
        });
        this.playFilteredNoise({
          startOffset: 0.11,
          duration: 0.15,
          freqStart: 2600,
          freqEnd: 950,
          q: 1.4,
          gainPeak: 0.22,
          attack: 0.025,
          pink: true,
        });
        break;

      case 'damage':
        // Unmistakable tactile tabletop hit: crisp slap transient + deep wooden drum thump + descending resonance
        this.playFilteredNoise({
          duration: 0.08,
          freqStart: 2400,
          freqEnd: 520,
          q: 1.0,
          gainPeak: 0.65,
          attack: 0.002,
          pink: false,
          filterType: 'bandpass',
          sendReverb: true,
        });
        this.playFilteredNoise({
          startOffset: 0.015,
          duration: 0.22,
          freqStart: 460,
          freqEnd: 85,
          q: 1.4,
          gainPeak: 0.68,
          attack: 0.003,
          pink: true,
          filterType: 'lowpass',
          sendReverb: true,
        });
        this.playAcousticNote(118, 0, 0.24, 0.44, false);
        this.playAcousticNote(82, 0.035, 0.28, 0.36, false);
        break;

      case 'heal':
        // Warm storybook kalimba / harp rising triad (C5 - E5 - G5 - C6)
        this.playAcousticNote(523.25, 0, 0.42, 0.2, true);
        this.playAcousticNote(659.25, 0.08, 0.44, 0.22, true);
        this.playAcousticNote(783.99, 0.16, 0.48, 0.22, true);
        this.playAcousticNote(1046.5, 0.25, 0.55, 0.18, true);
        break;

      case 'skill':
        // Magical storybook chime sparkle (D5 - A5 - D6)
        this.playAcousticNote(587.33, 0, 0.38, 0.2, true);
        this.playAcousticNote(880.0, 0.07, 0.42, 0.22, true);
        this.playAcousticNote(1174.66, 0.14, 0.52, 0.19, true);
        this.playFilteredNoise({
          startOffset: 0.02,
          duration: 0.16,
          freqStart: 4800,
          freqEnd: 2400,
          q: 3.0,
          gainPeak: 0.1,
          pink: true,
          sendReverb: true,
        });
        break;

      case 'turnStart':
        // Gentle cozy wooden marimba cue
        this.playAcousticNote(392.0, 0, 0.22, 0.18, false);
        this.playAcousticNote(523.25, 0.09, 0.28, 0.2, false);
        break;

      case 'victory': {
        // Joyful warm fairy-tale harp celebration
        const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
        const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
        notes.forEach((f, i) => this.playAcousticNote(f, times[i], 0.65, 0.24, true));
        break;
      }

      case 'defeat': {
        // Gentle bittersweet music-box descent
        const notes = [440, 392, 349.23, 293.66];
        notes.forEach((f, i) => this.playAcousticNote(f, i * 0.18, 0.55, 0.2, false));
        break;
      }

      case 'click':
        // Soft wooden pebble tap
        this.playFilteredNoise({
          duration: 0.035,
          freqStart: 1900,
          freqEnd: 900,
          q: 2.2,
          gainPeak: 0.18,
          attack: 0.002,
          pink: true,
        });
        this.playAcousticNote(320, 0, 0.045, 0.1, false);
        break;
    }
  }
}

export const foleyAudio = new StorybookFoleyEngine();

const BGM_URL = '/assets/audio/ali_dream_city_bgm.mp3';

class StorybookBgmPlayer {
  private audio: HTMLAudioElement | null = null;
  private enabled = false;
  private volume = 0.14;
  private userUnlocked = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      this.audio = new Audio(BGM_URL);
      this.audio.loop = true;
      this.audio.preload = 'auto';
      this.audio.volume = this.enabled ? this.volume : 0;
    }
    return this.audio;
  }

  public unlockAndStart(): void {
    this.userUnlocked = true;
    this.syncPlayback();
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    this.syncPlayback();
  }

  public setVolume(val: number): void {
    this.volume = Math.min(1, Math.max(0, val));
    const el = this.ensureAudio();
    if (el) el.volume = this.enabled ? this.volume : 0;
    if (this.volume > 0 && this.enabled && this.userUnlocked) {
      this.syncPlayback();
    }
  }

  private syncPlayback(): void {
    const el = this.ensureAudio();
    if (!el) return;
    el.volume = this.enabled ? this.volume : 0;
    if (this.enabled && this.volume > 0 && this.userUnlocked) {
      if (el.paused) {
        void el.play().catch(() => {
          // Wait for next user gesture if autoplay was blocked
        });
      }
    } else if (!el.paused) {
      el.pause();
    }
  }
}

export const bgmPlayer = new StorybookBgmPlayer();

export function useSound() {
  const [enabled, setEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ali_sound_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [volume, setVolumeState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ali_sound_volume');
      return saved === null ? 0.72 : Number(saved);
    } catch {
      return 0.72;
    }
  });

  const [bgmEnabled, setBgmEnabledState] = useState<boolean>(() => {
    try {
      // Default OFF per user preference; gentle ambient BGM can be turned on anytime
      const saved = localStorage.getItem('ali_bgm_enabled_v2');
      return saved === null ? false : saved === 'true';
    } catch {
      return false;
    }
  });

  const [bgmVolume, setBgmVolumeState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ali_bgm_volume_v2');
      return saved === null ? 0.14 : Number(saved);
    } catch {
      return 0.14;
    }
  });

  const initialized = useRef(false);

  useEffect(() => {
    foleyAudio.setEnabled(enabled);
    foleyAudio.setVolume(volume);
  }, [enabled, volume]);

  useEffect(() => {
    bgmPlayer.setEnabled(bgmEnabled);
    bgmPlayer.setVolume(bgmVolume);
  }, [bgmEnabled, bgmVolume]);

  // Unlock browser AudioContext & BGM playback on first user interaction cleanly
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const unlockOnce = () => {
      foleyAudio.unlock();
      bgmPlayer.unlockAndStart();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  const setEnabled = useCallback((v: boolean) => {
    setEnabledState(v);
    foleyAudio.setEnabled(v);
    try {
      localStorage.setItem('ali_sound_enabled', String(v));
    } catch {}
  }, []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    foleyAudio.setVolume(v);
    try {
      localStorage.setItem('ali_sound_volume', String(v));
    } catch {}
  }, []);

  const setBgmEnabled = useCallback((v: boolean) => {
    setBgmEnabledState(v);
    bgmPlayer.unlockAndStart();
    bgmPlayer.setEnabled(v);
    try {
      localStorage.setItem('ali_bgm_enabled_v2', String(v));
    } catch {}
  }, []);

  const setBgmVolume = useCallback((v: number) => {
    setBgmVolumeState(v);
    bgmPlayer.unlockAndStart();
    bgmPlayer.setVolume(v);
    try {
      localStorage.setItem('ali_bgm_volume_v2', String(v));
    } catch {}
  }, []);

  const play = useCallback((name: SoundEffectName) => {
    foleyAudio.play(name);
  }, []);

  return {
    enabled,
    volume,
    setEnabled,
    setVolume,
    bgmEnabled,
    bgmVolume,
    setBgmEnabled,
    setBgmVolume,
    play,
  };
}
