/** A small « ? » next to a notion: its precise definition and how to read it, in the hover bubble. */
export default function Help({ text, onBand }: { text: string; /** On the coloured band: light. */ onBand?: boolean }) {
  return (
    <span role="img" aria-label={text} title={text}
      className={`ml-1 inline-grid h-[15px] w-[15px] cursor-help place-items-center rounded-full border align-[1px] text-[10px] font-semibold leading-none ${onBand ? 'border-white/40 text-[#e9dccd] hover:bg-white/15 hover:text-white' : 'border-line-strong/70 text-ink-muted hover:bg-bg-hover hover:text-ink'}`}>?</span>
  );
}
