/** Words of the label next to a title: the strongest reason only. Being near an old level is too common to be one. */
const SAYS: [RegExp, string][] = [
  [/passée au-dessus de la 200/, 'Tendance repassée à la hausse'], [/passée sous la 200/, 'Tendance repassée à la baisse'],
  [/survendu/, 'Très forte baisse récente'], [/suracheté/, 'Très forte hausse récente'], [/^volume/, 'Échanges inhabituels'],
];
const NEAR = 7;

/** « Résultats jeudi » in the week before them, else the first real sign; null when there is none. */
export function badgeOf(signals: string[], results: string | undefined, today: string): string | null {
  if (results) {
    const days = Math.round((Date.parse(results) - Date.parse(today)) / 864e5);
    if (days === 0) return 'Résultats aujourd’hui';
    if (days === 1) return 'Résultats demain';
    if (days > 1 && days < NEAR) return `Résultats ${new Date(`${results}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' })}`;
  }
  for (const [is, words] of SAYS) if (signals.some((s) => is.test(s))) return words;
  return null;
}
