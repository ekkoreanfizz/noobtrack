/** Maquette : combien d'actions montent dans l'indice et dans chaque secteur, et lesquelles portent l'indice. Données posées par la capture. */
export interface Breadth { up: number; down: number; total: number; pct: number; lead: [string, number][]; worst: [string, number][] }
export interface ZoneBreadth { index: Breadth; sectors: Record<string, Breadth>; names: Record<string, string>; weights: Record<string, number> }
export const mockBreadth = (zone: string): ZoneBreadth | null => (zone === 'us' ? (window as unknown as { __largeur?: ZoneBreadth }).__largeur ?? null : null);
