// Pure input checks. No network, no database: everything here is covered by tests/validate.test.ts.
import { AUDIENCES, INQUIRY_KINDS, INTERESTS, MAX_AGE, MIN_AGE, SUBMITTED_BY, TRADES } from '../../shared/site';

export type Input = Record<string, string | string[] | undefined>;
export type Errors = Record<string, string>;
export type Result<T> = { ok: true; data: T } | { ok: false; errors: Errors };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function text(v: Input[string], max: number): string {
  const s = Array.isArray(v) ? v[0] : v;
  // Strip control characters so nothing odd reaches the CRM or a spreadsheet export.
  return (s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function list(v: Input[string]): string[] {
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).map((s) => s.trim()).filter(Boolean);
}
function email(v: Input[string]): string {
  return text(v, 254).toLowerCase();
}
function phoneOk(s: string): boolean {
  const digits = s.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}
const yes = (v: Input[string]) => ['on', 'true', 'yes', '1'].includes(text(v, 5).toLowerCase());
const oneOf = <T extends { id: string }>(set: readonly T[], v: string) => set.some((o) => o.id === v);

export interface Inquiry {
  kind: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  message: string;
  source_page: string;
}

export function validateInquiry(i: Input): Result<Inquiry> {
  const e: Errors = {};
  const d: Inquiry = {
    kind: text(i.kind, 20) || 'general',
    name: text(i.name, 120),
    email: email(i.email),
    phone: text(i.phone, 30),
    organization: text(i.organization, 160),
    message: text(i.message, 4000),
    source_page: text(i.source_page, 200),
  };
  if (!oneOf(INQUIRY_KINDS, d.kind)) e.kind = 'Choose what this is about.';
  if (d.name.length < 2) e.name = 'Enter your name.';
  if (!EMAIL.test(d.email)) e.email = 'Enter an email address we can reply to.';
  if (d.phone && !phoneOk(d.phone)) e.phone = 'Enter a phone number with area code, or leave it blank.';
  if (d.message.length < 10) e.message = 'Tell us a little more so we can help.';
  if (!yes(i.consent)) e.consent = 'Please agree so we can reply to you.';
  return Object.keys(e).length ? { ok: false, errors: e } : { ok: true, data: d };
}

export interface Person {
  name: string;
  relationship: string;
  email: string;
  phone: string;
}
export interface Application {
  submitted_by: 'self' | 'guardian' | 'referrer';
  age: number;
  age_band: 'under_13' | '13_17' | '18_24' | '25_plus';
  interests: string[];
  // Everything below is stored encrypted.
  details: {
    first_name: string;
    last_name: string;
    age: number;
    email: string;
    phone: string;
    city: string;
    state: string;
    zip: string;
    notes: string;
    contact: Person | null; // guardian or referrer
    source_page: string;
  };
}

export function ageBand(age: number): Application['age_band'] {
  if (age < 13) return 'under_13';
  if (age < 18) return '13_17';
  if (age < 25) return '18_24';
  return '25_plus';
}

export function validateApplication(i: Input): Result<Application> {
  const e: Errors = {};
  const by = text(i.submitted_by, 12);
  if (!oneOf(SUBMITTED_BY, by)) e.submitted_by = 'Tell us who is filling this out.';
  const self = by === 'self';

  const first = text(i.first_name, 80);
  const last = text(i.last_name, 80);
  if (!first) e.first_name = 'Enter the first name.';
  if (!last) e.last_name = 'Enter the last name.';

  const ageRaw = text(i.age, 3);
  const age = /^\d{1,2}$/.test(ageRaw) ? Number(ageRaw) : NaN;
  if (Number.isNaN(age)) e.age = 'Enter an age in years.';
  else if (age > MAX_AGE) e.age = `This program is for people up to ${MAX_AGE}.`;
  else if (age < MIN_AGE && self) e.age = `If you are under ${MIN_AGE}, ask a parent or guardian to fill this out for you.`;
  else if (age < 10) e.age = 'Check the age.';
  const minor = !Number.isNaN(age) && age < 18;

  const em = email(i.email);
  const ph = text(i.phone, 30);
  if (em && !EMAIL.test(em)) e.email = 'Check the email address.';
  if (ph && !phoneOk(ph)) e.phone = 'Enter a phone number with area code.';
  // An adult applying for themselves is the only case with no second contact, so they must be reachable.
  if (self && !minor && !em && !ph) e.email = 'Enter an email or a phone number so we can reach you.';

  const zip = text(i.zip, 10);
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) e.zip = 'Enter a 5-digit ZIP code.';

  const interests = list(i.interests);
  if (!interests.length) e.interests = 'Pick at least one. "Not sure yet" is fine.';
  else if (!interests.every((t) => oneOf(TRADES, t))) e.interests = 'Pick from the list.';

  // A second adult is needed whenever the applicant is a minor or someone else is applying.
  let contact: Person | null = null;
  if (!self || minor) {
    contact = {
      name: text(i.contact_name, 120),
      relationship: text(i.contact_relationship, 160),
      email: email(i.contact_email),
      phone: text(i.contact_phone, 30),
    };
    const who = self ? 'a parent or guardian' : 'your';
    if (contact.name.length < 2) e.contact_name = self ? 'Enter the name of a parent or guardian.' : 'Enter your name.';
    if (by === 'referrer' && !contact.relationship) e.contact_relationship = 'Enter your role and organization.';
    if (contact.email && !EMAIL.test(contact.email)) e.contact_email = 'Check the email address.';
    if (contact.phone && !phoneOk(contact.phone)) e.contact_phone = 'Enter a phone number with area code.';
    if (!contact.email && !contact.phone) e.contact_email = `Enter ${who} email or phone number.`;
  }

  if (!yes(i.consent)) e.consent = 'Please agree so we can review the application.';
  if (!self && !yes(i.permission)) e.permission = 'Confirm the young person knows you are applying for them.';

  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    data: {
      submitted_by: by as Application['submitted_by'],
      age,
      age_band: ageBand(age),
      interests,
      details: {
        first_name: first,
        last_name: last,
        age,
        email: em,
        phone: ph,
        city: text(i.city, 80),
        state: text(i.state, 30),
        zip,
        notes: text(i.notes, 1500),
        contact,
        source_page: text(i.source_page, 200),
      },
    },
  };
}

export interface Subscription {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  city: string;
  state: string;
  interest: string;
  audiences: string[];
  source_page: string;
}

export function validateSubscription(i: Input): Result<Subscription> {
  const e: Errors = {};
  const em = email(i.email);
  if (!EMAIL.test(em)) e.email = 'Enter your email address.';
  let audiences = list(i.audiences);
  if (!audiences.length) audiences = ['newsletter'];
  if (!audiences.every((a) => oneOf(AUDIENCES, a))) e.audiences = 'Pick from the list.';
  const phone = text(i.phone, 30);
  if (phone && !phoneOk(phone)) e.phone = 'Enter a phone number with area code, or leave it blank.';
  const interest = text(i.interest, 40);
  if (interest && !oneOf(INTERESTS, interest)) e.interest = 'Pick from the list.';
  if (!yes(i.consent)) e.consent = 'Please agree so we can email you.';
  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    data: {
      email: em,
      first_name: text(i.first_name, 80),
      last_name: text(i.last_name, 80),
      phone,
      city: text(i.city, 80),
      state: text(i.state, 30),
      interest,
      audiences: [...new Set(audiences)],
      source_page: text(i.source_page, 200),
    },
  };
}
