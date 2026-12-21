// Shared by the pages and the API so the form options and the server checks cannot drift apart.

export const TRADES = [
  { id: 'carpentry', label: 'Carpentry' },
  { id: 'plumbing', label: 'Plumbing' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'concrete', label: 'Flatwork / Concrete' },
  { id: 'site_prep', label: 'Site preparation' },
  { id: 'roofing', label: 'Roofing' },
  { id: 'project_management', label: 'Project management' },
  { id: 'finish_out', label: 'Finish-out' },
  { id: 'mechanical', label: 'Mechanical' },
  { id: 'irrigation', label: 'Irrigation' },
  { id: 'landscaping', label: 'Landscaping' },
  { id: 'not_sure', label: 'Not sure yet' },
] as const;

export const INQUIRY_KINDS = [
  { id: 'general', label: 'General question' },
  { id: 'program', label: 'Training programs' },
  { id: 'project', label: 'A building or development project' },
  { id: 'donor', label: 'Giving or sponsorship' },
  { id: 'volunteer', label: 'Volunteering or mentoring' },
  { id: 'media', label: 'Press or media' },
] as const;

export const AUDIENCES = [
  { id: 'newsletter', label: 'Send me the newsletter' },
  { id: 'donor', label: 'Tell me about ways to give' },
  { id: 'volunteer', label: 'Tell me about volunteering' },
  { id: 'founder', label: 'Put me on the founder list' },
] as const;

// "I am interested as", carried over from the founder waitlist on the previous site.
export const INTERESTS = [
  { id: 'veteran_supporter', label: 'Veteran supporter' },
  { id: 'youth_program_supporter', label: 'Youth program supporter' },
  { id: 'community_partner', label: 'Community partner' },
  { id: 'potential_investor', label: 'Potential investor' },
  { id: 'media', label: 'Media / press' },
] as const;

export const DONATE_URL = 'https://www.zeffy.com/en-US/donation-form/build-with-vets';

export const SUBMITTED_BY = [
  { id: 'self', label: 'Myself' },
  { id: 'guardian', label: 'My child, as a parent or guardian' },
  { id: 'referrer', label: 'A young person I work with (case worker, teacher, mentor)' },
] as const;

export const MIN_AGE = 13; // youngest age that can apply on their own behalf
export const MAX_AGE = 30;
