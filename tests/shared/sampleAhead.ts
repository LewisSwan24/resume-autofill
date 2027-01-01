// The sample people as the browser tests fill with them: with a start day still ahead. The samples name July 2026, and a
// day that has gone by is left for the applicant to look at.
import { createSampleProfile } from '../../src/schema';

export const START_AHEAD = '2099-07';

export function sampleProfileAhead(): ReturnType<typeof createSampleProfile> {
  const profile = createSampleProfile();
  for (const resume of profile.resumes) resume.jobIntention.availableFrom = START_AHEAD;
  return profile;
}
