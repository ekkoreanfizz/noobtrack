import { store } from '@/store';

/** Candles of the RSI in the sheet of a title: typed by the user, kept for every title. */
const KEY = 'noobtrack-rsi-jours', USUAL = 10;
export const RSI_MIN = 2, RSI_MAX = 100;
export const validDays = (n: number) => Number.isInteger(n) && n >= RSI_MIN && n <= RSI_MAX;
export const savedDays = () => { const n = Number(store.getItem(KEY)); return validDays(n) ? n : USUAL; };
export const saveDays = (n: number) => store.setItem(KEY, String(n));
