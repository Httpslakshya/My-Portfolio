import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useGSAP } from '@gsap/react';
import { ArrowUpRight, Pause, Play, Volume2 } from 'lucide-react';
import { gsap, maskRevealLines, prefersReducedMotion, revealChildren, scrambleIn } from '../lib/motion';
import { playlist, profile } from '../data/portfolio';
import { openCosmo } from './Cosmo';
import { POSES } from '../services/cosmoAnimation';
import { roomAudio } from '../services/roomAudio';
import { chessStore, FEN_TO_GLYPH } from '../services/chessStore';
import PipelinePlayground from './PipelinePlayground';

export default function Playground() {
  const rootRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      scrambleIn(root.querySelector<HTMLElement>('.kicker')!, 0.1);
      maskRevealLines(root.querySelector<HTMLElement>('.section-title')!, { scrollTrigger: true });
      revealChildren(root, { stagger: 0.08 });

      /* The chess board assembles itself — squares drop into place. */
      const pieces = root.querySelectorAll('.board .sq');
      if (pieces.length && !prefersReducedMotion()) {
        gsap.from(pieces, {
          scale: 0.3,
          autoAlpha: 0,
          duration: 0.5,
          ease: 'back.out(2.2)',
          stagger: { each: 0.012, from: 'start' },
          scrollTrigger: { trigger: root.querySelector('.chess-feature'), start: 'top 75%', once: true },
        });
      }
    },
    { scope: rootRef }
  );

  return (
    <section id="playground" className="section playground" ref={rootRef}>
      <div className="shell">
        <div className="section-head">
          <div>
            <p className="kicker">04 / OFF THE CLOCK</p>
            <h2 className="section-title">
              Patterns, rhythm,<br />
              <em>and a good endgame.</em>
            </h2>
          </div>
          <p className="section-note">
            The inputs outside a terminal that shape how I think inside one — DHH on rotation,
            positions on a board.
          </p>
        </div>

        <PlaylistDeck />
        <ChessStudy />
        <PipelinePlayground />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Playlist deck — synced live with 3D gramophone audio               */
/* ------------------------------------------------------------------ */

function PlaylistDeck() {
  const audioSnap = useSyncExternalStore(roomAudio.subscribe, roomAudio.getSnapshot);
  const [active, setActive] = useState(2);
  const rootRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const dragging = useRef(false);
  const hoverRef = useRef(false);

  // Follow track switches made from 3D Room or Terminal
  useEffect(() => {
    if (audioSnap.playing && audioSnap.mode === 'track') {
      setActive(audioSnap.trackIndex);
    }
  }, [audioSnap.playing, audioSnap.mode, audioSnap.trackIndex]);

  const offsetFor = (index: number) => {
    let offset = index - active;
    const half = Math.floor(playlist.length / 2);
    if (offset > half) offset -= playlist.length;
    if (offset < -half) offset += playlist.length;
    return offset;
  };

  const move = (direction: number) =>
    setActive((current) => (current + direction + playlist.length) % playlist.length);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!dragging.current && !hoverRef.current && !document.hidden && !audioSnap.playing) move(1);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [audioSnap.playing]);

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    const distance = event.clientX - dragStart.current;
    dragStart.current = null;
    dragging.current = false;
    if (Math.abs(distance) > 35) move(distance < 0 ? 1 : -1);
  };

  const toggleTrack = (index: number) => {
    setActive(index);
    if (audioSnap.playing && audioSnap.mode === 'track' && audioSnap.trackIndex === index) {
      roomAudio.toggle();
    } else {
      roomAudio.setTrack(index);
    }
  };

  return (
    <div className="playlist-carousel" ref={rootRef} data-reveal data-cosmo-zone="playlist">
      <div className="playlist-head">
        <span>
          {audioSnap.playing && audioSnap.mode === 'track' ? (
            <>
              <Volume2 size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
              NOW PLAYING — {audioSnap.track.songTitle ?? audioSnap.track.name} · {audioSnap.track.artist}
            </>
          ) : (
            'CURRENT PLAYLIST — DHH + HIP-HOP'
          )}
        </span>
        <a href={profile.spotify} target="_blank" rel="noreferrer" aria-label="Open Spotify profile" data-cursor="Listen">
          <ArrowUpRight size={17} />
        </a>
      </div>
      <div
        className="deck"
        aria-label="Playlist carousel"
        onPointerEnter={() => (hoverRef.current = true)}
        onPointerLeave={() => (hoverRef.current = false)}
        onPointerDown={(event) => {
          dragging.current = true;
          dragStart.current = event.clientX;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={() => {
          dragStart.current = null;
          dragging.current = false;
        }}
      >
        {playlist.map((album, index) => {
          const offset = offsetFor(index);
          const distance = Math.abs(offset);
          const isThisPlaying = audioSnap.playing && audioSnap.mode === 'track' && audioSnap.trackIndex === index;
          return (
            <div
              role="button"
              tabIndex={0}
              aria-label={`Select ${album.name}`}
              key={album.src}
              onClick={() => setActive(index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleTrack(index);
                }
              }}
              className={`playlist-card ${distance > 2 ? 'is-hidden' : ''} ${isThisPlaying ? 'is-playing' : ''}`}
              style={{ '--offset': offset, '--distance': distance, '--order': 10 - distance } as CSSProperties}
            >
              <img draggable={false} src={album.src} alt={`${album.name} cover`} loading="lazy" width={285} height={184} />
              <div className="playlist-card-foot">
                <div>
                  <span>{album.songTitle ?? 'ON REPEAT'}</span>
                  <strong>{album.name}</strong>
                  <p>{album.artist}</p>
                </div>
                <button
                  type="button"
                  className={`playlist-play-btn ${isThisPlaying ? 'is-active' : ''}`}
                  aria-label={isThisPlaying ? `Pause ${album.name}` : `Play ${album.name}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTrack(index);
                  }}
                >
                  {isThisPlaying ? <Pause size={13} /> : <Play size={13} />}
                </button>
              </div>
            </div>
          );
        })}
        <button className="deck-control previous" onClick={() => move(-1)} aria-label="Previous album">
          ‹
        </button>
        <button className="deck-control next" onClick={() => move(1)} aria-label="Next album">
          ›
        </button>
      </div>
      <p className="deck-hint">Tap Play on any cover — audio stays synced when you enter the 3D Room.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chess — the London System, playable against COSMO (Synced 2D <-> 3D) */
/* ------------------------------------------------------------------ */

function ChessStudy() {
  const chessSnap = useSyncExternalStore(chessStore.subscribe, chessStore.getSnapshot);
  const [selected, setSelected] = useState<string | null>(null);

  const board = useMemo(() => chessStore.getBoard(), [chessSnap.fen]);
  const legalTargets = useMemo(
    () => (selected ? chessStore.legalTargets(selected) : []),
    [selected, chessSnap.fen]
  );

  const reset = () => {
    setSelected(null);
    chessStore.reset('standard');
  };

  const onSquare = (square: string) => {
    if (chessSnap.isGameOver || chessSnap.turn !== 'w') return;
    if (selected && legalTargets.includes(square)) {
      chessStore.playUserMove(selected, square);
      setSelected(null);
      return;
    }
    const piece = chessStore.getPiece(square);
    if (piece && piece.color === 'w') setSelected(square);
    else setSelected(null);
  };

  const { mode, lastMove, captured, status, inCheck, turn } = chessSnap;

  return (
    <div className="chess-feature" data-reveal data-cosmo-zone="chess">
      <div className="chess-copy">
        <span>{mode === 'london' ? 'LONDON SYSTEM · SYNCED WITH 3D' : 'STANDARD GAME · SYNCED WITH 3D'}</span>
        <strong>
          {mode === 'london' ? (
            <>
              Build the <em>centre.</em>
            </>
          ) : (
            <>
              Your <em>move.</em>
            </>
          )}
        </strong>
        <p>
          {mode === 'london' ? (
            <>
              Quiet development, sharp ideas — a position about purposeful structure before the
              tactics arrive. Moves sync live with COSMO’s 3D chess table.
            </>
          ) : (
            <>
              Fresh board, all 32 pieces home. You take white, COSMO takes black — synced with 3D.
            </>
          )}
        </p>
        <p className={`chess-status tone-${status.tone}`} role="status">
          <i className="status-cursor" />
          {status.text}
        </p>
        <div className="chess-trays">
          <span>YOU TOOK — {captured.w.join(' ') || '·'}</span>
          <span>COSMO TOOK — {captured.b.join(' ') || '·'}</span>
        </div>
        <div className="chess-actions">
          <button className="chess-reset" onClick={reset}>
            New game
          </button>
          <a className="text-link" href={profile.chess} target="_blank" rel="noreferrer">
            Chess.com <ArrowUpRight size={15} />
          </a>
        </div>
        <button
          className="cosmo-chesscard"
          onClick={() => openCosmo('How’s my chess?')}
          data-cursor="Ask"
          aria-label="Ask COSMO about your chess"
        >
          <img src={POSES.front} alt="" width={103} height={126} />
          <span className="cosmo-chesscard-text">
            <strong>
              COSMO <i>• ONLINE</i>
            </strong>
            <span>
              {status.tone === 'end' ? 'Good game.' : status.tone === 'cosmo' ? 'Thinking…' : 'Your move.'}
            </span>
          </span>
        </button>
      </div>
      <div className="board chess-live" aria-label="Playable London System position">
        {board.flatMap((row, r) =>
          row.map((square, c) => {
            const name = 'abcdefgh'[c] + (8 - r);
            const isTarget = legalTargets.includes(name);
            const isSelected = selected === name;
            const isLast = lastMove?.from === name || lastMove?.to === name;
            const isCheckSquare = square && square.type === 'k' && inCheck && square.color === turn;
            const glyph = square
              ? FEN_TO_GLYPH[square.color === 'w' ? square.type.toUpperCase() : square.type]
              : '';
            return (
              <button
                key={name}
                className={`sq ${(r + c) % 2 === 0 ? 'sq-light' : 'sq-dark'}${isSelected ? ' is-sel' : ''}${
                  isTarget ? ' is-hint' : ''
                }${isLast ? ' is-last' : ''}${isCheckSquare ? ' is-check' : ''}`}
                onClick={() => onSquare(name)}
                aria-label={`${name}${square ? ` ${square.color === 'w' ? 'white' : 'black'} ${square.type}` : ', empty'}`}
              >
                {glyph && <span className={square!.color === 'w' ? 'white-piece' : 'black-piece'}>{glyph}</span>}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
