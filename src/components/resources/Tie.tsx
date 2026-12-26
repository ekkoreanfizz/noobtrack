import { Eye, Star } from 'lucide-react';
import type { Tie } from '@/useMine';

type Known = Exclude<Tie, null>;
export const TIE_WORDS: Record<Known, string> = { mine: 'Dans tes titres', watch: 'Dans ta watchlist' };
/** Two plain colours, the same everywhere in « Ressources »: brown for a held title, blue for a followed one. */
const FILL: Record<Known, string> = { mine: 'bg-brand text-on-brand', watch: 'bg-accent-blue text-white dark:text-bg-base' };
export const TIE_FRAME: Record<Known, string> = { mine: 'border-brand', watch: 'border-accent-blue' };

const Icon = ({ tie, size }: { tie: Known; size: number }) => (tie === 'mine' ? <Star size={size} fill="currentColor" aria-hidden="true" /> : <Eye size={size} aria-hidden="true" />);

/** Full-width strip at the top of a card. */
export const TieStrip = ({ tie }: { tie: Known }) => <span className={`flex w-full items-center gap-1.5 px-3.5 py-1 text-[12px] font-semibold ${FILL[tie]}`}><Icon tie={tie} size={12} />{TIE_WORDS[tie]}</span>;
/** The same, as a small label next to a name. */
export const TieBadge = ({ tie, short, count }: { tie: Known; short?: boolean; /** « 2 à toi » in place of the words. */ count?: number }) => (
  <span title={TIE_WORDS[tie]} className={`inline-flex shrink-0 items-center gap-1 rounded-full py-px text-[11.5px] font-semibold ${short ? 'px-1.5' : 'px-2'} ${FILL[tie]}`}><Icon tie={tie} size={10} />{count ? `${count} ${tie === 'mine' ? 'à toi' : count > 1 ? 'suivis' : 'suivi'}` : !short && TIE_WORDS[tie]}</span>
);
