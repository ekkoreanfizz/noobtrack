/** "2 introuvables": hover (or focus) shows which lines had no price, and what to do. */
export default function MissingQuotes({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <span tabIndex={0} className="group relative cursor-help underline decoration-dotted underline-offset-2 outline-none">
      {names.length} introuvable{names.length > 1 ? 's' : ''}
      <span role="tooltip" className="pointer-events-none invisible absolute left-0 top-full z-30 mt-1.5 w-max max-w-[340px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs text-ink no-underline opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100">
        <span className="mb-1 block font-semibold">Cours non trouvé pour :</span>
        {names.map((n) => <span key={n} className="block">• {n}</span>)}
        <span className="mt-1.5 block text-ink-muted">Le dernier cours connu est gardé. Vérifie le ticker de la ligne (menu ··· › Modifier le titre), ou saisis le cours à la main.</span>
      </span>
    </span>
  );
}
