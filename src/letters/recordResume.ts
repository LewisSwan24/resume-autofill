// The resume an application uses: the one filled in last, else the one made for it, else the one in use.
import { materializeResume, type Profile, type Resume } from '../schema';
import type { ApplicationRecord } from '../tracker/schema';

export function resumeOfRecord(profile: Profile, record: Pick<ApplicationRecord, 'history' | 'variantId'>, chosenId?: string): Resume | null {
  const ids = [chosenId, record.history[0]?.variantId, record.history[0]?.resumeId, record.variantId, profile.activeResumeId ?? undefined];
  const found = ids.map((id) => profile.resumes.find((r) => r.id === id)).find((r) => r !== undefined) ?? profile.resumes[0];
  return found ? materializeResume(found, profile.resumes) : null;
}
