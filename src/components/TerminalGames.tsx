import { useEffect, useRef, useState } from 'react';

const GRID_W = 20;
const GRID_H = 12;

type Pt = { x: number; y: number };

function randomFood(snake: Pt[]): Pt {
  while (true) {
    const p = {
      x: Math.floor(Math.random() * GRID_W),
      y: Math.floor(Math.random() * GRID_H),
    };
    if (!snake.some((s) => s.x === p.x && s.y === p.y)) return p;
  }
}

export function TerminalSnakeGame({ onExit }: { onExit: (score: number) => void }) {
  const [snake, setSnake] = useState<Pt[]>([
    { x: 10, y: 6 },
    { x: 9, y: 6 },
    { x: 8, y: 6 },
  ]);
  const [food, setFood] = useState<Pt>({ x: 14, y: 6 });
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);

  const dirRef = useRef<Pt>({ x: 1, y: 0 });
  const snakeRef = useRef(snake);
  const foodRef = useRef(food);
  const scoreRef = useRef(score);

  snakeRef.current = snake;
  foodRef.current = food;
  scoreRef.current = score;

  const setDir = (nx: number, ny: number) => {
    const cur = dirRef.current;
    if (cur.x === -nx && cur.y === -ny) return;
    dirRef.current = { x: nx, y: ny };
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setDir(0, -1);
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        e.preventDefault();
        setDir(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setDir(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDir(1, 0);
      } else if (e.key.toLowerCase() === 'q' || e.key === 'Escape') {
        e.preventDefault();
        onExit(scoreRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  useEffect(() => {
    if (dead) return;
    const id = window.setInterval(() => {
      const cur = snakeRef.current;
      const head = cur[0];
      const next = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };
      const hitWall = next.x < 0 || next.x >= GRID_W || next.y < 0 || next.y >= GRID_H;
      const hitSelf = cur.some((s) => s.x === next.x && s.y === next.y);
      if (hitWall || hitSelf) {
        setDead(true);
        return;
      }
      const ate = next.x === foodRef.current.x && next.y === foodRef.current.y;
      const nextSnake = ate ? [next, ...cur] : [next, ...cur.slice(0, -1)];
      setSnake(nextSnake);
      if (ate) {
        setScore((s) => s + 10);
        setFood(randomFood(nextSnake));
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [dead]);

  const restart = () => {
    const init = [
      { x: 10, y: 6 },
      { x: 9, y: 6 },
      { x: 8, y: 6 },
    ];
    dirRef.current = { x: 1, y: 0 };
    setSnake(init);
    setFood(randomFood(init));
    setScore(0);
    setDead(false);
  };

  const rows: string[] = [];
  rows.push('┌' + '─'.repeat(GRID_W) + '┐');
  for (let y = 0; y < GRID_H; y++) {
    let line = '│';
    for (let x = 0; x < GRID_W; x++) {
      const head = snake[0].x === x && snake[0].y === y;
      const body = !head && snake.some((s) => s.x === x && s.y === y);
      const isFood = food.x === x && food.y === y;
      line += head ? '@' : body ? '#' : isFood ? 'λ' : ' ';
    }
    line += '│';
    rows.push(line);
  }
  rows.push('└' + '─'.repeat(GRID_W) + '┘');

  return (
    <div className="t-minigame" onClick={(e) => e.stopPropagation()}>
      <div className="t-minigame-head">
        <span>ASCII SNAKE // COLLECT λ TOKENS</span>
        <b>SCORE: {score}</b>
      </div>
      <pre className="t-snake-grid">{rows.join('\n')}</pre>
      <div className="t-minigame-foot">
        <div className="t-dpad" aria-label="Snake controls">
          <button type="button" onClick={() => setDir(-1, 0)} aria-label="Left">
            ◀
          </button>
          <button type="button" onClick={() => setDir(0, -1)} aria-label="Up">
            ▲
          </button>
          <button type="button" onClick={() => setDir(0, 1)} aria-label="Down">
            ▼
          </button>
          <button type="button" onClick={() => setDir(1, 0)} aria-label="Right">
            ▶
          </button>
        </div>
        <div className="t-minigame-actions">
          {dead && (
            <button type="button" className="is-accent" onClick={restart}>
              Retry
            </button>
          )}
          <button type="button" onClick={() => onExit(score)}>
            Quit (Q)
          </button>
        </div>
      </div>
    </div>
  );
}

const TYPING_WORDS = [
  'python',
  'fastapi',
  'langgraph',
  'qdrant',
  'consensus',
  'guardrail',
  'pytorch',
  'asyncio',
  'retrieval',
  'vector',
];

export function TerminalTypingGame({ onExit }: { onExit: (summary: string) => void }) {
  const target = TYPING_WORDS.slice(0, 7).join(' ');
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const done = finishedAt !== null;
  const elapsedMin = Math.max(0.02, ((finishedAt ?? Date.now()) - (startedAt ?? Date.now())) / 60000);
  let correctChars = 0;
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] === target[i]) correctChars += 1;
  }
  const wpm = startedAt ? Math.round(correctChars / 5 / elapsedMin) : 0;
  const accuracy = typed.length ? Math.round((correctChars / typed.length) * 100) : 100;

  const onChange = (val: string) => {
    if (done) return;
    if (!startedAt && val.length > 0) setStartedAt(Date.now());
    setTyped(val);
    if (val.length >= target.length) {
      setFinishedAt(Date.now());
    }
  };

  return (
    <div className="t-minigame" onClick={(e) => e.stopPropagation()}>
      <div className="t-minigame-head">
        <span>STACK TYPING TEST // LAKSHYA.OS</span>
        <b>
          {wpm} WPM · {accuracy}% ACC
        </b>
      </div>
      <div className="t-typing-target" aria-label="Target text to type">
        {target.split('').map((ch, idx) => {
          const cls =
            idx >= typed.length ? 'is-pending' : typed[idx] === ch ? 'is-ok' : 'is-err';
          return (
            <span key={idx} className={cls}>
              {ch}
            </span>
          );
        })}
      </div>
      <input
        ref={inputRef}
        className="t-typing-input"
        value={typed}
        onChange={(e) => onChange(e.target.value)}
        placeholder={done ? 'Run complete!' : 'Start typing the stack string above…'}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
      />
      <div className="t-minigame-foot">
        <span className="t-typing-status">
          {done ? `Finished: ${wpm} WPM (${accuracy}% accuracy)` : 'Type exact characters — stops automatically'}
        </span>
        <div className="t-minigame-actions">
          <button
            type="button"
            onClick={() => onExit(done ? `${wpm} WPM · ${accuracy}% accuracy` : 'cancelled')}
          >
            Back to Shell
          </button>
        </div>
      </div>
    </div>
  );
}
