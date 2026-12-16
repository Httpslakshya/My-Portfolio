import { playlist } from '../data/portfolio';

/**
 * Dual-mode gramophone audio engine for the 3D Room:
 * - Plays real MP3 tracks when `playlist[idx].audio` is present (`bayaan.mp3`, `yours-truly.mp3`, `lunch-break.mp3`)
 * - Falls back to warm Web Audio API vinyl crackle + ambient chords for shelf records without an MP3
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

class RoomGramophoneAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crackleNode: AudioBufferSourceNode | null = null;
  private stepTimer: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private playing = false;
  private trackIndex = 0;
  private step = 0;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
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
    gain.gain.value = 0.25;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    this.crackleNode = src;
  }

  private playChordStep() {
    if (!this.ctx || !this.masterGain || !this.playing) return;
    const prog = ALBUM_CHORDS[this.trackIndex % ALBUM_CHORDS.length];
    const chord = prog[this.step % prog.length];
    this.step += 1;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 2.3);
    filter.connect(this.masterGain);

    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((Math.random() - 0.5) * 8, now);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.075, now + 0.18 + idx * 0.03);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.5);

      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      osc.stop(now + 2.6);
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
      this.trackIndex = trackIndex;
    }
    const item = playlist[this.trackIndex];
    this.playing = true;

    if (item?.audio) {
      this.stopSynth();
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.loop = true;
      }
      const targetUrl = new URL(item.audio, window.location.origin).href;
      if (this.audioEl.src !== targetUrl) {
        this.audioEl.src = item.audio;
        this.audioEl.currentTime = 0;
      }
      this.audioEl.volume = 0.72;
      void this.audioEl.play().catch(() => {
        // Ignore autoplay rejection if triggered without gesture
      });
      return;
    }

    // Ambient vinyl synth fallback for records without MP3s
    this.stopMp3();
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    this.startCrackle();
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(0.45, this.ctx.currentTime + 0.35);

    if (this.stepTimer !== null) window.clearInterval(this.stepTimer);
    this.playChordStep();
    this.stepTimer = window.setInterval(() => this.playChordStep(), 2400);
  }

  stop() {
    this.playing = false;
    this.stopMp3();
    this.stopSynth();
  }

  toggle(): boolean {
    if (this.playing) this.stop();
    else this.start();
    return this.playing;
  }

  setTrack(index: number): boolean {
    this.trackIndex = index;
    this.step = 0;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    this.start(index);
    return true;
  }

  dispose() {
    this.stop();
    if (this.audioEl) {
      this.audioEl.src = '';
      this.audioEl = null;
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
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

export const roomAudio = new RoomGramophoneAudio();
