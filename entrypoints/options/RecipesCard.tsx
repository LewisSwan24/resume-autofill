// The rules that map a site's own boxes to the resume: how many there are, and packs of them out and in.
import { useRef, useState } from 'react';
import { useT } from '../../src/i18n';
import { BUILTIN_SITE_RECIPES, diffRecipePacks, exportRecipesJson, exportSignedRecipePack, parseAndVerifyRecipePack, type RecipePackDiff } from '../../src/recipes';
import type { Profile } from '../../src/schema';
import { saveText } from './tracker/labels';
import { Button, Notice } from './ui/controls';
import { useToast } from './ui/Toast';

interface Props {
  profile: Profile;
  onCommit: (next: Profile, options?: { immediate?: boolean }) => Promise<void>;
}

export function RecipesCard({ profile, onCommit }: Props) {
  const t = useT();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ diff: RecipePackDiff; recipes: Awaited<ReturnType<typeof parseAndVerifyRecipePack>>['recipes'] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const custom = profile.recipes ?? [];
  const all = [...custom, ...BUILTIN_SITE_RECIPES];
  const today = () => new Date().toISOString().slice(0, 10);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPending(null);
    try {
      const parsed = await parseAndVerifyRecipePack(await file.text());
      setPending({ diff: diffRecipePacks(custom, parsed.recipes, parsed.verifiedDigest), recipes: parsed.recipes });
    } catch (e) {
      setError(t('options.recipes.importError', { error: e instanceof Error ? e.message : String(e) }));
    }
  };

  const apply = async () => {
    if (!pending) return;
    const byId = new Map(custom.map((r) => [r.id, r]));
    for (const rec of pending.recipes) byId.set(rec.id, rec);
    await onCommit({ ...profile, recipes: Array.from(byId.values()) }, { immediate: true });
    toast.push({ text: t('options.recipes.importDone', { n: pending.recipes.length }) });
    setPending(null);
  };

  return (
    <section className="raf-card raf-form-stack" aria-label={t('options.recipes.title')}>
      <h2 className="raf-heading">{t('options.recipes.title')}</h2>
      <p className="raf-caption">{t('options.recipes.lead')}</p>
      <p className="raf-caption">{t('options.recipes.builtinCount', { n: BUILTIN_SITE_RECIPES.length, custom: custom.length })}</p>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="raf-row-actions">
        <Button onClick={() => saveText(exportRecipesJson(all), `resume-autofill-recipes-${today()}.json`, 'application/json')}>{t('options.recipes.export')}</Button>
        <Button onClick={() => void exportSignedRecipePack(all).then((json) => saveText(json, `resume-autofill-recipes-signed-${today()}.json`, 'application/json'))}>
          {t('options.recipes.exportSigned')}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            void read(f);
          }}
        />
        <Button onClick={() => input.current?.click()}>{t('options.recipes.import')}</Button>
      </div>
      {pending ? (
        <div className="raf-sync-box" role="region" aria-label={t('options.recipes.title')}>
          <Notice tone={pending.diff.verifiedDigest ? 'info' : 'danger'}>
            {t(pending.diff.verifiedDigest ? 'options.recipes.signedVerified' : 'options.recipes.unsignedDiff', {
              added: pending.diff.added.length,
              updated: pending.diff.updated.length,
              unchanged: pending.diff.unchangedCount,
            })}
          </Notice>
          <div className="raf-row">
            <Button variant="primary" onClick={() => void apply()}>
              {t('options.recipes.applyDiff')}
            </Button>
            <Button onClick={() => setPending(null)}>{t('options.notNow')}</Button>
          </div>
        </div>
      ) : null}
      {custom.length > 0 ? (
        <ul>
          {custom.map((r) => (
            <li key={r.id} className="raf-caption">
              {r.name} ({r.hostPattern}) · {r.rules.length}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
