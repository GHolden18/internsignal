import type { Job } from './types';

const MATCH = 'https://zlndifxflsisksppjnso.supabase.co/functions/v1/match';
export const SITE = 'https://internsignal.com';
/** Made-up data, no network: EXPO_PUBLIC_DEMO=1. The live server only answers browsers on internsignal.com, so the web preview needs it. */
const demo = process.env.EXPO_PUBLIC_DEMO === '1' ? (require('./demo') as typeof import('./demo')) : null;

export class ApiError extends Error {
  signin: boolean;
  constructor(message: string, signin = false) { super(message); this.signin = signin; }
}
const OFFLINE = "We couldn't reach InternSignal. Check your connection and try again.";

async function get(url: string, init: RequestInit, ms: number): Promise<Response> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { return await fetch(url, { ...init, signal: stop.signal }); } catch { throw new ApiError(OFFLINE); } finally { clearTimeout(timer); }
}

export async function call<T>(body: Record<string, unknown> & { action: string }, session = ''): Promise<T> {
  if (demo) return (await demo.demoApi(body)) as T;
  const r = await get(MATCH, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(session ? { 'x-session': session } : {}) }, body: JSON.stringify(body) }, body.action === 'resume' ? 90000 : 30000); // reading a résumé takes 10 to 20 seconds
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new ApiError(d?.error || 'Something went wrong. Try again in a minute.', r.status === 401 && d?.signin === true);
  return d as T;
}

/** Every open role, newest first. The same public list the homepage shows. */
export async function openRoles(): Promise<Job[]> {
  if (demo) return demo.demoJobs;
  const r = await get(`${SITE}/jobs.json`, {}, 30000);
  if (!r.ok) throw new ApiError(OFFLINE);
  const d = await r.json().catch(() => null);
  if (!Array.isArray(d?.jobs)) throw new ApiError(OFFLINE);
  return (d.jobs as Job[])
    .map(({ id, title, company, location, url, fields, first_seen }) => ({ id, title, company, location: location || '', url, fields: fields || [], first_seen }))
    .sort((a, b) => b.first_seen.localeCompare(a.first_seen));
}
