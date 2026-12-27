import { Panel } from '@/components/ui';
import { useTheme, ACCENTS, SECONDARIES, FONTS, DEFAULT_APPEARANCE } from '@/theme';


/** Appearance: theme, fonts, main and second colours. */
export default function ThemePanel() {
  const { appearance: ap, setAppearance } = useTheme();
  const Seg = <T extends string>({ value, opts, on, label }: { value: T; opts: { v: T; label: string }[]; on: (v: T) => void; label: string }) => (
    <div role="radiogroup" aria-label={label} className="grid max-w-[420px] gap-1 rounded-xl bg-bg-hover p-1 text-sm" style={{ gridTemplateColumns: `repeat(${opts.length}, 1fr)` }}>
      {opts.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => on(o.v)}
          className={`rounded-lg py-1.5 transition ${value === o.v ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
  const Row = ({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) => (
    <div className="grid gap-x-6 gap-y-2 border-t border-line py-4 first:border-0 sm:grid-cols-[260px_minmax(0,1fr)] sm:items-center">
      <div><div className="font-semibold text-ink">{title}</div><div className="text-[12.5px] text-ink-muted">{sub}</div></div>
      <div>{children}</div>
    </div>
  );
  return (
    <Panel title="Apparence" subtitle="Tout s’applique tout de suite, et seulement sur cet appareil." bodyClass="px-5 pb-3">
      <Row title="Thème" sub="Auto suit le réglage de ton appareil.">
        <Seg label="Thème" value={ap.theme} on={(v) => setAppearance({ theme: v })} opts={[{ v: 'light', label: 'Clair' }, { v: 'dark', label: 'Sombre' }, { v: 'auto', label: 'Auto' }]} />
      </Row>
      <Row title="Couleur principale" sub="Boutons, liens, menu, ta courbe et ta barre d’objectif. Les gains restent verts et les pertes rouges.">
        <div role="radiogroup" aria-label="Couleur principale" className="flex flex-wrap items-start gap-3">
          {ACCENTS.map((a) => {
            const on = !ap.primary && ap.accent === a.id;
            return (
              <button key={a.id} role="radio" aria-checked={on} onClick={() => setAppearance({ accent: a.id, primary: undefined })}
                className={`flex flex-col items-center gap-1.5 text-xs ${on ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                <span className="h-10 w-10 rounded-full" style={{ background: a.light, boxShadow: on ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${a.light}` : 'none' }} />
                {a.label}
              </button>
            );
          })}
          <ColorPick label="Autre…" value={ap.primary} fallback={ACCENTS.find((a) => a.id === ap.accent)?.light ?? '#6B4A32'} onPick={(hex) => setAppearance({ primary: hex })} />
        </div>
      </Row>
      <Row title="Couleur secondaire" sub="Ce qu’on compare à toi (indice), 2ᵉ part des camemberts, revenus du flux du budget.">
        <div>
          <div role="radiogroup" aria-label="Couleur secondaire" className="flex flex-wrap items-start gap-3">
            {SECONDARIES.map((c, i) => {
              const on = (ap.secondary ?? SECONDARIES[0].hex).toLowerCase() === c.hex.toLowerCase();
              return (
                <button key={c.id} role="radio" aria-checked={on} onClick={() => setAppearance({ secondary: i === 0 ? undefined : c.hex })}
                  className={`flex flex-col items-center gap-1.5 text-xs ${on ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                  <span className="h-10 w-10 rounded-full" style={{ background: c.hex, boxShadow: on ? `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${c.hex}` : 'none' }} />
                  {c.label}
                </button>
              );
            })}
            <ColorPick label="Autre…" value={ap.secondary && !SECONDARIES.some((c) => c.hex.toLowerCase() === ap.secondary!.toLowerCase()) ? ap.secondary : undefined} fallback={ap.secondary ?? SECONDARIES[0].hex} onPick={(hex) => setAppearance({ secondary: hex })} />
          </div>
          <div className="mt-3 flex items-end gap-4 text-xs text-ink-muted" aria-hidden="true">
            {[[60, 48], [30, 38], [74, 66]].map(([a, b], i) => (
              <span key={i} className="flex items-end gap-1"><span className="w-3 rounded-t bg-brand" style={{ height: a / 2 }} /><span className="w-3 rounded-t bg-second" style={{ height: b / 2 }} /></span>
            ))}
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Toi</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-second" />Indice comparé</span>
          </div>
        </div>
      </Row>
      <Row title="Police" sub="Titres et grands montants, et texte courant.">
        <div role="radiogroup" aria-label="Police" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
          {FONTS.map((f) => (
            <button key={f.id} role="radio" aria-checked={ap.font === f.id} onClick={() => setAppearance({ font: f.id })}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${ap.font === f.id ? 'border-brand bg-brand-glow' : 'border-line hover:border-line-strong'}`}>
              <span className="block text-[22px] font-semibold leading-tight text-ink" style={{ fontFamily: f.display }}>119 339 €</span>
              <span className="block text-sm font-medium text-ink" style={{ fontFamily: f.body }}>{f.label}</span>
              <span className="block text-[11.5px] text-ink-muted" style={{ fontFamily: f.body }}>{f.sub}</span>
            </button>
          ))}
        </div>
      </Row>
      <Row title="Taille du texte" sub="Agrandit toute l’appli, chiffres compris.">
        <Seg label="Taille du texte" value={ap.textSize} on={(v) => setAppearance({ textSize: v })} opts={[{ v: 'small', label: 'Petite' }, { v: 'normal', label: 'Normale' }, { v: 'large', label: 'Grande' }]} />
      </Row>
      <Row title="Cacher les montants" sub="Comme l’œil en haut du menu ; la flèche à côté choisit où. Survole un montant pour le voir.">
        <Switch label="Cacher les montants" on={ap.discreet} onChange={(v) => setAppearance({ discreet: v })} />
      </Row>
      <Row title="Montants dans le menu" sub="À gauche, à côté du nom de chaque page (sur ordinateur).">
        <Switch label="Montants dans le menu" on={ap.menuAmounts} onChange={(v) => setAppearance({ menuAmounts: v })} />
      </Row>
      <Row title="Page au démarrage" sub="La page qui s’ouvre quand tu lances l’appli.">
        <select value={ap.startPage} onChange={(e) => setAppearance({ startPage: e.target.value })} className="input-base min-w-[220px]">
          {[['dashboard', 'Vue d’ensemble'], ['savings', 'Épargne'], ['investments', 'Investissements'], ['realestate', 'Immobilier'], ['budget', 'Budget'], ['tax', 'Fiscalité'], ['bilan', 'Bilan']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Row>
      <div className="flex justify-end border-t border-line pt-3">
        <button onClick={() => setAppearance({ ...DEFAULT_APPEARANCE })} className="text-[13px] font-semibold text-brand hover:underline">Revenir aux réglages d’origine</button>
      </div>
    </Panel>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-5 w-9 rounded-full transition ${on ? 'bg-brand' : 'border border-line bg-bg-hover'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

/** Free colour choice: a round swatch opening the system colour picker. */
function ColorPick({ label, value, fallback, onPick }: { label: string; value?: string; fallback: string; onPick: (hex: string) => void }) {
  return (
    <label className={`flex cursor-pointer flex-col items-center gap-1.5 text-xs ${value ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
      <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-dashed border-line-strong"
        style={value ? { background: value, borderStyle: 'solid', boxShadow: `0 0 0 2px rgb(var(--bg-card)), 0 0 0 4px ${value}` } : undefined}>
        {!value && <span className="text-lg leading-none text-ink-muted">+</span>}
        <input type="color" aria-label={`${label} : choisir une couleur`} value={value ?? fallback} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      {label}
    </label>
  );
}
