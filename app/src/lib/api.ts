import type { FreeBook, Job, Openings } from './types';
import { find, parse, text } from './html';

const SERVER = 'https://zlndifxflsisksppjnso.supabase.co/functions/v1/';
export const SITE = 'https://internsignal.com';
/** Made-up data, no network: EXPO_PUBLIC_DEMO=1. The live server only answers browsers on internsignal.com, so the web preview needs it. */
const demo = process.env.EXPO_PUBLIC_DEMO === '1' ? (require('./demo') as typeof import('./demo')) : null;

export class ApiError extends Error {
  signin: boolean;
  constructor(message: string, signin = false) { super(message); this.signin = signin; }
}
const SLOW = ['resume', 'message', 'start', 'connect', 'say', 'end']; // the AI reads or writes something first
const OFFLINE = "We couldn't reach InternSignal. Check your connection and try again.";

async function get(url: string, init: RequestInit, ms: number): Promise<Response> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { return await fetch(url, { ...init, signal: stop.signal }); } catch { throw new ApiError(OFFLINE); } finally { clearTimeout(timer); }
}

export async function call<T>(body: Record<string, unknown> & { action: string }, session = '', fn: 'match' | 'practice' = 'match'): Promise<T> {
  if (demo) return (await demo.demoApi(body, fn)) as T;
  const r = await get(SERVER + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(session ? { 'x-session': session } : {}) }, body: JSON.stringify(body) }, SLOW.includes(body.action) ? 90000 : 30000);
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new ApiError(d?.error || 'Something went wrong. Try again in a minute.', r.status === 401 && d?.signin === true);
  return d as T;
}

/** Every open role, newest first. The same public list the homepage shows. */
export async function openRoles(): Promise<Openings> {
  if (demo) return demo.demoOpenings;
  const r = await get(`${SITE}/jobs.json`, {}, 30000);
  if (!r.ok) throw new ApiError(OFFLINE);
  const d = await r.json().catch(() => null);
  if (!Array.isArray(d?.jobs)) throw new ApiError(OFFLINE);
  const jobs = (d.jobs as Job[])
    .map(({ id, title, company, location, url, fields, first_seen }) => ({ id, title, company, location: location || '', url, fields: fields || [], first_seen: String(first_seen).replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z') }))
    .sort((a, b) => b.first_seen.localeCompare(a.first_seen));
  return { jobs, tracked: Number(d.tracked) || 0, updated: String(d.updated ?? '').replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z') };
}

/** The free chapter, read from the website's own page, so an edit there shows up here. */
export async function freeBook(): Promise<FreeBook> {
  let page: string;
  if (demo) page = demo.demoBookPage;
  else { const r = await get(`${SITE}/playbook/`, {}, 30000); if (!r.ok) throw new ApiError(OFFLINE); page = await r.text(); }
  const html = page.match(/<article>([\s\S]*?)<\/article>/)?.[1], rest = page.match(/id="rest"[\s\S]*?<ul>([\s\S]*?)<\/ul>/)?.[1] ?? '';
  if (!html) throw new ApiError(OFFLINE);
  const others = parse(rest).flatMap((li) => { const b = find(li, 'b'), em = find(li, 'em'); return b ? [{ title: text(b), line: em ? text(em) : '' }] : []; });
  return { html, others };
}
