import { playlist, type PlaylistItem } from '../data/portfolio';
import { achievements } from './achievements';

/**
 * Dual-mode reactive audio engine shared between the 2D Playlist deck,
 * Terminal (`play <song>`), Focus Sprint mode, and the 3D Gramophone:
 * - Plays real MP3 tracks when `playlist[idx].audio` is present
 * - Falls back to warm Web Audio API vinyl crackle + ambient chords
 * - Exposes a Web Audio `AnalyserNode` for audio-reactive 3D lighting
 */

const ALBUM_CHORDS: number[][][] = [
  [[146.83, 174.61, 220.0, 261.63], [130.81, 164.81, 196.0, 246.94]],
  [[130.81, 155.56, 196.0, 233.08], [116.54, 146.83, 174.61, 207.65]],
  [[110.0, 130.81, 164.81, 196.0], [98.0, 123.47, 146.83, 174.61]],
  [[164.81, 196.0, 246.94, 293.66], [146.83, 174.61, 220.0, 261.63]],
  [[174.61, 220.0, 261.63, 329.63], [146.83, 174.61, 220.0, 261.63]],
  [[123.47, 146.83, 185.0, 220.0], [110.0, 130.81, 164.81, 196.0]],
  [[138.59, 164.81, 207.65, 246.94], [123.47, 146.83, 185.0, 220.0]],
  [[130.81, 155.56, 196.0, 246.94], [103.83, 130.81, 155.56, 196.0]],
  [[116.54, 146.83, 174.61, 220.0], [130.81, 164.81, 196.0, 233.08]],
  [[146.83, 185.0, 220.0, 277.18], [130.81, 164.81, 196.0, 246.94]],
];

export type AudioMode = 'track' | 'ambient';

export interface RoomAudioSnapshot {
  playing: boolean;
  trackIndex: number;
  mode: AudioMode;
  track: PlaylistItem;
}

class RoomGramophoneAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private crackleNode: AudioBufferSourceNode | null = null;
  private stepTimer: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaConnected = false;

  private playing = false;
  private trackIndex = 0;
  private mode: AudioMode = 'track';
  private step = 0;
  private listeners = new Set<() => void>();
  private snapshot: RoomAudioSnapshot = {
    playing: false,
    trackIndex: 0,
    mode: 'track',
    track: playlist[0],
  };

  private emit() {
    this.snapshot = {
      playing: this.playing,
      trackIndex: this.trackIndex,
      mode: this.mode,
      track: playlist[this.trackIndex] ?? playlist[0],
    };
    this.listeners.forEach((l) => l());
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getSnapshot = () => this.snapshot;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private ensureAudioEl() {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.loop = true;
    }
    if (!this.mediaConnected && this.ctx && this.analyser) {
      try {
        const src = this.ctx.createMediaElementSource(this.audioEl);
        const mp3Gain = this.ctx.createGain();
        mp3Gain.gain.value = 0.75;
        src.connect(mp3Gain);
        mp3Gain.connect(this.analyser);
        this.mediaConnected = true;
      } catch {
        // Fallback: HTMLAudioElement still outputs directly if Web Audio hook isn't allowed
      }
    }
  }

  private startCrackle() {
    if (!this.ctx || !this.masterGain || this.crackleNode) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const dust = (Math.random() * 2 - 1) * 0.012;
      const pop = Math.random() < 0.0004 ? (Math.random() * 2 - 1) * 0.14 : 0;
      data[i] = dust + pop;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.22;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    this.crackleNode = src;
  }

  private playChordStep(ambientFocus = false) {
    if (!this.ctx || !this.masterGain || !this.playing) return;
    const prog = ambientFocus
      ? [[110.0, 130.81, 164.81, 196.0], [98.0, 123.47, 146.83, 196.0]]
      : ALBUM_CHORDS[this.trackIndex % ALBUM_CHORDS.length];
    const chord = prog[this.step % prog.length];
    this.step += 1;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(ambientFocus ? 480 : 680, now);
    filter.frequency.exponentialRampToValueAtTime(ambientFocus ? 260 : 340, now + 2.4);
    filter.connect(this.masterGain);

    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();
      osc.type = idx === 0 && !ambientFocus ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((Math.random() - 0.5) * 7, now);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(
        ambientFocus ? (idx === 0 ? 0.08 : 0.05) : idx === 0 ? 0.12 : 0.075,
        now + 0.2 + idx * 0.04
      );
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);

      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      osc.stop(now + 2.7);
    });
  }

  private stopSynth() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 0.2);
    }
  }

  private stopMp3() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  start(trackIndex?: number) {
    if (typeof trackIndex === 'number') {
      this.trackIndex = ((trackIndex % playlist.length) + playlist.length) % playlist.length;
    }
    this.mode = 'track';
    const item = playlist[this.trackIndex];
    this.playing = true;
    achievements.unlock('vinyl_spin');

    this.ensureContext();
    if (item?.audio) {
      this.stopSynth();
      this.ensureAudioEl();
      if (this.audioEl) {
        const targetUrl = new URL(item.audio, window.location.origin).href;
        if (this.audioEl.src !== targetUrl) {
          this.audioEl.src = item.audio;
          this.audioEl.currentTime = 0;
        }
        this.audioEl.volume = 0.72;
        void this.audioEl.play().catch(() => {
          // Ignore autoplay block if triggered without direct gesture
        });
      }
      this.emit();
      return;
    }

    // Ambient vinyl synth fallback for records without MP3s
    this.stopMp3();
    if (this.ctx && this.masterGain) {
      this.startCrackle();
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.45, this.ctx.currentTime + 0.35);

      if (this.stepTimer !== null) window.clearInterval(this.stepTimer);
      this.playChordStep(false);
      this.stepTimer = window.setInterval(() => this.playChordStep(false), 2400);
    }
    this.emit();
  }

  startFocusAmbient() {
    this.mode = 'ambient';
    this.playing = true;
    this.stopMp3();
    this.ensureContext();
    if (this.ctx && this.masterGain) {
      this.startCrackle();
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.32, this.ctx.currentTime + 0.5);
      if (this.stepTimer !== null) window.clearInterval(this.stepTimer);
      this.playChordStep(true);
      this.stepTimer = window.setInterval(() => this.playChordStep(true), 2600);
    }
    this.emit();
  }

  stop() {
    this.playing = false;
    this.mode = 'track';
    this.stopMp3();
    this.stopSynth();
    this.emit();
  }

  toggle(): boolean {
    if (this.playing) this.stop();
    else this.start();
    return this.playing;
  }

  setTrack(index: number): boolean {
    this.trackIndex = ((index % playlist.length) + playlist.length) % playlist.length;
    this.step = 0;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    this.start(this.trackIndex);
    return true;
  }

  /** Normalized audio energy (`0..1`) for driving reactive 3D wall panels & EQ. */
  getAudioEnergy(elapsedSec: number): { bass: number; mid: number; level: number } {
    if (!this.playing) return { bass: 0, mid: 0, level: 0 };
    if (this.analyser && this.freqBins) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let bassSum = 0;
      let midSum = 0;
      for (let i = 0; i < 6; i++) bassSum += this.freqBins[i] ?? 0;
      for (let i = 6; i < 20; i++) midSum += this.freqBins[i] ?? 0;
      const bass = bassSum / (6 * 255);
      const mid = midSum / (14 * 255);
      const level = Math.min(1, bass * 0.65 + mid * 0.45);
      if (level > 0.02) {
        return { bass: Math.min(1, bass), mid: Math.min(1, mid), level };
      }
    }
    // Gentle rhythmic fallback wave if audio graph hasn't yielded frequency bins yet
    const pulse = 0.25 + 0.25 * Math.pow(Math.max(0, Math.sin(elapsedSec * 4.4)), 2);
    return { bass: pulse, mid: pulse * 0.85, level: pulse };
  }

  dispose() {
    this.stop();
    if (this.audioEl) {
      this.audioEl.src = '';
      this.audioEl = null;
      this.mediaConnected = false;
    }
    if (this.crackleNode) {
      try {
        this.crackleNode.stop();
      } catch {
        // ignore if already stopped
      }
      this.crackleNode.disconnect();
      this.crackleNode = null;
    }
  }
}

export const roomAudio = new RoomGramophoneAudio();
