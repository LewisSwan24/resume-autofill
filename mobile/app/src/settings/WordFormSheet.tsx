// A Word application form on the phone: the shared card in a sheet. The form being filled is kept by App, so closing the
// sheet loses nothing.
import { WordFormCard, type WordFormDraft } from '../../../../src/ui/WordFormCard';
import type { FormCopies } from '../../../../src/ui/FormCopy';
import type { TypedRow } from '../../../../src/editor';
import type { Profile } from '../../../../src/schema';
import { useMT } from '../i18n';
import type { WithPdf } from '../../../../src/wordForm';
import type { FileStore } from '../store/fileStore';
import { Sheet, type ToastMessage } from '../ui';
import type { FormKeeper } from '../../../../src/wordForm/kept';
import type { FamilyAnswer } from '../../../../src/editor/askFamily';
import type { SaveDocument } from './ExportSheet';

export interface WordFormSheetProps {
  open: boolean;
  onClose: () => void;
  profile: Profile | null;
  draft: { current: WordFormDraft | null };
  files: FileStore;
  withPdf: WithPdf;
  saveDocument?: SaveDocument;
  /** Keeps what was typed into empty boxes. */
  onKeep: (rows: readonly TypedRow[], resumeId: string) => void;
  onFamily: (answers: readonly FamilyAnswer[], resumeId: string) => void;
  keeper?: FormKeeper;
  copies?: FormCopies;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

export function WordFormSheet({ open, onClose, profile, draft, withPdf, files, saveDocument, onKeep, onFamily, keeper, copies, showToast }: WordFormSheetProps) {
  const t = useMT();
  return (
    <Sheet open={open} title={t('wordForm.title')} onClose={onClose}>
      {!profile || profile.resumes.length === 0 ? (
        <p className="m-sheet-text">{t('wordForm.noResume')}</p>
      ) : (
        <WordFormCard
          draft={draft}
          withPdf={withPdf}
          profile={profile}
          resumeId={profile.activeResumeId}
          read={async (id) => {
            const file = await files.read(id);
            return file ? { name: file.info.name, type: file.info.type, bytes: file.bytes } : null;
          }}
          save={async (bytes, name, type) => {
            if (!saveDocument) throw new Error('nowhere to save');
            return (await saveDocument({ name, mimeType: type, bytes })) === 'saved';
          }}
          classes={{ box: 'm-sheet-stack', button: 'm-button m-button--wide', primary: 'm-button m-button--primary m-button--wide', note: 'm-help', row: 'm-row-actions', label: 'm-label', input: 'm-input', select: 'm-input', area: 'm-input m-textarea', heading: 'm-word-heading', field: 'm-field', check: 'm-check', empty: 'is-empty', grid: 'm-sheet-stack', wide: 'is-wide' }}
          keep={async (rows, id) => {
            onKeep(rows, id);
            return true;
          }}
          onFamily={async (answers, id) => {
            onFamily(answers, id);
            return true;
          }}
          keeper={keeper}
          copies={copies}
          onSay={(text) => showToast({ text })}
        />
      )}
    </Sheet>
  );
}
