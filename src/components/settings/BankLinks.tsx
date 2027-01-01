import { useEffect, useRef, useState } from 'react';
import type { AppState } from '@/types';
import { answerBank, appOf, askBank, BankError, cutBank, daysLeft, dropKey, findBanks, isOver, keepKey, linksPossible, listBanks, readBank, RETURN_URL, saveLinks, sayBank, shownName, useLinks, type Bank, type BankLink } from '@/bankLink';
import { card, Head, row, Switch } from '@/components/settings/parts';
import { plural } from '@/format';

const SHOWN = 6;
const link = 'font-medium text-brand hover:underline', muted = 'text-[12.5px] text-ink-muted', field = 'w-full rounded-lg border border-line bg-bg-input px-3 py-2 text-[14px] text-ink';
const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const when = (t: number) => { const d = new Date(t), h = `${d.getHours()}\u00a0h\u00a0${String(d.getMinutes()).padStart(2, '0')}`; return d.toDateString() === new Date().toDateString() ? `aujourd’hui à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`; };
const Go = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer" className={link}>{children}</a>;

/** « Lire tes banques automatiquement »: one switch, the banks linked, a search to add one. Nothing leaves the app before the user gives the key. */
export default function BankLinks({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const b = useLinks(), possible = linksPossible();
  const [banks, setBanks] = useState<Bank[] | null>(null), [typed, setTyped] = useState(''), [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [cutting, setCutting] = useState(''), [left, setLeft] = useState(false);
  const now = useRef({ state, set });
  now.current = { state, set };
  const ready = b.on && !!b.app;
  useEffect(() => {
    if (!ready || banks) return;
    let here = true;
    listBanks().then((l) => here && setBanks(l), (e: unknown) => here && setError(sayBank(e)));
    return () => { here = false; };
  }, [ready, banks]);
  const act = async (what: string, fn: () => Promise<unknown>) => { setBusy(what); setError(''); try { await fn(); } catch (e) { setError(sayBank(e)); } finally { setBusy(''); } };
  const read = (name: string) => readBank(name, () => now.current.state, (fn) => now.current.set(fn));
  const key = (f?: File) => f && act('cle', async () => { const app = appOf(f.name); if (!app) throw new BankError('CLE'); await keepKey(app, await f.text()); });
  const add = (bank: Bank) => act(bank.name, async () => { await askBank(bank); setTyped(''); setPasted(''); });
  const again = (name: string) => act(name, async () => { const all = banks ?? await listBanks(), bank = all.find((x) => x.name === name); setBanks(all); if (!bank) throw new BankError('WRONG_ASPSP_PROVIDED'); await askBank(bank); setPasted(''); });
  const answer = () => act('reponse', async () => { const name = b.asking!.bank; await answerBank(pasted); setPasted(''); await read(name); });
  const found = banks ? findBanks(banks, typed).filter((x) => !b.links.some((l) => l.name === x.name)) : [];

  const status = (l: BankLink) => {
    if (busy === l.name) return 'Lecture en cours…';
    if (isOver(l)) return 'Accord terminé : plus rien n’est lu';
    if (l.failed) return sayBank(l.failed.code);
    return l.last ? `À jour · ${when(l.last.at)}, ${l.last.added ? plural(l.last.added, 'nouvelle opération', 'nouvelles opérations') : 'rien de nouveau'}` : 'Première lecture en cours…';
  };
  return (
    <section className={card} aria-label="Lire tes banques automatiquement">
      <Head title="Lire tes banques automatiquement" right={<Switch label="Lire tes banques" on={b.on && possible} disabled={!possible} onChange={(on) => { setError(''); saveLinks((x) => ({ ...x, on })); }} />} />
      <p className="text-[13px] text-ink-muted">
        {!possible ? 'Fonctionne avec Noobtrack.exe seulement.'
          : b.on ? 'À l’ouverture de l’appli, tes nouvelles opérations arrivent dans le Budget. Lecture seule : aucun virement possible.'
          : b.links.length ? 'Éteint : plus rien n’est lu. L’accord donné à ta banque court toujours ; rallume pour le couper.'
          : 'Éteint. Tu déposes tes relevés dans le Budget, comme d’habitude.'}
      </p>
      {b.on && possible && !b.app && (
        <>
          <p className="mt-3 text-[13px] font-medium text-ink">À faire une seule fois, sur ton ordinateur</p>
          <ol className="mt-1 list-decimal space-y-2 pl-5 text-[13px] text-ink-muted">
            <li>Crée ton compte gratuit chez <Go href="https://enablebanking.com/sign-in/">Enable Banking</Go>, le service qui lit les comptes. Active aussi sa double authentification, dans ton profil.</li>
            <li>Dans <Go href="https://enablebanking.com/cp/applications">tes applications</Go>, ajoutes-en une : choisis « Production » et laisse ton navigateur créer la clé. Comme adresse de retour, mets <span className="select-all font-medium text-ink">{RETURN_URL}</span>. Un fichier .pem se télécharge : c’est ta clé.</li>
            <li>Sur cette application, clique sur « Activate by linking accounts » et relie ta banque.</li>
            <li>Dépose la clé ici. Elle est rangée dans tes données chiffrées. Efface ensuite le fichier de tes téléchargements.</li>
          </ol>
          <label className={`btn-primary mt-3 inline-flex cursor-pointer text-[13px] ${busy ? 'opacity-60' : ''}`}>{busy === 'cle' ? 'Vérification…' : 'Choisir la clé (.pem)'}
            <input type="file" accept=".pem" className="sr-only" aria-label="Clé Enable Banking" disabled={!!busy} onChange={(e) => { void key(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </>
      )}
      {ready && possible && (
        <>
          {b.links.map((l) => (
            <div key={l.name} className={row}>
              <span className="min-w-0">{shownName(l.name)}
                <span className={`block ${muted}`}>{status(l)}</span>
                {!isOver(l) && <span className={`block ${muted}`}>Accord valable jusqu’au {date(l.until)}{daysLeft(l) < 10 ? ', bientôt à renouveler' : ''}</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 text-[13px]">
                {isOver(l) || daysLeft(l) < 10 ? <button type="button" disabled={!!busy} onClick={() => void again(l.name)} className={link}>Renouveler</button>
                  : l.failed && <button type="button" disabled={!!busy} onClick={() => void act(l.name, () => read(l.name))} className={link}>Réessayer</button>}
                {cutting === l.name ? (
                  <span className="flex gap-3"><button type="button" onClick={() => setCutting('')} className="font-medium text-ink-muted hover:text-ink">Garder</button>
                    <button type="button" disabled={!!busy} onClick={() => void act('couper', () => cutBank(l.name)).then(() => setCutting(''))} className="font-medium text-accent-red hover:underline">Oui, couper</button></span>
                ) : <button type="button" disabled={!!busy} onClick={() => setCutting(l.name)} className="font-medium text-accent-red hover:underline">Couper l’accès</button>}
              </span>
            </div>
          ))}
          {b.asking ? (
            <div className="pt-3">
              <p className="text-[13px] font-medium text-ink">Donner ton accord : {shownName(b.asking.bank)}</p>
              <ol className="mt-1 list-decimal space-y-2 pl-5 text-[13px] text-ink-muted">
                <li><Go href={b.asking.url}>Ouvrir le site de ta banque</Go> et accepte la lecture. L’appli ne voit ni ton identifiant ni ton mot de passe.</li>
                <li>À la fin, une page ne s’ouvre pas : c’est normal. Copie toute son adresse, en haut du navigateur, et colle-la ici.</li>
              </ol>
              <input aria-label="Adresse de la page" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="https://localhost/noobtrack?…" autoComplete="off" spellCheck={false} className={`mt-2 ${field}`} />
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" disabled={!!busy} onClick={() => { setError(''); saveLinks((x) => ({ ...x, asking: undefined })); }} className="btn-ghost text-[13px]">Annuler</button>
                <button type="button" disabled={!!busy || !pasted.trim()} onClick={() => void answer()} className="btn-primary text-[13px] disabled:opacity-40">{busy === 'reponse' ? 'Lecture…' : 'Valider'}</button>
              </div>
            </div>
          ) : (
            <div className="pt-3">
              <label className="text-[13px] font-medium text-ink">Ajouter une banque
                <input type="search" value={typed} disabled={!banks} onChange={(e) => setTyped(e.target.value)} placeholder={banks ? 'Cherche ta banque' : 'Chargement de la liste…'} autoComplete="off" className={`mt-1.5 font-normal ${field}`} /></label>
              {found.slice(0, SHOWN).map((x) => (
                <div key={x.name} className={row}>
                  <span>{shownName(x.name)}{x.recent && <span className={`block ${muted}`}>Liaison récente chez Enable Banking, encore peu utilisée</span>}</span>
                  <button type="button" disabled={!!busy} onClick={() => void add(x)} className={`shrink-0 text-[13px] ${link}`}>{busy === x.name ? 'Un instant…' : 'Ajouter'}</button>
                </div>
              ))}
              {found.length > SHOWN && <p className={`pt-2 ${muted}`}>Et {plural(found.length - SHOWN, 'autre')} : précise le nom.</p>}
              {banks && typed.trim() && !found.length && <p className="pt-2 text-[13px] text-ink-muted">{findBanks(banks, typed).length ? 'Cette banque est déjà ajoutée.' : 'Pas dans la liste. Dépose son relevé dans le Budget.'}</p>}
            </div>
          )}
          <p className="mt-3 text-[13px] text-ink-muted">La lecture passe par Enable Banking. Relie chaque nouvelle banque à <Go href="https://enablebanking.com/cp/applications">ton application</Go> avant de l’ajouter ici. Ta clé reste dans tes données chiffrées, sur ce PC.</p>
          <div className="mt-2 flex items-center gap-3 text-[13px]">
            {cutting === ' cle' ? (
              <><span className="text-ink">{b.links.length ? 'Couper toutes tes banques et effacer la clé ?' : 'Effacer la clé ?'}</span>
                <button type="button" onClick={() => setCutting('')} className="font-medium text-ink-muted hover:text-ink">Garder</button>
                <button type="button" disabled={!!busy} onClick={() => void act('cle', async () => { setLeft(!await dropKey()); setBanks(null); setCutting(''); })} className="font-medium text-accent-red hover:underline">Oui, tout effacer</button></>
            ) : <button type="button" disabled={!!busy} onClick={() => setCutting(' cle')} className="font-medium text-ink-muted hover:text-ink">Retirer ma clé</button>}
          </div>
        </>
      )}
      {left && <p role="alert" className="mt-3 rounded-lg bg-accent-red/10 px-3 py-2 text-[13px] text-ink">La clé est effacée : l’appli ne peut plus rien lire. Un accord n’a pas pu être fermé à distance. Ferme-le <Go href="https://enablebanking.com/data-sharing-consents/">chez Enable Banking</Go>.</p>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-accent-red/10 px-3 py-2 text-[13px] text-accent-red">{error}</p>}
    </section>
  );
}
