// Who to talk to about one application, and which account the person has on its site.
import { useId, useState } from 'react';
import { CONTACTS_MAX } from '../../../../src/tracker/schema';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import { setPeople } from './model/records';

export interface PeopleSectionProps {
  record: ApplicationRecord;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  now: () => number;
}

const FIELDS = ['name', 'role', 'email', 'phone'] as const;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now().toString(36)}`);

export function PeopleSection(props: PeopleSectionProps) {
  const t = useMT();
  const [opened, setOpened] = useState(false);
  return (
    <details className="rt-section" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="rt-section__title">{t('people.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}

function Body({ record, save, now }: PeopleSectionProps) {
  const t = useMT();
  const ids = useId();
  const contacts = record.people?.contacts ?? [];
  const login = record.people?.login ?? '';
  return (
    <div className="m-sheet-stack">
      <p className="m-help">{t('people.lead')}</p>
      {contacts.map((contact) => (
        <div key={contact.id} className="m-sheet-stack">
          {FIELDS.map((key) => (
            <div className="m-field" key={key}>
              <label className="m-label" htmlFor={`${ids}-${contact.id}-${key}`}>
                {t(`people.${key}`)}
              </label>
              <input
                id={`${ids}-${contact.id}-${key}`}
                className="m-input"
                type={key === 'email' ? 'email' : 'text'}
                maxLength={key === 'email' ? 200 : 80}
                defaultValue={contact[key]}
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value !== contact[key]) void save((s) => setPeople(s, record.id, (p) => ({ ...p, contacts: p.contacts.map((c) => (c.id === contact.id ? { ...c, [key]: value } : c)) }), now()));
                }}
              />
            </div>
          ))}
          <button type="button" className="m-button m-button--wide" onClick={() => void save((s) => setPeople(s, record.id, (p) => ({ ...p, contacts: p.contacts.filter((c) => c.id !== contact.id) }), now()))}>
            <Icon name="trash" />
            <span>{t('people.drop', { name: contact.name || contact.email || '—' })}</span>
          </button>
        </div>
      ))}
      <button
        type="button"
        className="m-button m-button--wide"
        disabled={contacts.length >= CONTACTS_MAX}
        onClick={() => {
          const id = newId();
          void save((s) => setPeople(s, record.id, (p) => ({ ...p, contacts: [...p.contacts, { id, name: '', role: '', email: '', phone: '' }].slice(0, CONTACTS_MAX) }), now()));
        }}
      >
        <Icon name="plus-lg" />
        <span>{t('people.add')}</span>
      </button>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-login`}>
          {t('people.login')}
        </label>
        <input
          id={`${ids}-login`}
          className="m-input"
          autoComplete="off"
          maxLength={200}
          defaultValue={login}
          aria-describedby={`${ids}-login-help`}
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value !== login) void save((s) => setPeople(s, record.id, (p) => ({ ...p, login: value }), now()));
          }}
        />
        <p id={`${ids}-login-help`} className="m-help">
          {t('people.loginHint')}
        </p>
      </div>
    </div>
  );
}
