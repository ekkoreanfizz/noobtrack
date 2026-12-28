/** Small « ? » with its explanation on hover. */
export default function Help({ text }: { text: string }) {
  return <span title={text} aria-label={text} className="ml-1 inline-grid h-4 w-4 cursor-help place-items-center rounded-full border border-line align-middle text-[10.5px] font-medium text-ink-muted">?</span>;
}
