import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, call } from './api';
import { keep } from './session';
import type { Mark, Me, Message, Profile, Reason, Skills } from './types';

type Settings = { ping: boolean; matches_only: boolean };
type Store = {
  /** starting = reading the keychain; out = signed out; in = signed in (me can still be loading) */
  phase: 'starting' | 'out' | 'in';
  me: Me | null;
  error: string;
  api: <T>(body: Record<string, unknown> & { action: string }, fn?: 'match' | 'practice') => Promise<T>;
  /** The Skills tab. null = this account doesn't have it, so the tab isn't there (the server decides, as on the website). */
  skills: Skills | null;
  setSkills: (s: Skills) => void;
  loadSkills: () => Promise<void>;
  /** Their edits to a message, by match id. Kept until they ask for new ones. */
  drafts: Record<string, Partial<Message>>;
  edit: (id: string, part: Partial<Message>) => void;
  write: (id: string, again: boolean) => Promise<void>;
  signIn: (session: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** After the account is gone from the server. */
  forget: () => Promise<void>;
  refresh: () => Promise<void>;
  mark: (id: string, mark: Mark | null, reason: Reason | null) => Promise<void>;
  setMin: (n: number) => Promise<void>;
  save: (profile: Profile, s: Settings) => Promise<void>;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;
const KEY = 'internsignal.session';

export function StoreProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Store['phase']>('starting');
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [skills, put] = useState<Skills | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Partial<Message>>>({});
  const session = useRef('');
  const edits = useRef(0); // goes up with every change made here, so an older answer from the server can't undo it
  const saving = useRef(0);

  const forget = useCallback(async () => {
    session.current = ''; setMe(null); setError(''); put(null); setDrafts({}); setPhase('out');
    await keep.drop(KEY);
  }, []);

  const api = useCallback(async <T,>(body: Record<string, unknown> & { action: string }, fn: 'match' | 'practice' = 'match') => {
    const mine = session.current;
    try { return await call<T>(body, mine, fn); } catch (e) {
      if (e instanceof ApiError && e.signin && session.current === mine) await forget();
      throw e;
    }
  }, [forget]);

  const refresh = useCallback(async () => {
    const mine = session.current, at = edits.current;
    if (!mine) return;
    try {
      const d = await api<Me>({ action: 'me' });
      if (session.current !== mine || edits.current !== at || saving.current) return;
      setMe(d); setError('');
    } catch (e) { if (session.current === mine) setError((e as Error).message); }
  }, [api]);

  const setSkills = useCallback((s: Skills) => put(s.show ? s : null), []);
  const loadSkills = useCallback(async () => {
    const mine = session.current;
    if (mine) try { const d = await api<Skills>({ action: 'home' }, 'practice'); if (session.current === mine) setSkills(d); } catch { /* the rest of the app works without it */ }
  }, [api, setSkills]);
  useEffect(() => { if (phase === 'in') loadSkills(); }, [phase, loadSkills]);

  useEffect(() => { keep.get(KEY).then((s) => {
    if (!s) return setPhase('out');
    session.current = s; setPhase('in'); refresh();
  }); }, [refresh]);

  // Look again when the app comes back to the front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  // While the server is matching, ask every few seconds.
  const working = !!me?.working;
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => { if (AppState.currentState !== 'background') refresh(); }, 4000);
    return () => clearInterval(t);
  }, [working, refresh]);

  /** Show a change at once, send it, and put it back if the server says no. */
  const change = useCallback(async (body: Record<string, unknown> & { action: string }, next: (m: Me) => Me, back: (m: Me) => Me) => {
    edits.current++; saving.current++;
    setMe((m) => m && next(m));
    try { await api(body); } catch (e) { setMe((m) => m && back(m)); throw e; } finally { saving.current--; }
  }, [api]);

  const value = useMemo<Store>(() => ({
    phase, me, error, api, refresh, forget, skills, setSkills, loadSkills, drafts,
    edit: (id, part) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...part } })),
    write: async (id, again) => {
      const { message } = await api<{ message: Message }>({ action: 'message', job_id: id, again });
      edits.current++;
      setDrafts(({ [id]: _, ...rest }) => rest);
      setMe((m) => m && { ...m, matches: m.matches.map((x) => (x.id === id ? { ...x, message } : x)) });
    },
    signIn: async (s) => { session.current = s; await keep.set(KEY, s); setError(''); setPhase('in'); await refresh(); },
    signOut: async () => { await api({ action: 'signout' }).catch(() => {}); await forget(); },
    mark: (id, mark, reason) => {
      const old = me?.matches.find((m) => m.id === id);
      const put = (mk: Mark | null, why: Reason | null) => (m: Me) => ({ ...m, matches: m.matches.map((x) => (x.id === id ? { ...x, mark: mk, reason: why } : x)) });
      return change({ action: 'mark', job_id: id, mark, reason }, put(mark, reason), put(old?.mark ?? null, old?.reason ?? null));
    },
    setMin: (n) => { const old = me?.min_score ?? 80; return change({ action: 'alerts', min_score: n }, (m) => ({ ...m, min_score: n }), (m) => ({ ...m, min_score: old })); },
    save: async (profile, s) => {
      edits.current++; saving.current++;
      try {
        const d = await api<{ working: boolean }>({ action: 'save', profile, ...s });
        setMe((m) => m && { ...m, profile, ...s, ready: true, working: d.working });
      } finally { saving.current--; }
      refresh();
    },
  }), [phase, me, error, api, refresh, forget, change, skills, setSkills, loadSkills, drafts]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
