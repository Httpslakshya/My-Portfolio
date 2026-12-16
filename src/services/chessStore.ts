import { Chess } from 'chess.js';
import { londonFen } from '../data/portfolio';
import { achievements } from './achievements';

export const FEN_TO_GLYPH: Record<string, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
};

const PIECE_VALUES: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function evaluate(game: Chess): number {
  let score = 0;
  for (const row of game.board()) {
    for (const square of row) {
      if (!square) continue;
      const file = square.square.charCodeAt(0) - 97;
      const rank = Number(square.square[1]) - 1;
      const centre = 3.5 - Math.abs(file - 3.5) + (3.5 - Math.abs(rank - 3.5));
      const bonus = centre * (square.type === 'n' ? 4 : square.type === 'p' ? 2 : 1);
      score += (square.color === 'w' ? 1 : -1) * (PIECE_VALUES[square.type] + bonus);
    }
  }
  return score;
}

function search(game: Chess, depth: number, alpha: number, beta: number): number {
  if (game.isGameOver()) {
    if (game.isCheckmate()) return -100000 - depth;
    return 0;
  }
  if (depth === 0) return (game.turn() === 'w' ? 1 : -1) * evaluate(game);
  let best = -Infinity;
  for (const move of game.moves()) {
    game.move(move);
    const score = -search(game, depth - 1, -beta, -alpha);
    game.undo();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

async function bestMoveAsync(game: Chess): Promise<string | null> {
  const moves = game.moves();
  if (!moves.length) return null;
  let best = -Infinity;
  let pick = moves[0];
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    game.move(move);
    const score = -search(game, 2, -Infinity, Infinity) + Math.random() * 10;
    game.undo();
    if (score > best) {
      best = score;
      pick = move;
    }
    if (i % 3 === 2) await new Promise((resolve) => window.setTimeout(resolve, 0));
  }
  return pick;
}

export interface ChessMoveRecord {
  from: string;
  to: string;
  color: 'w' | 'b';
  captured?: string;
  inCheck: boolean;
  gameOver?: 'w_win' | 'b_win' | 'draw';
}

export interface ChessSnapshot {
  fen: string;
  mode: 'london' | 'standard';
  lastMove: { from: string; to: string } | null;
  lastEvent: ChessMoveRecord | null;
  captured: { w: string[]; b: string[] };
  status: { text: string; tone: 'you' | 'cosmo' | 'end' };
  turn: 'w' | 'b';
  inCheck: boolean;
  isGameOver: boolean;
  revision: number;
  userMoves: number;
}

class SyncedChessStore {
  private game = new Chess(londonFen);
  private mode: 'london' | 'standard' = 'london';
  private lastMove: { from: string; to: string } | null = null;
  private lastEvent: ChessMoveRecord | null = null;
  private captured: { w: string[]; b: string[] } = { w: [], b: [] };
  private status: { text: string; tone: 'you' | 'cosmo' | 'end' } = {
    text: 'YOUR MOVE — WHITE TO PLAY',
    tone: 'you',
  };
  private revision = 0;
  private userMoves = 0;
  private generation = 0;
  private timerId: number | null = null;
  private listeners = new Set<() => void>();
  private snapshot: ChessSnapshot = this.buildSnapshot();

  private buildSnapshot(): ChessSnapshot {
    return {
      fen: this.game.fen(),
      mode: this.mode,
      lastMove: this.lastMove,
      lastEvent: this.lastEvent,
      captured: { w: [...this.captured.w], b: [...this.captured.b] },
      status: this.status,
      turn: this.game.turn(),
      inCheck: this.game.inCheck(),
      isGameOver: this.game.isGameOver(),
      revision: this.revision,
      userMoves: this.userMoves,
    };
  }

  private emit() {
    this.revision += 1;
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getSnapshot = () => this.snapshot;

  getBoard() {
    return this.game.board();
  }

  getPiece(square: string) {
    return this.game.get(square as never);
  }

  legalTargets(square: string): string[] {
    return this.game.moves({ square: square as never, verbose: true }).map((m) => m.to);
  }

  reset(nextMode: 'standard' | 'london' = 'standard') {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.generation += 1;
    this.mode = nextMode;
    this.game = new Chess(nextMode === 'london' ? londonFen : undefined);
    this.lastMove = null;
    this.lastEvent = null;
    this.captured = { w: [], b: [] };
    this.userMoves = 0;
    this.status = {
      text:
        nextMode === 'london'
          ? 'LONDON SYSTEM — WHITE TO PLAY'
          : 'NEW GAME — STANDARD START · WHITE TO PLAY',
      tone: 'you',
    };
    this.emit();
  }

  private settle(): boolean {
    if (!this.game.isGameOver()) return false;
    achievements.unlock('chess_duel');
    if (this.game.isCheckmate()) {
      const cosmoWon = this.game.turn() === 'w';
      this.status = {
        text: cosmoWon ? 'CHECKMATE — COSMO WINS' : 'CHECKMATE — YOU WIN',
        tone: 'end',
      };
      window.dispatchEvent(new CustomEvent('cosmo:react', { detail: cosmoWon ? 'subtle' : 'excited' }));
    } else {
      this.status = { text: 'DRAW — RESET TO RUN IT BACK', tone: 'end' };
    }
    this.emit();
    return true;
  }

  private cosmoReply() {
    const gen = this.generation;
    this.status = { text: 'COSMO IS THINKING…', tone: 'cosmo' };
    this.emit();

    this.timerId = window.setTimeout(async () => {
      const pick = await bestMoveAsync(this.game);
      if (gen !== this.generation) return;
      if (pick) {
        const move = this.game.move(pick);
        this.lastMove = { from: move.from, to: move.to };
        if (move.captured) {
          this.captured.b = [...this.captured.b, FEN_TO_GLYPH[move.captured.toUpperCase()]];
        }
        const gameOver = this.game.isGameOver()
          ? this.game.isCheckmate()
            ? 'b_win'
            : 'draw'
          : undefined;
        this.lastEvent = {
          from: move.from,
          to: move.to,
          color: 'b',
          captured: move.captured,
          inCheck: this.game.inCheck(),
          gameOver,
        };
        if (this.game.inCheck()) window.dispatchEvent(new CustomEvent('cosmo:react', { detail: 'check' }));
        else if (move.captured) window.dispatchEvent(new CustomEvent('cosmo:react', { detail: 'capture' }));
      }
      if (this.settle()) return;
      this.status = {
        text: this.game.inCheck() ? 'YOUR MOVE — YOU ARE IN CHECK' : 'YOUR MOVE — WHITE TO PLAY',
        tone: 'you',
      };
      this.emit();
    }, 320);
  }

  playUserMove(from: string, to: string): boolean {
    if (this.game.isGameOver() || this.game.turn() !== 'w') return false;
    try {
      const move = this.game.move({ from, to, promotion: 'q' });
      this.userMoves += 1;
      if (this.userMoves >= 3) achievements.unlock('chess_duel');

      this.lastMove = { from: move.from, to: move.to };
      if (move.captured) {
        this.captured.w = [...this.captured.w, FEN_TO_GLYPH[move.captured]];
      }
      const gameOver = this.game.isGameOver()
        ? this.game.isCheckmate()
          ? 'w_win'
          : 'draw'
        : undefined;
      this.lastEvent = {
        from: move.from,
        to: move.to,
        color: 'w',
        captured: move.captured,
        inCheck: this.game.inCheck(),
        gameOver,
      };
      if (move.captured) window.dispatchEvent(new CustomEvent('cosmo:react', { detail: 'capture' }));
      if (this.settle()) return true;
      this.cosmoReply();
      return true;
    } catch {
      return false;
    }
  }
}

export const chessStore = new SyncedChessStore();
