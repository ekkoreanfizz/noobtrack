/** Temporary: which mockup variant to show (set by the capture script only). */
export const maquette = (): string => { try { return localStorage.getItem('noobtrack-maquette') ?? ''; } catch { return ''; } };
