const say = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', o).replace(/\b1 (?=\p{L})/u, '1er ');
export const longDay = (iso: string) => say(iso, { weekday: 'long', day: 'numeric', month: 'long' });
export const weekDay = (iso: string) => say(iso, { weekday: 'short', day: 'numeric', month: 'short' });
export const shortDay = (iso: string) => say(iso, { day: 'numeric', month: 'short' });
export const plainDay = (iso: string) => say(iso, { day: 'numeric', month: 'long' });
