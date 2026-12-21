-- Build With Vets: the organization's data, in one place it controls.
-- Times are unix seconds (UTC).

-- Contact and program inquiries. One row per message; handed to the CRM through crm_outbox.
CREATE TABLE inquiries (
  id            TEXT PRIMARY KEY,
  created_at    INTEGER NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('general','program','project','donor','volunteer','media')),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT,
  organization  TEXT,
  message       TEXT NOT NULL,
  source_page   TEXT,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','closed','spam'))
);
CREATE INDEX inquiries_created ON inquiries (created_at DESC);
CREATE INDEX inquiries_status ON inquiries (status, created_at DESC);

-- Program applications. Everything that identifies a young person, guardian or referrer
-- lives in details_enc (AES-256-GCM, key held as a Worker secret). The plain columns are
-- only what staff need to sort and count applications.
CREATE TABLE applications (
  id            TEXT PRIMARY KEY,
  created_at    INTEGER NOT NULL,
  submitted_by  TEXT NOT NULL CHECK (submitted_by IN ('self','guardian','referrer')),
  age_band      TEXT NOT NULL CHECK (age_band IN ('under_13','13_17','18_24','25_plus')),
  interests     TEXT NOT NULL,          -- JSON array of trade ids
  details_enc   TEXT NOT NULL,
  consent_at    INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','accepted','waitlisted','declined','withdrawn'))
);
CREATE INDEX applications_created ON applications (created_at DESC);
CREATE INDEX applications_status ON applications (status, created_at DESC);

-- Newsletter, donor and volunteer sign-ups. The groundwork the mailing tools build on.
CREATE TABLE subscribers (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  first_name      TEXT,
  last_name       TEXT,
  phone           TEXT,
  city            TEXT,
  state           TEXT,
  interest        TEXT,                 -- founder list: how the person relates to the mission
  audiences       TEXT NOT NULL,        -- JSON array: newsletter, donor, volunteer, founder
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','unsubscribed')),
  token           TEXT NOT NULL UNIQUE, -- unsubscribe link token
  source_page     TEXT,
  consent_at      INTEGER NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  unsubscribed_at INTEGER
);

-- Hand-offs to the CRM. A row is written in the same batch as the record it describes,
-- so nothing that reaches the database can miss the CRM; failed sends are retried on a schedule.
CREATE TABLE crm_outbox (
  id          TEXT PRIMARY KEY,
  created_at  INTEGER NOT NULL,
  entity      TEXT NOT NULL CHECK (entity IN ('inquiry','application','subscriber')),
  entity_id   TEXT NOT NULL,
  payload     TEXT NOT NULL,            -- JSON sent to the CRM
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT,
  sent_at     INTEGER
);
CREATE INDEX crm_outbox_pending ON crm_outbox (status, created_at);

-- Short-lived log for rate limiting. Holds a salted hash, never the address itself. Pruned daily.
CREATE TABLE rate_log (
  ip_hash     TEXT NOT NULL,
  route       TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX rate_log_lookup ON rate_log (ip_hash, route, created_at);
