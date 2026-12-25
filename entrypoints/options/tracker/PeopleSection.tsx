// Who to talk to about one application, and which account the applicant has on its site.
import { useT } from '../../../src/i18n';
import { CONTACTS_MAX, type Contact, type People } from '../../../src/tracker';
import { Button, Field, IconButton, Input } from '../ui/controls';

const FIELDS = ['name', 'role', 'email', 'phone'] as const;

export function PeopleSection({ people, onChange }: { people: People | undefined; onChange: (next: People) => void }) {
  const t = useT();
  const now = people ?? { contacts: [], login: '', updatedAt: 0 };
  const set = (change: Partial<People>) => onChange({ ...now, ...change, updatedAt: Date.now() });
  const setContact = (id: string, change: Partial<Contact>) => set({ contacts: now.contacts.map((c) => (c.id === id ? { ...c, ...change } : c)) });
  return (
    <div className="raf-form-stack">
      <p className="raf-caption">{t('people.lead')}</p>
      {now.contacts.map((contact) => (
        <div key={contact.id} className="raf-row">
          <div className="raf-pair raf-pair--3" style={{ flex: 1 }}>
            {FIELDS.map((key) => (
              <Field key={key} label={t(`people.${key}`)}>
                {(c) => (
                  <Input
                    {...c}
                    type={key === 'email' ? 'email' : 'text'}
                    maxLength={key === 'email' ? 200 : 80}
                    defaultValue={contact[key]}
                    onBlur={(e) => e.target.value.trim() !== contact[key] && setContact(contact.id, { [key]: e.target.value.trim() })}
                  />
                )}
              </Field>
            ))}
          </div>
          <IconButton icon="trash" label={t('people.drop', { name: contact.name || contact.email || '—' })} onClick={() => set({ contacts: now.contacts.filter((c) => c.id !== contact.id) })} />
        </div>
      ))}
      <div className="raf-row">
        <Button
          icon="plus-lg"
          disabled={now.contacts.length >= CONTACTS_MAX}
          onClick={() => set({ contacts: [...now.contacts, { id: crypto.randomUUID(), name: '', role: '', email: '', phone: '' }] })}
        >
          {t('people.add')}
        </Button>
      </div>
      <Field label={t('people.login')} help={t('people.loginHint')}>
        {(c) => <Input {...c} maxLength={200} autoComplete="off" defaultValue={now.login} onBlur={(e) => e.target.value.trim() !== now.login && set({ login: e.target.value.trim() })} />}
      </Field>
    </div>
  );
}
