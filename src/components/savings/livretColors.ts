/** Each livret keeps its colour from the band (light, on brown) to its card (darker, on white). */
const BAND = ['#c4cf8f', '#8fc1d6', '#e8d5c0', '#e3b5d3', '#f0c674'];
const CARD = ['#74814a', '#4a87a3', '#a07a55', '#a8688f', '#b1842a'];
export const bandColor = (i: number) => BAND[i % BAND.length];
export const cardColor = (i: number) => CARD[i % CARD.length];
