// Everyone the applicant wrote down at some application, each person once, and the account used on each site. Pure.
import type { ApplicationRecord } from './schema';

export interface KnownPerson {
  key: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  /** The latest application first. */
  at: { id: string; company: string; position: string; open: boolean }[];
  /** 'YYYY-MM-DD' of the last thing that happened at one of them, and of the next one planned. */
  last: string | null;
  next: string | null;
}

const digits = (phone: string): string => {
  const d = phone.replace(/\D/g, '').replace(/^(?:0{0,2}86(?=1\d{10}$)|0{0,2}61(?=4\d{8}$)|0(?=4\d{8}$))/, '');
  return d.length >= 7 ? d : '';
};
const plain = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export function everyone(records: readonly ApplicationRecord[], today: string): KnownPerson[] {
  const people: (KnownPerson & { marks: Set<string> })[] = [];
  for (const r of [...records].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const days = (r.events ?? []).map((e) => e.date).sort();
    const last = days.filter((d) => d <= today).pop() ?? null;
    const next = r.status === 'closed' ? null : ((r.events ?? []).filter((e) => !e.done && e.date > today).map((e) => e.date).sort()[0] ?? null);
    for (const c of r.people?.contacts ?? []) {
      if (!c.name.trim() && !c.email.trim() && !c.phone.trim()) continue;
      // The same address or number is the same person; a name alone is one only within the same company.
      const marks = [c.email.trim() && `@${plain(c.email)}`, digits(c.phone) && `#${digits(c.phone)}`, c.name.trim() && r.company.trim() && `${plain(c.name)}|${plain(r.company)}`].filter(Boolean) as string[];
      const place = { id: r.id, company: r.company, position: r.position, open: r.status !== 'closed' };
      // Two people of one company can share a switchboard number or a mailbox: another name is another person.
      const known = people.find((p) => marks.some((m) => p.marks.has(m)) && (!p.name || !c.name.trim() || plain(p.name) === plain(c.name)));
      if (!known) {
        people.push({ key: `${r.id} ${c.id}`, name: c.name.trim(), role: c.role.trim(), email: c.email.trim(), phone: c.phone.trim(), at: [place], last, next, marks: new Set(marks) });
        continue;
      }
      for (const m of marks) known.marks.add(m);
      known.name ||= c.name.trim();
      known.role ||= c.role.trim();
      known.email ||= c.email.trim();
      known.phone ||= c.phone.trim();
      if (!known.at.some((a) => a.id === r.id)) known.at.push(place);
      if (last && (!known.last || last > known.last)) known.last = last;
      if (next && (!known.next || next < known.next)) known.next = next;
    }
  }
  return people.map(({ marks: _marks, ...p }) => p);
}

/** Every word typed has to stand somewhere in the person's own lines or in a company's name. */
export function findPeople(people: readonly KnownPerson[], query: string): KnownPerson[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...people];
  return people.filter((p) => {
    const all = plain([p.name, p.role, p.email, p.phone, ...p.at.flatMap((a) => [a.company, a.position])].join(' '));
    return words.every((w) => all.includes(w));
  });
}

export interface KnownAccount {
  site: string;
  login: string;
  id: string;
  company: string;
}

/** Which account the applicant has on each site: the latest application's word where two say different things. */
export function accounts(records: readonly ApplicationRecord[]): KnownAccount[] {
  const out = new Map<string, KnownAccount>();
  for (const r of [...records].sort((a, b) => (b.people?.updatedAt ?? 0) - (a.people?.updatedAt ?? 0))) {
    const login = r.people?.login.trim();
    if (!login) continue;
    const site = r.host.replace(/^www\./, '');
    const key = `${site || r.company} ${plain(login)}`;
    if (!out.has(key)) out.set(key, { site, login, id: r.id, company: r.company });
  }
  return [...out.values()].sort((a, b) => (a.site || a.company).localeCompare(b.site || b.company));
}
