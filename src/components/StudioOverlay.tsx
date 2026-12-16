import { useSyncExternalStore } from 'react';
import { Award, Pause, Play, Timer, X } from 'lucide-react';
import { ACHIEVEMENTS, achievements } from '../services/achievements';
import { focusStudio } from '../services/focusStore';
import { roomAudio } from '../services/roomAudio';
import { useUI } from '../lib/uiContext';

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Persistent lightweight HUD elements:
 * 1) Bottom-left Studio Pill (Focus Sprint timer, Active Audio control, Explorer Passport X/6)
 * 2) Top-right Achievement Unlocked Toast across both 2D & 3D views
 */
export default function StudioOverlay() {
  const { openTerminal, roomOpen } = useUI();
  const studio = useSyncExternalStore(focusStudio.subscribe, focusStudio.getSnapshot);
  const audio = useSyncExternalStore(roomAudio.subscribe, roomAudio.getSnapshot);
  const passport = useSyncExternalStore(achievements.subscribe, achievements.getSnapshot);

  return (
    <>
      {/* Achievement Unlock Toast (works in both 2D and 3D views) */}
      {passport.lastUnlocked && (
        <div className="explorer-toast" role="status" aria-live="polite">
          <span className="explorer-toast-icon">{passport.lastUnlocked.icon}</span>
          <div className="explorer-toast-body">
            <span>
              PASSPORT UNLOCKED · {passport.unlocked.length}/{ACHIEVEMENTS.length}
            </span>
            <strong>{passport.lastUnlocked.title}</strong>
          </div>
          <button
            type="button"
            onClick={() => achievements.dismissToast()}
            aria-label="Dismiss badge notification"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* 2D Bottom-Left Studio Companion Strip (hidden inside 3D where Room3D has its own HUD) */}
      {!roomOpen && (
        <div className="studio-pill" aria-label="Studio controls">
          <button
            type="button"
            className={`studio-btn ${studio.phase !== 'idle' ? `is-${studio.phase}` : ''}`}
            onClick={() => {
              if (studio.phase === 'idle') focusStudio.startFocus();
              else focusStudio.stopFocus();
            }}
            title="Start/Stop 25m Focus Studio with COSMO"
          >
            <Timer size={12} />
            <span>
              {studio.phase === 'idle'
                ? 'FOCUS'
                : `${studio.phase === 'focus' ? 'FOCUS' : 'BREAK'} ${formatClock(studio.secondsLeft)}`}
            </span>
          </button>

          {audio.playing && (
            <button
              type="button"
              className="studio-btn is-audio"
              onClick={() => roomAudio.toggle()}
              title="Pause / Play current audio"
            >
              {audio.playing ? <Pause size={11} /> : <Play size={11} />}
              <span>
                {audio.mode === 'ambient'
                  ? 'LOFI'
                  : (audio.track.songTitle ?? audio.track.name).slice(0, 12)}
              </span>
            </button>
          )}

          <button
            type="button"
            className="studio-btn"
            onClick={() => openTerminal('achievements')}
            title="View Explorer Passport badges in Terminal"
          >
            <Award size={12} />
            <span>
              {passport.unlocked.length}/{ACHIEVEMENTS.length}
            </span>
          </button>
        </div>
      )}
    </>
  );
}
