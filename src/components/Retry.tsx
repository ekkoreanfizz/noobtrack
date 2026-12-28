import { retryAll } from '@/useRetry';

/** « Réessayer » after a message that says a reading failed. `onBand`: on a brown band. */
export default function Retry({ onBand = false }: { onBand?: boolean }) {
  return <button type="button" onClick={retryAll} className={`font-medium ${onBand ? 'text-white underline' : 'text-brand hover:underline'}`}>Réessayer</button>;
}
