// Abuse checks that run before a submission is looked at: same-origin, bot traps, Turnstile, rate limit.
import type { Env } from '../index';
import { sha256Hex } from './crypto';
import type { Input } from './validate';

const WINDOW_SECONDS = 600;
const MAX_PER_WINDOW = 5;

export type GuardResult = { ok: true } | { ok: false; status: number; message: string; silent?: boolean };

export async function readInput(req: Request): Promise<Input | null> {
  const type = req.headers.get('content-type') ?? '';
  try {
    if (type.includes('application/json')) {
      const body = await req.json();
      return body && typeof body === 'object' && !Array.isArray(body) ? (body as Input) : null;
    }
    if (type.includes('form')) {
      const form = await req.formData();
      const out: Input = {};
      for (const key of new Set(form.keys())) {
        const vals = form.getAll(key).filter((v): v is string => typeof v === 'string');
        out[key] = vals.length > 1 ? vals : vals[0];
      }
      return out;
    }
  } catch {
    /* malformed body */
  }
  return null;
}

export async function guard(req: Request, env: Env, route: string, input: Input): Promise<GuardResult> {
  // Browsers send Origin on every cross-site POST; a mismatch means another site is posting here.
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) {
    return { ok: false, status: 403, message: 'This form can only be sent from our own site.' };
  }

  // Honeypot: a field people never see. Bots that fill it get a normal-looking success and nothing is stored.
  if (typeof input.website === 'string' && input.website.trim() !== '') {
    return { ok: false, status: 200, message: '', silent: true };
  }
  // The page stamps the time it loaded. Anything sent within two seconds was not typed by a person.
  const loaded = Number(input.t);
  if (Number.isFinite(loaded) && loaded > 0 && Date.now() - loaded < 2000) {
    return { ok: false, status: 200, message: '', silent: true };
  }

  if (env.TURNSTILE_SECRET) {
    const token = typeof input['cf-turnstile-response'] === 'string' ? input['cf-turnstile-response'] : '';
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', token);
    const ip = req.headers.get('cf-connecting-ip');
    if (ip) body.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const out = (await res.json().catch(() => ({}))) as { success?: boolean };
    if (!out.success) return { ok: false, status: 400, message: 'We could not confirm you are a person. Reload the page and try again.' };
  }

  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const hash = await sha256Hex(`${env.IP_SALT ?? 'dev-salt'}:${ip}`);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT COUNT(*) AS c FROM rate_log WHERE ip_hash = ? AND route = ? AND created_at > ?')
    .bind(hash, route, now - WINDOW_SECONDS)
    .first<{ c: number }>();
  if ((row?.c ?? 0) >= MAX_PER_WINDOW) {
    return { ok: false, status: 429, message: 'That is a lot of messages in a short time. Please wait ten minutes and try again.' };
  }
  await env.DB.prepare('INSERT INTO rate_log (ip_hash, route, created_at) VALUES (?, ?, ?)').bind(hash, route, now).run();
  return { ok: true };
}
