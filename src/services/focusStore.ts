import { achievements } from './achievements';
import { roomAudio } from './roomAudio';

export type FocusPhase = 'idle' | 'focus' | 'break';

export interface StudioState {
  phase: FocusPhase;
  secondsLeft: number;
  sprintsDone: number;
  vibeIdx: number;
  nightMode: boolean;
  lampsOn: boolean;
  terminalFeed: string[];
  activeProjectIdx: number;
}

const FOCUS_SECS = 25 * 60;
const BREAK_SECS = 5 * 60;

class FocusStudioStore {
  private state: StudioState = {
    phase: 'idle',
    secondsLeft: FOCUS_SECS,
    sprintsDone: 0,
    vibeIdx: 0,
    nightMode: false,
    lampsOn: true,
    terminalFeed: [
      'lakshya.os // 4-agent runtime active',
      'kiln-forge -> consensus verified (95%)',
      'agent-prahari -> fail-closed (<1ms)',
    ],
    activeProjectIdx: 0,
  };
  private timer: number | null = null;
  private listeners = new Set<() => void>();

  private emit() {
    this.state = { ...this.state };
    this.listeners.forEach((l) => l());
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getSnapshot = () => this.state;

  private ensureTimer() {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => {
      if (this.state.phase === 'idle') {
        this.clearTimer();
        return;
      }
      if (this.state.secondsLeft <= 1) {
        if (this.state.phase === 'focus') {
          this.state.sprintsDone += 1;
          this.startBreak();
        } else {
          this.stopFocus();
        }
        return;
      }
      this.state.secondsLeft -= 1;
      this.emit();
    }, 1000);
  }

  private clearTimer() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  startFocus() {
    this.state.phase = 'focus';
    this.state.secondsLeft = FOCUS_SECS;
    this.state.lampsOn = false;
    roomAudio.startFocusAmbient();
    achievements.unlock('matrix_mode');
    this.ensureTimer();
    this.emit();
  }

  startBreak() {
    this.state.phase = 'break';
    this.state.secondsLeft = BREAK_SECS;
    this.state.lampsOn = true;
    this.state.nightMode = false;
    roomAudio.setTrack(roomAudio.getSnapshot().trackIndex || 0);
    this.ensureTimer();
    this.emit();
  }

  stopFocus() {
    this.clearTimer();
    this.state.phase = 'idle';
    this.state.secondsLeft = FOCUS_SECS;
    this.state.lampsOn = true;
    roomAudio.stop();
    this.emit();
  }

  setVibeIdx(idx: number) {
    this.state.vibeIdx = ((idx % 3) + 3) % 3;
    if (this.state.vibeIdx === 1) achievements.unlock('matrix_mode');
    this.emit();
  }

  setNightMode(on: boolean) {
    this.state.nightMode = on;
    if (on && !this.state.lampsOn) {
      achievements.unlock('night_owl');
    }
    this.emit();
  }

  setLampsOn(on: boolean) {
    this.state.lampsOn = on;
    if (!on && this.state.nightMode) {
      achievements.unlock('night_owl');
    }
    this.emit();
  }

  setActiveProjectIdx(idx: number) {
    this.state.activeProjectIdx = idx;
    this.emit();
  }

  pushTerminalLog(cmd: string) {
    const clean = cmd.trim();
    if (!clean) return;
    this.state.terminalFeed = [...this.state.terminalFeed.slice(-5), `$ ${clean}`];
    this.emit();
  }
}

export const focusStudio = new FocusStudioStore();
