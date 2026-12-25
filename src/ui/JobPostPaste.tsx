// Paste a job that came as a message, and the form under it fills in with what the message says. Shared by the
// extension and the phone app.
import { useId, useMemo, useState } from 'react';
import { readJobList } from '../answers/jobList';
import { readJobPost, type JobPost } from '../answers/jobPost';
import type { FileText } from '../import/fileText';
import { useT } from '../i18n';
import { TextFromFile } from './TextFromFile';

interface Props {
  /** Local day, YYYY-MM-DD. */
  today: string;
  classes: { box?: string; label?: string; input: string; note?: string; button?: string };
  /** Null once the box is empty again. */
  onRead: (post: JobPost | null) => void;
  /** Reads a job description from a file. */
  readFile?: (file: File) => Promise<FileText>;
  /** The text holds several jobs, and the applicant wants them all. */
  onSeveral?: (text: string) => void;
}

export function JobPostPaste({ today, classes, onRead, onSeveral, readFile }: Props) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState('');
  const [post, setPost] = useState<JobPost | null>(null);
  const take = (raw: string) => {
    setText(raw);
    const read = readJobPost(raw, today);
    setPost(read);
    onRead(read);
  };
  const several = useMemo(() => (onSeveral ? (readJobList(text, today)?.rows.length ?? 1) - 1 : 0), [onSeveral, text, today]);
  const got = post ? [post.company, post.position, post.city, post.salary, post.deadline?.date ?? '', post.url ? t('post.link') : ''].filter(Boolean) : [];
  return (
    <div className={classes.box}>
      <label className={classes.label} htmlFor={id}>
        {t('post.label')}
      </label>
      <textarea
        id={id}
        className={classes.input}
        rows={4}
        value={text}
        aria-describedby={`${id}-note`}
        onChange={(e) => take(e.target.value)}
      />
      {readFile ? <TextFromFile read={readFile} onText={take} classes={{ button: classes.button ?? '', note: classes.note }} /> : null}
      <p id={`${id}-note`} className={classes.note} role="status">
        {!post ? t('post.help') : [got.length > 0 ? t('post.got', { list: got.join(' · ') }) : t('post.gotNothing'), post.url ? '' : t('post.noLink')].filter(Boolean).join(' ')}
      </p>
      {several > 1 && onSeveral ? (
        <p className={classes.note} role="status">
          {t('several.found', { n: several })}{' '}
          <button type="button" className={classes.button} onClick={() => onSeveral(text)}>
            {t('several.all')}
          </button>
        </p>
      ) : null}
    </div>
  );
}
