# Build With Vets

The custom-built platform for buildwithvets.org: static pages, three capture forms, a database and a CRM hand-off. It replaces the legacy WordPress site.

The plan, deliverables and open decisions are in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

## Layout

- `src/`: pages and the shared layout (Astro, built to plain HTML)
- `public/`: styles, scripts, images and clips, `llms.txt`, `robots.txt`, security headers
- `shared/site.ts`: trade list and form options used by both the pages and the API
- `worker/`: the API behind `/api/*` (Cloudflare Worker)
- `migrations/`: database schema (Cloudflare D1)
- `tests/`: unit tests
- `scripts/read-applications.mjs`: decrypts program applications for staff

## Run it

```bash
npm install
```

```bash
printf 'DATA_KEY=%s\nIP_SALT=local\n' "$(openssl rand -base64 32)" > .dev.vars
```

```bash
npm run db:migrate:local
```

```bash
npm run preview
```

Then open http://localhost:8787. `npm run dev` serves the pages alone with live reload, without the API.

## Check it

```bash
npm test
```

```bash
npm run typecheck
```

## Deploy

1. `wrangler d1 create buildwithvets`, then put the printed id in `wrangler.jsonc`.
2. Set the secrets listed at the bottom of `wrangler.jsonc` with `wrangler secret put <NAME> --env production`. `DATA_KEY` is required: without it the API will not store applications. Keep a copy somewhere safe, because applications cannot be read without it.
3. `npm run db:migrate:remote -- --env production`
4. `npm run deploy -- --env production`

## Design

The client chose the Split Screen concept with the Story Cards image transition. `public/css/site.css` and `public/js/site.js` are that design; `public/css/pages.css` extends it to the inner pages and forms. With reduced motion on, nothing autoplays.

## Before launch

- Portraits and clips are AI-generated stand-ins. Replace the files in `public/assets/` under the same names once real veterans are filmed, then remove the note under the cards and the last sentence of the footer disclaimer.
- The securities notice in `src/components/RaiseNotice.astro` was copied word for word from the previous site. Do not edit it without counsel.
- See "Decisions needed" in the plan.
