// Help page (使用说明): how filling works, what each side-panel status means, supported sites, privacy, common problems.
// Opened from the side panel toolbar, the options page header and the welcome page. Statuses are drawn from the same
// table as the side panel (src/ui/status.ts), so a new outcome cannot be missing here without a type error.
import { useEffect, useState, type ReactNode } from 'react';
import { browser } from 'wxt/browser';
import type { Outcome } from '../../src/engine/types';
import { useLanguage, useT, type MessageKey } from '../../src/i18n';
import { RECRUITMENT_SYSTEMS, systemName, type SystemStatus } from '../../src/sites/systems';
import { Icon } from '../../src/ui/Icon';
import { LanguageToggle } from '../../src/ui/LanguageToggle';
import { openProfilePage } from '../../src/ui/pages';
import { OUTCOME_STATUS, TONE_COLOR_VAR } from '../../src/ui/status';
import { usePageLanguage } from '../../src/ui/usePageLanguage';
import { Button } from '../options/ui/controls';
import '../../src/ui/fonts.css';
import '../../src/ui/theme.css';
import '../options/ui/ui.css';
import '../../src/ui/docPage.css';

const SECTIONS = [
  { id: 'how', title: 'help.how.title' },
  { id: 'statuses', title: 'help.status.title' },
  { id: 'more', title: 'help.more.title' },
  { id: 'shortcuts', title: 'help.shortcuts.title' },
  { id: 'sites', title: 'help.sites.title' },
  { id: 'privacy', title: 'help.privacy.title' },
  { id: 'faq', title: 'help.faq.title' },
] as const satisfies ReadonlyArray<{ id: string; title: MessageKey }>;
type SectionId = (typeof SECTIONS)[number]['id'];

/** What each status means and what to do about it; keyed by outcome so every outcome has one. */
const STATUS_TEXT: Record<Outcome, MessageKey> = {
  filled: 'help.status.filled',
  needs_review: 'help.status.needs_review',
  no_option: 'help.status.no_option',
  unmatched: 'help.status.unmatched',
  action_failed: 'help.status.action_failed',
  no_data: 'help.status.no_data',
  no_control: 'help.status.no_control',
};

/** The manifest's permissions, each with what it is for (the stores ask the same). */
const PERMISSIONS = ['help.privacy.perm.storage', 'help.privacy.perm.sidePanel', 'help.privacy.perm.webNavigation', 'help.privacy.perm.alarms', 'help.privacy.perm.notifications', 'help.privacy.perm.allSites'] as const;
const MORE = ['help.more.import', 'help.more.askOnce', 'help.more.shortq', 'help.more.taught', 'help.more.sentDiff', 'help.more.langMix', 'help.more.paused', 'help.more.family', 'help.more.stay', 'help.more.batch', 'help.more.jobcheck', 'help.more.usedver', 'help.more.keep', 'help.more.tracker', 'help.more.jobs', 'help.more.asks', 'help.more.via', 'help.more.mail', 'help.more.form', 'help.more.write', 'help.more.library', 'help.more.stories', 'help.more.offers', 'help.more.templates', 'help.more.check', 'help.more.drafts', 'help.more.times', 'help.more.pack', 'help.more.pick'] as const satisfies readonly MessageKey[];
const FAQ = ['button', 'missed', 'wrong', 'file', 'stale', 'language'] as const;

const SITE_GROUPS: readonly { status: SystemStatus; title: MessageKey }[] = [
  { status: 'recorded', title: 'help.sites.recorded' },
  { status: 'adapted', title: 'help.sites.adapted' },
  { status: 'general', title: 'help.sites.byRules' },
];

/** Every recruitment system the app knows, under how far it has been tried there. */
function SiteLists() {
  const t = useT();
  const language = useLanguage();
  return (
    <>
      {SITE_GROUPS.map(({ status, title }) => (
        <div key={status}>
          <h3 className="raf-doc-h3">{t(title)}</h3>
          <p>
            {RECRUITMENT_SYSTEMS.filter((s) => s.status === status)
              .map((s) => systemName(s, language))
              .join(language === 'zh' ? '、' : ', ')}
          </p>
        </div>
      ))}
    </>
  );
}

/** The keys as they are now: the applicant may have changed them, or the browser dropped one that was taken. */
function Shortcuts() {
  const t = useT();
  const [keys, setKeys] = useState<Record<string, string>>({});
  useEffect(() => {
    void browser.commands
      ?.getAll?.()
      .then((all) => setKeys(Object.fromEntries(all.map((c) => [c.name ?? '', c.shortcut ?? '']))))
      .catch(() => undefined);
  }, []);
  return (
    <>
      <p>{t('help.shortcuts.fill', { keys: keys['fill-page'] || t('help.shortcuts.none') })}</p>
      <p>{t('help.shortcuts.panel', { keys: keys['open-panel'] || t('help.shortcuts.none') })}</p>
      <p>{t('help.shortcuts.next', { keys: keys['next-box'] || t('help.shortcuts.none') })}</p>
      <p className="raf-doc-muted">{t('help.shortcuts.change')}</p>
    </>
  );
}

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const t = useT();
  const title = SECTIONS.find((s) => s.id === id)!.title;
  return (
    <section id={id} className="raf-doc-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="raf-doc-h2">
        {t(title)}
      </h2>
      {children}
    </section>
  );
}

export default function App() {
  const t = useT();
  const { ready, change } = usePageLanguage();

  useEffect(() => {
    document.title = t('help.pageTitle');
  }, [t]);

  if (!ready) return null;

  return (
    <div className="raf-doc">
      <header className="raf-doc-header">
        <div className="raf-doc-header__text">
          <h1 className="raf-doc-title">{t('help.title')}</h1>
          <p className="raf-doc-lead">{t('help.lead')}</p>
        </div>
        <div className="raf-doc-header__end">
          <Button icon="person-vcard" onClick={openProfilePage}>
            {t('common.editProfile')}
          </Button>
          <LanguageToggle onChange={change} />
        </div>
      </header>

      <main className="raf-doc-main">
        <nav className="raf-toc" aria-label={t('help.contents')}>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{t(s.title)}</a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="how">
          <p>{t('help.how.p1')}</p>
          <p>{t('help.how.p2')}</p>
          <p>{t('help.how.p3')}</p>
          <p>{t('help.how.p4')}</p>
        </Section>

        <Section id="statuses">
          <p className="raf-doc-muted">{t('help.status.lead')}</p>
          <ul className="raf-status-list">
            {(Object.keys(OUTCOME_STATUS) as Outcome[]).map((outcome) => {
              const status = OUTCOME_STATUS[outcome];
              return (
                <li key={outcome} data-outcome={outcome}>
                  <span className="raf-doc-badge" style={{ color: TONE_COLOR_VAR[status.tone] }}>
                    <Icon name={status.icon} size={14} />
                    <span>{t(status.labelKey)}</span>
                  </span>
                  <p>{t(STATUS_TEXT[outcome])}</p>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section id="more">
          <ul>
            {MORE.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        </Section>

        <Section id="shortcuts">
          <Shortcuts />
        </Section>

        <Section id="sites">
          <p>{t('help.sites.lead')}</p>
          <SiteLists />
          <p>{t('help.sites.widgets')}</p>
          <p className="raf-doc-muted">{t('help.sites.unknown')}</p>
        </Section>

        <Section id="privacy">
          <p>{t('help.privacy.local')}</p>
          <p>{t('help.privacy.noSubmit')}</p>
          <p>{t('help.privacy.network')}</p>
          <p>{t('help.privacy.permissionsLead')}</p>
          <ul className="raf-doc-list">
            {PERMISSIONS.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
          <p className="raf-doc-muted">{t('help.privacy.backup')}</p>
          <p>
            <a href={t('help.privacy.fullUrl')} target="_blank" rel="noreferrer">
              {t('help.privacy.full')}
            </a>
          </p>
        </Section>

        <Section id="faq">
          <div className="raf-faq">
            {FAQ.map((key) => (
              <div key={key}>
                <h3 className="raf-doc-h3">{t((`help.faq.${key}.q` as const) satisfies MessageKey)}</h3>
                <p>{t((`help.faq.${key}.a` as const) satisfies MessageKey)}</p>
              </div>
            ))}
          </div>
        </Section>
      </main>
    </div>
  );
}
