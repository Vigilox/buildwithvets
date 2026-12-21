// Hand-off to the CRM. Records are queued in crm_outbox in the same database batch that stores
// them, then delivered here. A failed delivery stays queued and is retried by the scheduled run.
import type { Env } from '../index';

const MAX_ATTEMPTS = 12; // at one try per 15 minutes this is about three hours before a row is marked failed

export function outboxInsert(db: D1Database, entity: string, entityId: string, payload: unknown, now: number) {
  return db
    .prepare('INSERT INTO crm_outbox (id, created_at, entity, entity_id, payload) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), now, entity, entityId, JSON.stringify(payload));
}

export async function flushOutbox(env: Env, limit = 25): Promise<{ sent: number; failed: number; skipped: boolean }> {
  // Until the CRM endpoint is configured, rows simply wait. Nothing is dropped and no attempt is spent.
  if (!env.CRM_WEBHOOK_URL) return { sent: 0, failed: 0, skipped: true };
  const { results } = await env.DB.prepare(
    "SELECT id, entity, entity_id, payload, attempts FROM crm_outbox WHERE status = 'pending' ORDER BY created_at LIMIT ?",
  )
    .bind(limit)
    .all<{ id: string; entity: string; entity_id: string; payload: string; attempts: number }>();

  let sent = 0;
  let failed = 0;
  for (const row of results) {
    const now = Math.floor(Date.now() / 1000);
    let error = '';
    try {
      const res = await fetch(env.CRM_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Lets the receiving side ignore a repeat if a retry lands twice.
          'idempotency-key': row.id,
          ...(env.CRM_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.CRM_WEBHOOK_TOKEN}` } : {}),
        },
        body: JSON.stringify({ entity: row.entity, id: row.entity_id, ...JSON.parse(row.payload) }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) error = `HTTP ${res.status}`;
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    if (!error) {
      await env.DB.prepare("UPDATE crm_outbox SET status = 'sent', sent_at = ?, attempts = attempts + 1, last_error = NULL WHERE id = ?")
        .bind(now, row.id)
        .run();
      sent++;
    } else {
      const status = row.attempts + 1 >= MAX_ATTEMPTS ? 'failed' : 'pending';
      await env.DB.prepare('UPDATE crm_outbox SET status = ?, attempts = attempts + 1, last_error = ? WHERE id = ?')
        .bind(status, error.slice(0, 300), row.id)
        .run();
      failed++;
    }
  }
  return { sent, failed, skipped: false };
}
