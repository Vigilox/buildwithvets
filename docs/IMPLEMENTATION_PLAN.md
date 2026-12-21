# Build With Vets: implementation plan

Source: Annex A to the Full Stack Development Agreement (Project One, buildwithvets.org), section 4 "Included in this Project". The Annex states that scope, fees and warranty are governed by the Agreement itself, which was not available when this plan was written. If the Agreement differs, the Agreement wins and this plan should be corrected.

## 1. Deliverables

| # | Annex A, section 4 | How it is met | Status |
|---|---|---|---|
| 1 | Custom application built for Build With Vets | Static pages (Astro) plus a small API (Cloudflare Worker). No plugins, no theme, no admin login. | Built |
| 2 | Its own dedicated source-code repository | `vigilox/buildwithvets` | Done |
| 3 | Legacy WordPress deployment retired | Redirect map from old URLs, DNS cutover, WordPress export archived, old host shut down | Not started. Needs the live site and hosting access |
| 4 | Existing content carried into the new structure | Pages and layout are in place with copy from the approved concept. Real copy, staff, photos and old URLs still to be brought over | Blocked: the live site could not be reached from the build environment |
| 5 | Custom contact and program inquiry forms | `/contact/` with six inquiry types, including training programs and building projects | Built and tested |
| 6 | Program application intake for participants | `/apply/` for young people, parents or guardians, and referring adults | Built and tested |
| 7 | Inquiry capture connected to the CRM | Every record is queued for the CRM in the same database write, delivered by webhook, retried every 15 minutes | Built and tested against a local receiver. Needs the real CRM endpoint |
| 8 | Built-in sign-up capture and newsletter groundwork | `/get-involved/` and the home page; subscriber list with audiences, consent time and unsubscribe links | Built and tested. Sending email is not part of this item |
| 9 | Database provisioned for the organization's data | Cloudflare D1, schema in `migrations/0001_init.sql` | Schema built, runs locally. Live database not created yet |
| 10 | Deployment and one custom domain configured | Cloudflare Workers with static assets; `buildwithvets.org` | Config written. Not deployed |
| 11 | One round of design and copy revisions | After the client reviews the preview | Pending client review |
| 12 | Sixty-day defect warranty after launch | Starts on launch day | Pending launch |

Promises made elsewhere in the Annex that the build also has to keep:

| Annex statement | How it is met |
|---|---|
| Pages served ready-made, fast on a weak signal | Every page is plain HTML built ahead of time. Forms work without JavaScript |
| Delivered from a global network | Cloudflare's edge network serves the pages and runs the API |
| No public administrative login | There is no admin screen. Staff work from the CRM and the database |
| Youth information handled properly | See section 3 |
| Content structured so AI assistants can read it | `llms.txt`, schema.org organization data on every page, `sitemap.xml`, semantic headings |
| Room to grow (cohorts, events, training portal) | Shared layout and data files; new pages and tables are added to the same foundation. The portal itself is not in Project One |

## 2. Architecture

```
Browser ──► Cloudflare edge ──► static pages (dist/)            every page
                         └────► Worker (worker/) for /api/*  ──► D1 database
                                                             └─► CRM webhook (queued, retried)
```

- `src/`: pages and layout. `shared/site.ts` holds the trade list and form options used by both the pages and the API.
- `worker/`: `/api/inquiries`, `/api/applications`, `/api/subscribe`, `/api/unsubscribe`, `/api/health`.
- `migrations/`: database schema. Tables: `inquiries`, `applications`, `subscribers`, `crm_outbox`, `rate_log`.
- `public/_headers`: security headers, including a content security policy.

## 3. How youth information is handled

- Application details (names, contact details, notes, guardian or referrer) are encrypted with AES-256-GCM before they are stored. The key is a Worker secret, never in the database or the repository. In production the API refuses to store an application if the key is missing.
- The CRM is told that an application arrived (who submitted it, age band, trade interests) and nothing that identifies the young person.
- The form asks for age, not date of birth, and asks people to leave out medical, legal and case details.
- Under 13: a parent or guardian must apply. Under 18: a parent or guardian contact is required.
- Server logs record that a request failed, never what was submitted.
- Staff read applications with `scripts/read-applications.mjs`, which decrypts on a trusted machine and writes nothing to disk.

## 4. Abuse protection

Same-origin check, hidden trap field, minimum time on page, rate limit of 5 submissions per 10 minutes per address (stored as a salted hash), optional Cloudflare Turnstile, 32 KB body limit.

## 5. Phases

| Phase | Work | State |
|---|---|---|
| 1. Foundation | Project structure, approved landing design carried in, shared layout, navigation | Done |
| 2. Capture | Database schema, three forms, API, CRM hand-off, tests | Done |
| 3. Content | Bring existing site content into the new pages; real links for giving; replace stand-in imagery | Blocked on site access and client input |
| 4. Provision | Create the D1 database, set secrets, deploy a preview, connect the CRM endpoint | Waiting on the decisions below |
| 5. Review | Client review, one round of design and copy revisions | After phase 4 |
| 6. Launch | Redirect map, custom domain, DNS cutover, retire WordPress, start the 60-day warranty | After phase 5 |

## 6. Decisions needed

1. **Which CRM** receives inquiries, and its endpoint. The hand-off is a JSON webhook, so HubSpot, Zoho or a Zapier hook all work.
2. **Which Cloudflare account** hosts the site and database.
3. **Who at Build With Vets reads applications**, and how. The current answer is a script run by staff. A staff screen behind Cloudflare Access is possible but is new scope.
4. **Program eligibility**: the form accepts ages up to 30 and lets 13 and older apply for themselves. Confirm the real range.
5. **Giving**: where "Give" should point (a donation processor link), since no payment processing is in scope.
6. **Privacy page**: the text describes what the system does. The client or their counsel should approve it, particularly the sections on minors.
7. **Email sender** for newsletters and for double opt-in. Sign-ups are single opt-in until one is chosen.
8. **Staff notification**: whether new inquiries should also alert staff by email, or the CRM handles that.
9. **Retention**: how long applications and closed inquiries are kept.

## 7. Verification so far

- 18 unit tests pass (validation rules and encryption).
- Worker type-check passes.
- Browser run in Chromium at 1440x900 and 390x844 over all seven pages: no console errors, no failed requests, no horizontal overflow. All three forms submitted through the page; server-side errors display beside the fields.
- Stored application confirmed encrypted (no plain-text name in the row) and readable with the staff script.
- Checked by hand: form post without JavaScript, trap field, cross-site post refused, rate limit, unsubscribe confirm step, CRM delivery with a forced failure and scheduled retry.
- Not checked: Safari, Firefox, a real Cloudflare deployment, a real CRM, Turnstile.
