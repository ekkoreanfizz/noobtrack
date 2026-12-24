export const MIN_LENGTH = 10;
const COMMON = ['motdepasse', 'password', 'azertyuiop', 'qwertyuiop', '1234567890', '0123456789', 'noobitracker', 'noobtrack', 'bonjour'];

/** Why this password is refused, or null. Someone who has the file can try passwords for as long as they like: the length is what counts. */
export function passwordProblem(p: string): string | null {
  if (p.length < MIN_LENGTH) return `Encore ${MIN_LENGTH - p.length} caractère${MIN_LENGTH - p.length > 1 ? 's' : ''} au moins.`;
  const plain = p.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  if (new Set(p).size < 5) return 'Trop répétitif : utilise des caractères plus variés.';
  const rest = COMMON.reduce((s, c) => s.split(c).join(''), plain);
  if (rest.length < 5 && plain.length >= 5 && rest !== plain) return 'Trop facile à deviner. Prends plutôt 3 ou 4 mots au hasard.';
  return null;
}

/** The name under which a password manager files the password. */
export const APP_NAME = 'Noobitracker';
