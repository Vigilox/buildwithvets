// Build With Vets API. The pages are static files; this Worker only answers /api/*.
// There is no admin screen and no login here: staff work from the CRM and the database.
import { encryptJson } from './lib/crypto';
import { guard, readInput } from './lib/guard';
import { flushOutbox, outboxInsert } from './lib/outbox';
import { type Errors, validateApplication, validateInquiry, validateSubscription } from './lib/validate';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT?: string;
  DATA_KEY?: string;
  IP_SALT?: string;
  TURNSTILE_SECRET?: string;
  CRM_WEBHOOK_URL?: string;
  CRM_WEBHOOK_TOKEN?: string;
}

const now = () => Math.floor(Date.now() / 1000);
const wantsJson = (req: Request) => (req.headers.get('accept') ?? '').includes('application/json');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const baseHeaders = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };

function page(status: number, title: string, bodyHtml: string): Response {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · Build With Vets</title><link rel="stylesheet" href="/css/site.css"><link rel="stylesheet" href="/css/pages.css"><main class="page"><div class="wrap narrow"><h1 class="h2">${esc(title)}</h1>${bodyHtml}<p><a class="btn" href="/">Back to the site</a></p></div></main></html>`;
  return new Response(html, { status, headers: { ...baseHeaders, 'content-type': 'text/html; charset=utf-8' } });
}

/** Answers script callers with JSON and plain form posts (no JavaScript) with a page or redirect. */
function ok(req: Request, thanks: string): Response {
  if (wantsJson(req)) return Response.json({ ok: true }, { headers: baseHeaders });
  return new Response(null, { status: 303, headers: { ...baseHeaders, location: `/thanks/?for=${thanks}` } });
}
function fail(req: Request, status: number, message: string, errors: Errors = {}): Response {
  if (wantsJson(req)) return Response.json({ ok: false, message, errors }, { status, headers: baseHeaders });
  const items = Object.values(errors).map((m) => `<li>${esc(m)}</li>`).join('');
  return page(status, 'That did not go through', `<p>${esc(message)}</p>${items ? `<ul>${items}</ul>` : ''}<p>Use your browser's back button to fix it. What you typed is still there.</p>`);
}

type Handler = (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

/** Shared front half of every form endpoint: parse, run the abuse checks, then hand over the input. */
function form(route: string, thanks: string, store: (input: NonNullable<Awaited<ReturnType<typeof readInput>>>, req: Request, env: Env, ctx: ExecutionContext) => Promise<Response | null>): Handler {
  return async (req, env, ctx) => {
    const input = await readInput(req);
    if (!input) return fail(req, 400, 'We could not read that form. Please try again.');
    const g = await guard(req, env, route, input);
    if (!g.ok) return g.silent ? ok(req, thanks) : fail(req, g.status, g.message);
    return (await store(input, req, env, ctx)) ?? ok(req, thanks);
  };
}

const inquiries = form('inquiries', 'inquiry', async (input, req, env, ctx) => {
  const v = validateInquiry(input);
  if (!v.ok) return fail(req, 422, 'Please check the highlighted fields.', v.errors);
  const d = v.data;
  const id = crypto.randomUUID();
  const t = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO inquiries (id, created_at, kind, name, email, phone, organization, message, source_page) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, t, d.kind, d.name, d.email, d.phone || null, d.organization || null, d.message, d.source_page || null),
    outboxInsert(env.DB, 'inquiry', id, { received_at: t, ...d }, t),
  ]);
  ctx.waitUntil(flushOutbox(env));
  return null;
});

const applications = form('applications', 'application', async (input, req, env, ctx) => {
  const v = validateApplication(input);
  if (!v.ok) return fail(req, 422, 'Please check the highlighted fields.', v.errors);
  const d = v.data;
  // Fail closed: a young person's details are never written to the live database unencrypted.
  if (!env.DATA_KEY && env.ENVIRONMENT === 'production') {
    console.error('DATA_KEY is not set; refusing to store an application');
    return fail(req, 503, 'Applications are not open on the site right now. Please contact us and we will take yours directly.');
  }
  const details = env.DATA_KEY ? await encryptJson(env.DATA_KEY, d.details) : `dev.${JSON.stringify(d.details)}`;
  const id = crypto.randomUUID();
  const t = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO applications (id, created_at, submitted_by, age_band, interests, details_enc, consent_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, t, d.submitted_by, d.age_band, JSON.stringify(d.interests), details, t),
    // The CRM is told an application arrived, not who it is from. Names and contact details stay here.
    outboxInsert(env.DB, 'application', id, { received_at: t, submitted_by: d.submitted_by, age_band: d.age_band, interests: d.interests }, t),
  ]);
  ctx.waitUntil(flushOutbox(env));
  return null;
});

const subscribe = form('subscribe', 'signup', async (input, req, env, ctx) => {
  const v = validateSubscription(input);
  if (!v.ok) return fail(req, 422, 'Please check the highlighted fields.', v.errors);
  const d = v.data;
  const t = now();
  const existing = await env.DB.prepare('SELECT id, audiences FROM subscribers WHERE email = ?').bind(d.email).first<{ id: string; audiences: string }>();
  // The reply is the same whether or not the address was already on the list.
  const audiences = [...new Set([...(existing ? (JSON.parse(existing.audiences) as string[]) : []), ...d.audiences])];
  const id = existing?.id ?? crypto.randomUUID();
  const extra = [d.first_name, d.last_name, d.phone, d.city, d.state, d.interest];
  const write = existing
    ? env.DB.prepare(
        "UPDATE subscribers SET audiences = ?, status = 'active', first_name = COALESCE(NULLIF(?, ''), first_name), last_name = COALESCE(NULLIF(?, ''), last_name), phone = COALESCE(NULLIF(?, ''), phone), city = COALESCE(NULLIF(?, ''), city), state = COALESCE(NULLIF(?, ''), state), interest = COALESCE(NULLIF(?, ''), interest), consent_at = ?, updated_at = ?, unsubscribed_at = NULL WHERE id = ?",
      ).bind(JSON.stringify(audiences), ...extra, t, t, id)
    : env.DB.prepare(
        'INSERT INTO subscribers (id, email, audiences, first_name, last_name, phone, city, state, interest, token, source_page, consent_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(id, d.email, JSON.stringify(audiences), ...extra.map((v) => v || null), crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''), d.source_page || null, t, t, t);
  await env.DB.batch([write, outboxInsert(env.DB, 'subscriber', id, { received_at: t, ...d, audiences, status: 'active' }, t)]);
  ctx.waitUntil(flushOutbox(env));
  return null;
});

/** One-click unsubscribe. GET shows a confirm button so mail scanners that follow links cannot unsubscribe anyone. */
const unsubscribe: Handler = async (req, env, ctx) => {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[a-f0-9]{64}$/.test(token)) return page(400, 'That link is not valid', '<p>The unsubscribe link is incomplete. Use the link from the most recent email we sent you.</p>');
  if (req.method === 'GET') {
    return page(200, 'Unsubscribe', `<p>Stop all email from Build With Vets to this address?</p><form method="post" action="/api/unsubscribe?token=${token}"><button class="btn" type="submit">Yes, unsubscribe me</button></form>`);
  }
  const t = now();
  const row = await env.DB.prepare("UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE token = ? RETURNING id, email")
    .bind(t, t, token)
    .first<{ id: string; email: string }>();
  if (row) {
    await outboxInsert(env.DB, 'subscriber', row.id, { received_at: t, email: row.email, status: 'unsubscribed' }, t).run();
    ctx.waitUntil(flushOutbox(env));
  }
  return page(200, 'You are unsubscribed', '<p>You will not get any more email from us. If that was a mistake, you can sign up again any time.</p>');
};

const routes: Record<string, Partial<Record<string, Handler>>> = {
  '/api/inquiries': { POST: inquiries },
  '/api/applications': { POST: applications },
  '/api/subscribe': { POST: subscribe },
  '/api/unsubscribe': { GET: unsubscribe, POST: unsubscribe },
  '/api/health': { GET: async () => Response.json({ ok: true }, { headers: baseHeaders }) },
};

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    if (!path.startsWith('/api')) return env.ASSETS.fetch(req);
    const route = routes[path];
    if (!route) return fail(req, 404, 'There is nothing at that address.');
    const handler = route[req.method];
    if (!handler) return new Response(null, { status: 405, headers: { ...baseHeaders, allow: Object.keys(route).join(', ') } });
    if (Number(req.headers.get('content-length') ?? 0) > 32_768) return fail(req, 413, 'That is more than the form can take.');
    try {
      return await handler(req, env, ctx);
    } catch (err) {
      // Log the failure, never the submission: request bodies can hold a young person's details.
      console.error(`${req.method} ${path} failed:`, err instanceof Error ? err.message : err);
      return fail(req, 500, 'Something went wrong on our side and your message was not saved. Please try again in a minute.');
    }
  },

  async scheduled(_event, env, ctx): Promise<void> {
    ctx.waitUntil(
      (async () => {
        const r = await flushOutbox(env, 50);
        if (r.failed) console.warn(`CRM hand-off: ${r.sent} sent, ${r.failed} failed`);
        await env.DB.prepare('DELETE FROM rate_log WHERE created_at < ?').bind(now() - 86_400).run();
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
