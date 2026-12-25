import { createContext, useContext } from 'react';

export type Tab = 'matches' | 'roles' | 'skills' | 'book' | 'profile' | 'account';
/** Where to land: a playbook chapter, a role to practice for, a line for the résumé. `n` makes each trip new. */
export type Trip = { n: number; chapter?: string; job?: string; add?: { title: string; line: string } };
export const Nav = createContext<{
  go: (t: Tab, trip?: Omit<Trip, 'n'>) => void;
  /** Runs the job once they've agreed to share with the AI (Apple 5.1.2(i)). Voice has its own yes, because it goes to another company. */
  agreed: (run: () => void, voice?: boolean) => void;
  /** A spoken session is on: hide the tabs. */
  setCalling: (on: boolean) => void;
}>({ go: () => {}, agreed: () => {}, setCalling: () => {} });
export const useNav = () => useContext(Nav);
