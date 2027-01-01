interface Props { version: string | null; code: string; onCode: (v: string) => void; error: string | null; onInstall: () => void }

/** The version's code, asked before installing: Claude gives it in the person's project, so a false version put on GitHub has the wrong one. */
export default function UpdateCode({ version, code, onCode, error, onInstall }: Props) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onInstall(); }} className="basis-full text-[13px] text-ink">
      <label htmlFor="code-version" className="font-medium">Code de la version {version}</label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input id="code-version" autoFocus autoComplete="off" spellCheck={false} value={code} onChange={(e) => onCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" className="input-base w-60 tabular-nums" />
        <button type="submit" disabled={code.replace(/[\s\-–—]/g, '').length !== 16} className="btn-primary text-xs disabled:opacity-50">{error ? 'Réessayer' : 'Installer'}</button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-accent-red">Pas installée : {error}.</p>}
      <p className="mt-1.5 text-ink-muted">Claude te le donne dans ton projet. Un code lu ailleurs, même dans les nouveautés, ne prouve rien.</p>
    </form>
  );
}
