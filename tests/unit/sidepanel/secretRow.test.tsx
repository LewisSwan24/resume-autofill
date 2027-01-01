// A password or a paper's number is never offered words out of the resume.
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ReportList } from '../../../entrypoints/sidepanel/ReportList';
import type { FieldReport } from '../../../src/engine/types';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';

afterEach(cleanup);

it('offers resume text for a question, and none for a password or a passport number', () => {
  setLanguage('en');
  const profile = createSampleProfile();
  const row = (label: string): FieldReport => ({ fieldId: label, frameId: 0, label, fieldKey: null, section: null, outcome: 'unmatched', confidence: 0 });
  const show = (label: string) =>
    render(<ReportList fields={[row(label)]} resume={profile.resumes[0]!} settings={profile.settings} onFocus={() => undefined} onApply={async (field) => ({ ok: true, field })} />);
  show('Tell us about yourself');
  expect(screen.queryByRole('button', { name: 'STAR Prep' })).not.toBeNull();
  cleanup();
  for (const label of ['Password', 'Passport number', '身份证号码']) {
    show(label);
    expect(screen.queryByRole('button', { name: 'STAR Prep' })).toBeNull();
    cleanup();
  }
});
