/** Under the page: the cards the user hid, so that none is forgotten. */
export default function HiddenCards({ names, onEdit }: { names: string[]; onEdit: () => void }) {
  if (!names.length) return null;
  const s = names.length > 1 ? 's' : '';
  return (
    <p className="text-center text-[12.5px] text-ink-muted">
      {names.length} carte{s} masquée{s} ({names.join(', ')}) ·{' '}
      <button type="button" onClick={onEdit} className="font-semibold text-brand hover:underline">Personnaliser</button>
    </p>
  );
}
