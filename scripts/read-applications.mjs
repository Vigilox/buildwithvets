#!/usr/bin/env node
// Decrypts program applications for staff review. Nothing is written to disk.
//
//   wrangler d1 execute DB --remote --env production --json \
//     --command "SELECT * FROM applications WHERE status = 'new' ORDER BY created_at" \
//     | DATA_KEY=<the key> node scripts/read-applications.mjs
//
// Run it only on a trusted machine: the output contains young people's names and contact details.
const key = process.env.DATA_KEY;
if (!key) { console.error('Set DATA_KEY to the same value as the Worker secret.'); process.exit(1); }

let input = '';
for await (const chunk of process.stdin) input += chunk;
const parsed = JSON.parse(input);
const rows = Array.isArray(parsed) ? parsed.flatMap((r) => r.results ?? []) : parsed.results ?? [];

const raw = Buffer.from(key.trim(), 'base64');
const cryptoKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);

for (const row of rows) {
  const { details_enc, ...rest } = row;
  let details;
  if (details_enc.startsWith('dev.')) details = JSON.parse(details_enc.slice(4));
  else {
    const [, iv, ct] = details_enc.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64') }, cryptoKey, Buffer.from(ct, 'base64'));
    details = JSON.parse(new TextDecoder().decode(pt));
  }
  console.log(JSON.stringify({ ...rest, received: new Date(row.created_at * 1000).toISOString(), interests: JSON.parse(row.interests), details }, null, 2));
}
console.error(`${rows.length} application(s)`);
