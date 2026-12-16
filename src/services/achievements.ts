export type AchievementId =
  | 'studio_3d'
  | 'vinyl_spin'
  | 'matrix_mode'
  | 'chess_duel'
  | 'secret_cmd'
  | 'night_owl';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  hint: string;
  icon: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'studio_3d',
    title: 'Entered the 3D Studio',
    hint: 'Step inside Lakshya’s dark cutaway room',
    icon: '◇',
  },
  {
    id: 'vinyl_spin',
    title: 'Spun a Vinyl Record',
    hint: 'Play a track from the 2D playlist or 3D gramophone',
    icon: '◎',
  },
  {
    id: 'matrix_mode',
    title: 'Found Matrix Mode',
    hint: 'Run matrix in Terminal or send COSMO to hack the PC',
    icon: '⌘',
  },
  {
    id: 'chess_duel',
    title: 'Survived Chess vs COSMO',
    hint: 'Play at least 3 moves or finish a match against COSMO',
    icon: '♞',
  },
  {
    id: 'secret_cmd',
    title: 'Ran a Secret Terminal Command',
    hint: 'Uncover an undocumented command (chai, sudo, snake, ping…)',
    icon: '▸',
  },
  {
    id: 'night_owl',
    title: 'Visited Dark-Mode After Midnight',
    hint: 'Visit after midnight (IST) or toggle Night Lights-Out in 3D',
    icon: '☾',
  },
];

const STORAGE_KEY = 'lakshya-explorer-passport-v1';

interface PassportState {
  unlocked: AchievementId[];
  lastUnlocked: AchievementDef | null;
}

function readStored(): AchievementId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(ACHIEVEMENTS.map((a) => a.id));
    return parsed.filter((id): id is AchievementId => typeof id === 'string' && valid.has(id as AchievementId));
  } catch {
    return [];
  }
}

class AchievementStore {
  private unlocked = new Set<AchievementId>(readStored());
  private lastUnlocked: AchievementDef | null = null;
  private snapshot: PassportState = { unlocked: Array.from(this.unlocked), lastUnlocked: null };
  private listeners = new Set<() => void>();
  private toastTimer: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const hr = new Date().getHours();
      if (hr >= 0 && hr < 5) {
        this.unlock('night_owl', true);
      }
    }
  }

  private emit() {
    this.snapshot = {
      unlocked: Array.from(this.unlocked),
      lastUnlocked: this.lastUnlocked,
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

  has(id: AchievementId): boolean {
    return this.unlocked.has(id);
  }

  unlock(id: AchievementId, silent = false): boolean {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.unlocked)));
    } catch {
      /* ignore private mode storage limits */
    }
    const def = ACHIEVEMENTS.find((a) => a.id === id) ?? null;
    if (!silent && def) {
      this.lastUnlocked = def;
      if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
      this.toastTimer = window.setTimeout(() => {
        this.lastUnlocked = null;
        this.emit();
      }, 4200);
    }
    this.emit();
    return true;
  }

  dismissToast() {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.lastUnlocked) {
      this.lastUnlocked = null;
      this.emit();
    }
  }

  reset() {
    this.unlocked.clear();
    this.lastUnlocked = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.emit();
  }
}

export const achievements = new AchievementStore();
