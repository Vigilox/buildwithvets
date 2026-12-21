import { describe, expect, it } from 'vitest';
import { ageBand, validateApplication, validateInquiry, validateSubscription } from '../worker/lib/validate';

const inquiry = { kind: 'project', name: 'Pat Owner', email: 'Pat@Example.com', message: 'We have a building to renovate.', consent: 'on' };
const adult = { submitted_by: 'self', first_name: 'Sam', last_name: 'Lee', age: '19', email: 'sam@example.com', interests: ['carpentry', 'roofing'], consent: 'on' };

const errorsOf = (r: { ok: boolean; errors?: Record<string, string> }) => (r.ok ? [] : Object.keys(r.errors!).sort());

describe('inquiry', () => {
  it('accepts a complete message and lowercases the email', () => {
    const r = validateInquiry(inquiry);
    expect(r.ok && r.data.email).toBe('pat@example.com');
  });
  it('names every missing field', () => {
    expect(errorsOf(validateInquiry({}))).toEqual(['consent', 'email', 'message', 'name']);
  });
  it('rejects an unknown kind and a bad phone', () => {
    expect(errorsOf(validateInquiry({ ...inquiry, kind: 'sales', phone: '555' }))).toEqual(['kind', 'phone']);
  });
  it('strips control characters and caps length', () => {
    const r = validateInquiry({ ...inquiry, name: 'Pat\u0000 Owner', message: 'x'.repeat(9000) });
    expect(r.ok && r.data.name).toBe('Pat Owner');
    expect(r.ok && r.data.message.length).toBe(4000);
  });
});

describe('application', () => {
  it('accepts an adult applying for themselves with no second contact', () => {
    const r = validateApplication(adult);
    expect(r.ok && r.data.age_band).toBe('18_24');
    expect(r.ok && r.data.details.contact).toBeNull();
  });
  it('requires an adult applicant to be reachable', () => {
    expect(errorsOf(validateApplication({ ...adult, email: '' }))).toEqual(['email']);
  });
  it('requires a guardian for a minor applying for themselves', () => {
    expect(errorsOf(validateApplication({ ...adult, age: '16' }))).toEqual(['contact_email', 'contact_name']);
    const r = validateApplication({ ...adult, age: '16', email: '', contact_name: 'Dana Lee', contact_phone: '(555) 010-2030' });
    expect(r.ok && r.data.details.contact?.name).toBe('Dana Lee');
  });
  it('turns away a child under 13 applying alone but lets a guardian apply', () => {
    expect(errorsOf(validateApplication({ ...adult, age: '12' }))).toContain('age');
    const r = validateApplication({ ...adult, submitted_by: 'guardian', age: '12', contact_name: 'Dana Lee', contact_email: 'dana@example.com', permission: 'on' });
    expect(r.ok && r.data.age_band).toBe('under_13');
  });
  it('requires a referrer to give their role and confirm permission', () => {
    const r = validateApplication({ ...adult, submitted_by: 'referrer', contact_name: 'Case Worker', contact_email: 'cw@example.org' });
    expect(errorsOf(r)).toEqual(['contact_relationship', 'permission']);
  });
  it('rejects ages over the limit, unknown trades and no trades', () => {
    expect(errorsOf(validateApplication({ ...adult, age: '31' }))).toEqual(['age']);
    expect(errorsOf(validateApplication({ ...adult, interests: ['welding'] }))).toEqual(['interests']);
    expect(errorsOf(validateApplication({ ...adult, interests: undefined }))).toEqual(['interests']);
  });
  it('accepts a single checkbox value sent as a string', () => {
    expect(validateApplication({ ...adult, interests: 'not_sure' }).ok).toBe(true);
  });
  it('bands ages at the boundaries', () => {
    expect([12, 13, 17, 18, 24, 25].map(ageBand)).toEqual(['under_13', '13_17', '13_17', '18_24', '18_24', '25_plus']);
  });
});

describe('subscription', () => {
  it('defaults to the newsletter and removes duplicates', () => {
    const a = validateSubscription({ email: 'a@b.co', consent: 'on' });
    expect(a.ok && a.data.audiences).toEqual(['newsletter']);
    const b = validateSubscription({ email: 'a@b.co', consent: 'on', audiences: ['donor', 'donor', 'volunteer'] });
    expect(b.ok && b.data.audiences).toEqual(['donor', 'volunteer']);
  });
  it('takes the founder-list fields and rejects an unknown interest', () => {
    const base = { email: 'a@b.co', consent: 'on', audiences: 'founder' };
    const r = validateSubscription({ ...base, last_name: 'Lee', phone: '555-010-2030', city: 'Dallas', state: 'TX', interest: 'potential_investor' });
    expect(r.ok && [r.data.last_name, r.data.city, r.data.interest]).toEqual(['Lee', 'Dallas', 'potential_investor']);
    expect(errorsOf(validateSubscription({ ...base, interest: 'whale', phone: '12' }))).toEqual(['interest', 'phone']);
  });
  it('needs a real email, a known audience and consent', () => {
    expect(errorsOf(validateSubscription({ email: 'nope', audiences: 'everyone' }))).toEqual(['audiences', 'consent', 'email']);
  });
});
