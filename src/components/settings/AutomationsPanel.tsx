import { useEffect, useState, type ReactNode } from 'react';
import type { AppState } from '@/types';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import ContractImport from '@/components/ContractImport';
import { EVERY, eveningPlan, eveningPossible, markRead, openFolder, saveAutomations, statementPdf, testNotification, turnEvening, useAutomations, useStatements, type StatementFile } from '@/automations';
import { getDaily } from '@/useDaily';
import UpdateCard from '@/components/UpdateCard';
import { useTheme } from '@/theme';
import { plural } from '@/format';

const card = `${DASH_FRAME} p-6`;
function Switch({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition disabled:opacity-40 ${on ? 'bg-brand' : 'bg-line-strong'}`}>
      <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${on ? 'right-[3px]' : 'left-[3px]'}`} />
    </button>
  );
}
const Head = ({ title, right }: { title: string; right: ReactNode }) => <div className="flex items-center justify-between gap-3 pb-1"><h2 className="text-[15px] font-semibold text-ink">{title}</h2>{right}</div>;
const pick = 'num rounded-lg border border-line bg-bg-input px-2 py-1 text-[13px] text-ink';
/** Pages the app can open on. */
const START = [['dashboard', 'Vue d’ensemble'], ['savings', 'Épargne'], ['investments', 'Investissements'], ['realestate', 'Immobilier'], ['budget', 'Budget'], ['tax', 'Fiscalité'], ['bilan', 'Bilan']];
const row = 'flex items-center justify-between gap-4 border-b border-line py-3 text-[14px] text-ink';

/** Réglages › Général: daily use, the evening check, how often the prices are read, the statements folder, the month's report. */
export default function AutomationsPanel({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const a = useAutomations(), { appearance: ap, setAppearance } = useTheme();
  const { possible: folderOk, folder, files, refresh } = useStatements();
  const [can, setCan] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [check, setCheck] = useState<{ file: StatementFile; pdf: File } | null>(null);
  useEffect(() => { void eveningPossible().then(setCan); }, []);
  const contract = state.brokerEnvelopes.some((e) => e.kind === 'PER' || e.kind === 'Assurance Vie');
  const act = async (fn: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); if (done) setMsg({ ok: true, text: done }); } catch { setMsg({ ok: false, text: failed }); } finally { setBusy(false); }
  };
  const evening = (on: boolean) => act(async () => turnEvening(on, eveningPlan(state, on ? await getDaily(state).catch(() => null) : null, a)),
    on ? 'C’est activé : un coup d’œil aux cours chaque soir à 18 h 30, ou dès que ton PC est rallumé.' : 'C’est coupé, et la liste de tes alertes est effacée de ton dossier.', 'Windows a refusé. Réessaie, ou redémarre l’appli.');
  const open = async (f: StatementFile) => act(async () => { setCheck({ file: f, pdf: await statementPdf(f) }); }, '', 'Ce fichier n’a pas pu être ouvert.');
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
      <section className={card} aria-label="Au quotidien">
        <Head title="Au quotidien" right={null} />
        <label className={row}><span>Page au démarrage</span>
          <select value={ap.startPage} onChange={(e) => setAppearance({ startPage: e.target.value })} className={pick}>
            {START.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
        <div className={row}><span>Montants dans le menu, à côté du nom des pages</span><Switch label="Montants dans le menu" on={ap.menuAmounts} onChange={(v) => setAppearance({ menuAmounts: v })} /></div>
        <label className={`${row} border-b-0 pb-0`}><span>Actualiser les cours<span className="block text-[12.5px] text-ink-muted">{a.every ? 'À l’ouverture, puis pendant les heures de Bourse' : 'Ensuite, c’est toi qui actualises avec le bouton'}</span></span>
          <select aria-label="Actualiser les cours" value={a.every} onChange={(e) => saveAutomations({ every: Number(e.target.value) })} className={pick}>
            {EVERY.map((v) => <option key={v} value={v}>{v === 60 ? 'toutes les heures' : v ? `toutes les ${v}\u00a0min` : 'à l’ouverture seulement'}</option>)}
          </select></label>
      </section>
      <section className={card} aria-label="Le soir, même appli fermée">
        <Head title="Le soir, même appli fermée" right={<Switch label="Le soir, même appli fermée" on={a.evening} disabled={busy || !can} onChange={(v) => void evening(v)} />} />
        <div className={row}><span>Prévenir quand une alerte de prix est atteinte</span><Switch label="Alertes de prix" on={a.alerts} disabled={!can} onChange={(v) => saveAutomations({ alerts: v })} /></div>
        <label className={row}><span>Prévenir quand une ligne bouge de plus de</span>
          <select value={a.move} disabled={!can} onChange={(e) => saveAutomations({ move: Number(e.target.value) })} className="num rounded-lg border border-line bg-bg-input px-2 py-1 text-[13px] text-ink disabled:opacity-50">
            {[3, 5, 8, 10].map((v) => <option key={v} value={v}>{v}{'\u00a0'}%</option>)}<option value={0}>jamais</option>
          </select></label>
        {msg && <p role="status" className={`mt-3 rounded-lg px-3 py-2 text-[13px] ${msg.ok ? 'bg-gain/10 text-ink' : 'bg-accent-red/10 text-accent-red'}`}>{msg.text}</p>}
        {a.evening && <button type="button" disabled={busy} onClick={() => void act(testNotification, 'Une notification d’essai vient d’être envoyée. Rien en bas de l’écran ? Regarde si Windows est en mode « Ne pas déranger ».', 'La notification n’est pas partie.')} className="btn-ghost mt-3 text-[13px]">Envoyer une notification d’essai</button>}
        <p className="mt-3 text-[13px] text-ink-muted">{can === false ? 'Fonctionne avec Noobtrack.exe sous Windows seulement.' : 'Tes données restent chiffrées. Pour cette vérification, l’appli garde à part, en clair dans ton dossier, le nom de tes titres et tes alertes de prix : jamais tes montants ni tes quantités.'}</p>
        <p className="mt-2 text-[13px] text-ink-muted">Tes alertes se posent sur le graphique d’un titre, avec l’outil « Alerte de prix ». La liste est dans « Mes titres ».</p>
      </section>
      </div>
      <div className="flex flex-col gap-4">
        <section className={card} aria-label="Relevés d’assurance vie et PER">
          <Head title="Relevés d’assurance vie et PER" right={<Switch label="Chercher les relevés" on={a.folder} disabled={!folderOk} onChange={(v) => saveAutomations({ folder: v })} />} />
          <p className="mt-3 text-[13px] text-ink-muted">{folderOk === false ? 'Fonctionne avec Noobtrack.exe seulement.' : 'Dépose tes PDF dans le dossier « releves », à côté de Noobtrack.exe : l’appli les trouve au lancement et te demande de valider.'}</p>
          {folderOk && a.folder && (
            <>
              {files.map((f) => (
                <div key={f.name} className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[14px]">
                  <span className="min-w-0 truncate text-ink" title={f.name}>{f.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => markRead(f)} className="text-[13px] font-medium text-ink-muted hover:text-ink">Ignorer</button>
                    <button type="button" disabled={busy || !contract} title={contract ? undefined : 'Ajoute d’abord ton assurance vie ou ton PER dans Investissements'} onClick={() => void open(f)} className="btn-primary py-1.5 text-[13px]">Vérifier</button>
                  </span>
                </div>
              ))}
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[13px]">
                <span className="text-ink-muted" title={folder}>{files.length ? `${plural(files.length, 'relevé')} à vérifier` : 'Aucun nouveau relevé'}</span>
                <button type="button" onClick={() => void openFolder().then(refresh, () => {})} className="font-medium text-brand hover:underline">Ouvrir le dossier ›</button>
              </div>
            </>
          )}
        </section>
        <section className={card} aria-label="Bilan du mois en PDF">
          <Head title="Bilan du mois en PDF" right={<Switch label="Bilan du mois" on={a.monthly} onChange={(v) => saveAutomations({ monthly: v })} />} />
          <p className="mt-3 text-[13px] text-ink-muted">Prêt le 1er de chaque mois, dans la page Bilan : l’appli te le rappelle sur la Vue d’ensemble, il ne reste qu’à l’enregistrer.</p>
        </section>
        <UpdateCard />
      </div>
      {check && <ContractImport open state={state} set={set} first={check.pdf} onDone={() => markRead(check.file)} onClose={() => setCheck(null)} />}
    </div>
  );
}
