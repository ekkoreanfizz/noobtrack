/** A small « ? » next to a notion: its precise definition and how to read it, in the hover bubble. */
export default function Help({ text }: { text: string }) {
  return (
    <span role="img" aria-label={text} title={text}
      className="ml-1 inline-grid h-[15px] w-[15px] cursor-help place-items-center rounded-full border border-line-strong/70 align-[1px] text-[10px] font-semibold leading-none text-ink-muted hover:bg-bg-hover hover:text-ink">?</span>
  );
}
