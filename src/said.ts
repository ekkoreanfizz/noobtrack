/** What went wrong, in French: the network's own words (« fetch failed », « Failed to fetch », « ENOTFOUND »…) are never shown. */
export function said(e: unknown, other = 'réseau indisponible'): string {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  if (!m) return other;
  if (/fetch|network|socket|terminated|abort|time ?out|timed|certificate/i.test(m) || /\bE[A-Z]{4,}\b/.test(m)) return 'pas de réponse, réessaie dans un moment';
  return m;
}
