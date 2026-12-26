import type { ReactNode } from 'react';

/** Someone followed: a YouTube channel or a Substack author. `key`: channel id or feed address. */
export interface Person { key: string; name: string; tone: number }
const TONES = ['bg-brand text-on-brand', 'bg-accent-blue text-white dark:text-bg-base', 'bg-accent-teal text-white dark:text-bg-base', 'bg-accent-violet text-white dark:text-bg-base', 'bg-accent-amber text-white dark:text-bg-base'];
/** « Le Podcast de la Bourse » → « PB », « Tradosaure » → « TR ». */
const initials = (name: string) => {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !/^(le|la|les|l|de|du|des|d|et|the)$/i.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
};
export const toneOf = (p: Person) => TONES[p.tone % TONES.length];

export const Avatar = ({ person, size }: { person: Person; size: number }) => (
  <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full font-semibold ${toneOf(person)}`} style={{ width: size, height: size, fontSize: size * 0.34 }}>{initials(person.name)}</span>
);

/** A round button with a name below: someone followed, « Tous » or « Ajouter ». */
export function Round({ label, on, fresh, onClick, children }: { label: string; on?: boolean; /** Something new to see. */ fresh?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="group flex w-[104px] flex-col items-center gap-2 text-center">
      <span className={`relative rounded-full ring-offset-[3px] ring-offset-bg-base transition ${on ? 'ring-[2.5px] ring-brand' : 'group-hover:ring-2 group-hover:ring-line-strong'}`}>{children}
        {fresh && <span title="Du nouveau" className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-[2.5px] border-bg-base bg-gain" />}</span>
      <span className={`line-clamp-2 text-[12.5px] leading-tight ${on ? 'font-semibold text-ink' : 'font-medium text-ink-muted group-hover:text-ink'}`}>{label}</span>
    </button>
  );
}
