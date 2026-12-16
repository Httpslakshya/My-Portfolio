import { createContext, useContext } from 'react';
import type { Project } from '../data/portfolio';

/** Shared UI actions so any section can open the terminal, 3D room, or a case study. */
export interface UIActions {
  openTerminal: (command?: string) => void;
  openCase: (project: Project) => void;
  closeCase: () => void;
  caseProject: Project | null;
  openRoom: () => void;
  closeRoom: () => void;
  roomOpen: boolean;
}

export const UIContext = createContext<UIActions>({
  openTerminal: () => {},
  openCase: () => {},
  closeCase: () => {},
  caseProject: null,
  openRoom: () => {},
  closeRoom: () => {},
  roomOpen: false,
});

export const useUI = () => useContext(UIContext);
