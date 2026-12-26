import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Avatar } from '@/components/resources/Person';
import type { Author } from '@/feeds';
import { IDEAS, type Channel } from '@/follows';

export interface Follows { channels: Channel[]; authors: Author[]; add: (x: { channel?: Channel; author?: Author }) => void; remove: (key: string) => void }

/** Who to follow: an address to paste, or ideas to pick. In the « Ajouter » window, and on the page itself while nobody is followed. */
export default function AddPerson({ follows }: { follows: Follows }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const has = (key: string) => follows.channels.some((c) => c.id === key) || follows.authors.some((a) => a.url === key);
  const add = async () => {
    if (!url.trim() || busy) return;
    setBusy(true); setNote(null);
    try {
      const r = await fetch('/api/chaine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      const j = await r.json() as { name?: string; id?: string; feed?: string; error?: string };
      const key = j.id ?? j.feed;
      j.name = IDEAS.find((x) => (x.channel?.id ?? x.author?.url) === key)?.name ?? j.name;
      if (!j.name || !key) setNote({ ok: false, text: j.error ?? 'Cette adresse n’a pas pu être lue. Réessaie dans quelques minutes.' });
      else if (has(key)) setNote({ ok: true, text: `Tu suis déjà ${j.name}.` });
      else {
        follows.add(j.id ? { channel: { name: j.name, id: j.id } } : { author: { name: j.name, url: key } });
        setUrl(''); setNote({ ok: true, text: `${j.name} est dans ta liste.` });
      }
    } catch { setNote({ ok: false, text: 'Cette adresse n’a pas pu être lue. Réessaie dans quelques minutes.' }); }
    setBusy(false);
  };
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); add(); }}>
        <label className="block text-[13.5px] font-semibold text-ink" htmlFor="suivre-adresse">Colle l’adresse de sa chaîne YouTube ou de son Substack</label>
        <div className="mt-2 flex gap-2">
          <input id="suivre-adresse" value={url} onChange={(e) => { setUrl(e.target.value); setNote(null); }} placeholder="youtube.com/@nom ou nom.substack.com" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-xl border-[1.5px] border-line-strong/60 bg-bg-input px-3 py-2 text-[13.5px] text-ink" />
          <button type="submit" disabled={!url.trim() || busy} className="btn-primary shrink-0 rounded-full px-5 py-2 text-[13px] disabled:opacity-40">{busy ? 'Recherche…' : 'Ajouter'}</button>
        </div>
      </form>
      {note && <p role="status" className={`mt-2 rounded-lg px-3 py-2 text-[13px] text-ink ${note.ok ? 'bg-gain/15' : 'bg-warn-bg'}`}>{note.text}</p>}
      <h3 className="mb-1 mt-5 text-[14px] font-semibold text-ink">Des idées pour commencer</h3>
      <ul>
        {IDEAS.map((x, i) => {
          const key = x.channel?.id ?? x.author!.url, on = has(key);
          return (
            <li key={key} className="flex items-center gap-3 border-t border-line py-3">
              <Avatar person={{ key, name: x.name, tone: i }} size={44} />
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-ink">{x.name}</span><span className="block text-[12.5px] text-ink-muted">{x.what}</span><span className="block text-[12.5px] text-ink-muted">{x.more}</span></span>
              <button type="button" aria-pressed={on} aria-label={on ? `Ne plus suivre ${x.name}` : `Suivre ${x.name}`} title={on ? 'Clique pour ne plus suivre' : undefined} onClick={() => (on ? follows.remove(key) : follows.add(x))}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] px-4 py-1.5 text-[13px] font-semibold ${on ? 'border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover' : 'border-brand bg-brand text-on-brand hover:opacity-90'}`}>{on ? <Check size={13} /> : <Plus size={13} />}{on ? 'Suivi' : 'Suivre'}</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
