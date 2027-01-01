// The form file half filled in, on the phone: two more encrypted files beside the attachments, under names of their own.
// Never exported and never synced. In the browser preview they are localStorage entries.
import { isTooOld, type FormKeeper, type KeptForm } from '../../../../src/wordForm/kept';
import { fromBase64, toBase64, type FileVaultPlugin } from './fileStore';

/** Apart, because the answers are written at every pause in the typing and the file only once. */
export const FORM_DRAFT_IDS = ['form-draft', 'form-draft-file'] as const;
const [ANSWERS, FILE] = FORM_DRAFT_IDS;

interface Place {
  read(id: string): Promise<Uint8Array | null>;
  write(id: string, bytes: Uint8Array): Promise<void>;
  remove(id: string): Promise<void>;
}

type Answers = Omit<KeptForm, 'bytes'>;
const isAnswers = (v: unknown): v is Answers => {
  const a = v as Partial<Answers> | null;
  return typeof a === 'object' && a !== null && typeof a.name === 'string' && typeof a.at === 'number' && Array.isArray(a.labels) && Array.isArray(a.typed) && a.typed.every((t) => Array.isArray(t) && typeof t[0] === 'string' && typeof t[1] === 'string');
};

function keeperOver(place: Place): FormKeeper {
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };
  const remove = async () => {
    for (const id of FORM_DRAFT_IDS) await place.remove(id);
  };
  return {
    load: () =>
      exclusive(async () => {
        const text = await place.read(ANSWERS);
        if (!text) return null;
        let answers: unknown = null;
        try {
          answers = JSON.parse(new TextDecoder().decode(text));
        } catch {
          // Half written: as good as none.
        }
        const bytes = isAnswers(answers) && !isTooOld(answers.at, Date.now()) ? await place.read(FILE) : null;
        if (bytes && isAnswers(answers)) return { ...answers, resumeId: answers.resumeId ?? null, bytes };
        await remove();
        return null;
      }),
    save: ({ bytes, ...answers }, sameFile) =>
      exclusive(async () => {
        try {
          if (!sameFile) await place.write(FILE, bytes);
          await place.write(ANSWERS, new TextEncoder().encode(JSON.stringify(answers)));
          return true;
        } catch {
          return false;
        }
      }),
    clear: () => exclusive(remove),
  };
}

export const createVaultFormKeeper = (vault: FileVaultPlugin): FormKeeper =>
  keeperOver({
    async read(id) {
      const { data } = await vault.readFile({ id });
      return data === null ? null : fromBase64(data);
    },
    write: (id, bytes) => vault.writeFile({ id, meta: '{}', data: toBase64(bytes) }),
    remove: (id) => vault.deleteFile({ id }),
  });

export const createLocalStorageFormKeeper = (storage: Storage): FormKeeper =>
  keeperOver({
    async read(id) {
      const text = storage.getItem(`raf.${id}`);
      return text === null ? null : fromBase64(text);
    },
    write: async (id, bytes) => storage.setItem(`raf.${id}`, toBase64(bytes)),
    remove: async (id) => storage.removeItem(`raf.${id}`),
  });
