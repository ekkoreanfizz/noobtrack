import { useState } from 'react';
import type { AppState, BrokerEnvelope } from '@/types';
import type { ComputedPosition } from '@/positions';
import { Modal } from '@/components/ui';
import Unfold from '@/components/Unfold';
import { eur, eur0, fr, plural } from '@/format';
import { placementTax } from '@/placementTax';
import { appliedRates } from '@/rates';
import { envFxRate } from '@/fx';
import { yearsSince } from '@/envelopeTax';
import { closingValue, CURRENT_ACCOUNT, isOpen, type ClosePart } from '@/closeAccount';

const num = (v: string) => { const n = Number(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const clean = (v: string) => v.replace(/[^\d.,\s]/g, '');
const title = 'border-b-[1.5px] border-line pb-2 text-[14px] font-semibold text-ink';
const row = 'flex items-center justify-between gap-3 border-b border-line-soft py-2 text-[13.5px]';

function Euros({ value, onChange, label, placeholder, className = '' }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; className?: string }) {
  return (
    <label className={`num flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3.5 py-1.5 text-[13.5px] focus-within:border-brand ${className}`}>
      <input value={value} inputMode="decimal" aria-label={label} placeholder={placeholder} onChange={(e) => onChange(clean(e.target.value))}
        className="w-full min-w-0 bg-transparent text-right font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint" />
      <span className="text-ink-muted">€</span>
    </label>
  );
}

/** « Fermer le PEA »: what comes out, what was really received, where it goes. One button notes it all. */
export default function CloseAccount({ state, env, positions, onSave, onClose }: {
  state: AppState; env: BrokerEnvelope; positions: ComputedPosition[];
  onSave: (v: { prices: Record<string, number>; received: number; parts: ClosePart[] }) => void; onClose: () => void;
}) {
  const [typedPrices, setTypedPrices] = useState<Record<string, string>>({});
  const [showPrices, setShowPrices] = useState(false);
  const [got, setGot] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const targets = [
    ...state.savingsAccounts.map((a) => ({ id: `savings:${a.id}`, name: a.name, room: a.ceiling > 0 ? Math.max(0, a.ceiling - a.balance) : Infinity })),
    ...state.brokerEnvelopes.filter((e) => e.id !== env.id && isOpen(e)).map((e) => ({ id: `broker:${e.id}`, name: e.name, room: Infinity })),
    { id: CURRENT_ACCOUNT, name: 'Compte courant', room: Infinity },
  ];
  const [on, setOn] = useState<string[]>([(targets.find((t) => t.room > 0) ?? targets[0]).id]);

  const prices = Object.fromEntries(Object.entries(typedPrices).map(([t, v]) => [t, num(v)]).filter(([, v]) => v));
  const { lines, cash, total } = closingValue(state, env, prices);
  const empty = total < 0.005, received = empty ? 0 : num(got), gap = total - received;

  // An amount typed by hand stays; the others take what is left, up to their ceiling.
  const chosen = on.map((id) => targets.find((t) => t.id === id)!).filter(Boolean);
  let left = received - chosen.reduce((s, t) => s + (typed[t.id] === undefined ? 0 : num(typed[t.id])), 0);
  const parts = chosen.map((t) => {
    if (typed[t.id] !== undefined) return { ...t, text: typed[t.id], amount: num(typed[t.id]) };
    const amount = Math.round(Math.max(0, Math.min(left, t.room)) * 100) / 100;
    left -= amount;
    return { ...t, text: fr(amount), amount };
  });
  const over = parts.find((p) => p.amount > p.room + 0.005);
  const noRate = env.currency === 'USD' && !(envFxRate(env) > 0);
  const error = received > total + 0.005 ? 'C’est plus que le total du compte : corrige d’abord les prix de vente.'
    : over ? `Il ne reste que ${eur(over.room)} de place sur ${over.name}.` : null;
  const ready = !noRate && (empty || (received > 0 && !error && Math.abs(left) < 0.005));

  // Tax on the gains the app knows, at the prices typed. Only a PEA over 5 years old has all of it taken before the money arrives.
  const sold = { ...state, holdings: state.holdings.map((h) => (h.envelopeId === env.id && prices[h.ticker] ? { ...h, price: prices[h.ticker] } : h)) };
  const tax = placementTax(sold, appliedRates(), false).rows.find((r) => r.id === env.id);
  const pea = env.kind === 'PEA' || env.kind === 'PEA-PME', age = yearsSince(env.openedOn);
  const atSource = pea && age !== null && age >= 5;
  const flip = (id: string) => { setOn((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])); setTyped((t) => Object.fromEntries(Object.entries(t).filter(([k]) => k !== id))); };
  const link = 'font-semibold text-brand hover:underline';

  return (
    <Modal open onClose={onClose} title={`Fermer le compte ${env.name}`} maxWidth="max-w-xl">
      <div className="flex flex-col gap-5">
        <section aria-label="Ce qui sort du compte">
          <h3 className={title}>Ce qui sort du compte</h3>
          {positions.length > 0 && <div className={row}>
            <span className="text-ink">{positions.length > 1 ? `${plural(positions.length, 'ligne')} vendues` : '1 ligne vendue'} au dernier cours
              <button type="button" aria-expanded={showPrices} onClick={() => setShowPrices((v) => !v)} className={`ml-2 text-[12.5px] ${link}`}>{showPrices ? 'Replier' : 'Corriger les prix'}</button></span>
            <span className="num font-semibold text-ink">{eur(lines)}</span></div>}
          <Unfold open={showPrices}>
            <div className="border-b border-line-soft py-1 pl-3">
              {positions.map((p) => (
                <div key={p.ticker} className="flex items-center justify-between gap-3 py-1 text-[13px]">
                  <span className="min-w-0 truncate text-ink-muted" title={p.name}>{p.name} · {fr(p.qty, p.qty % 1 ? 4 : 0)}</span>
                  <Euros label={`Prix de vente, ${p.name}`} value={typedPrices[p.ticker] ?? fr(p.price)} onChange={(v) => setTypedPrices((t) => ({ ...t, [p.ticker]: v }))} className="w-[130px]" />
                </div>
              ))}
            </div>
          </Unfold>
          <div className={row}><span className="text-ink">Liquidités</span><span className="num font-semibold text-ink">{eur(cash)}</span></div>
          <div className="flex items-center justify-between gap-3 pt-2"><span className="text-[13.5px] font-semibold text-ink">Total</span><span className="num font-display text-[17px] font-semibold text-ink">{eur(total)}</span></div>
        </section>

        {!empty && <section aria-label="Ce que tu as vraiment reçu">
          <h3 className={title}>Ce que tu as vraiment reçu</h3>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[13.5px]">
            <Euros label="Somme reçue" placeholder="Montant" value={got} onChange={setGot} className="w-[160px]" />
            {received > 0 ? !error && <span className="num text-ink-muted">Impôt et frais : <b className="font-semibold text-ink">{eur(gap)}</b></span>
              : atSource && tax?.tax != null ? <span className="num text-ink-muted">Environ {eur0(total - tax.tax)} après impôt <button type="button" onClick={() => setGot(fr(total - tax.tax!))} className={`ml-1 ${link}`}>Utiliser</button></span>
                : <button type="button" onClick={() => setGot(fr(total))} className={link}>Tout le total</button>}
          </div>
          {tax?.tax != null && <p className="num mt-2 text-[12.5px] text-ink-muted">{atSource ? `Ouvert depuis ${age} ans : ${tax.rate} sur tes gains.`
            : `Impôt sur tes gains : environ ${eur0(tax.tax)} (${tax.rate}). Tout ou partie se paie plus tard, avec ta déclaration.`}</p>}
          {pea && age === null && <p className="mt-2 text-[12.5px] text-ink-muted">Date d’ouverture à renseigner dans « Réglages du compte » pour estimer l’impôt.</p>}
        </section>}

        {!empty && <section aria-label="Où va l’argent">
          <h3 className={title}>Où va l’argent</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {targets.map((t) => { const full = t.room <= 0.005; return (
              <button key={t.id} type="button" aria-pressed={on.includes(t.id)} disabled={full} onClick={() => flip(t.id)}
                title={full ? 'Plafond déjà atteint' : t.id === CURRENT_ACCOUNT ? 'L’appli ne suit pas ce compte : cet argent sortira de ton patrimoine affiché' : undefined}
                className={`rounded-full border-[1.5px] px-3.5 py-1.5 text-[13px] font-semibold disabled:opacity-40 ${on.includes(t.id) ? 'border-brand bg-brand text-on-brand' : 'border-line-strong/60 bg-bg-card text-ink hover:bg-bg-hover'}`}>{t.name}</button>); })}
          </div>
          {received > 0 && !(received > total + 0.005) && <div className="mt-2">
            {parts.map((p) => (
              <div key={p.id} className={row}>
                <span className="text-ink">{p.name}
                  {Number.isFinite(p.room) && Math.abs(p.amount - p.room) < 0.005 && <span className="ml-2 rounded-full bg-warn-bg px-2 py-px text-[12px] font-semibold text-accent-amber">plafond atteint</span>}
                  {p.id === CURRENT_ACCOUNT && <span className="ml-2 text-[12.5px] text-ink-muted">sort de ton patrimoine affiché</span>}</span>
                <Euros label={`Montant pour ${p.name}`} value={p.text} onChange={(v) => setTyped((t) => ({ ...t, [p.id]: v }))} className="w-[140px]" />
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 pt-2 text-[13.5px]"><span className="text-ink-muted">{left < -0.005 ? 'En trop' : 'Reste à placer'}</span>
              <span className={`num font-semibold ${Math.abs(left) > 0.005 ? 'text-accent-red' : 'text-gain'}`}>{eur(Math.abs(left) < 0.005 ? 0 : Math.abs(left))}</span></div>
          </div>}
        </section>}

        {noRate && <p role="alert" className="text-[12.5px] text-accent-red">Le cours du dollar n’a pas encore été lu : réessaie une fois connecté.</p>}
        {error && <p role="alert" className="text-[12.5px] text-accent-red">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Annuler</button>
          <button type="button" disabled={!ready} onClick={() => onSave({ prices, received, parts: parts.map((p) => ({ to: p.id, amount: p.amount })) })} className="btn-primary disabled:opacity-40">Fermer le compte</button>
        </div>
      </div>
    </Modal>
  );
}
