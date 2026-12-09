export const eur = (n: number, digits = 2): string => {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const fixed = abs.toFixed(digits);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  const decPart = dec ? `,${dec}` : '';
  return `${sign}${grouped}${decPart}\u00a0€`;
};

export const eur0 = (n: number): string => eur(n, 0);

export const pct = (n: number, digits = 2): string => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}\u00a0%`;

export const num = (n: number, digits = 2): string => {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  return `${sign}${abs.toFixed(digits)}`;
};

export const uid = (): string =>
  crypto.randomUUID();
