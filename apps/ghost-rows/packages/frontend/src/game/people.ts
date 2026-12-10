/**
 * What makes each suspect look like themselves, shared by the figure that
 * walks into the office and the photo on their ID card, so the face on the
 * file is the person who sits down.
 */
export const COATS = ['#6a3a3a', '#3a4f6a', '#4a5a3a', '#5a4a6a', '#7a6a3a', '#3a5a5a'];
export const HAIR = ['#2a1a10', '#6a4a2a', '#c8b070', '#1a1a1a', '#8a3a1a'];
export const SKIN = '#d8b090';

export function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function look(seed: string): { coat: string; hair: string } {
  const h = hash(seed);
  return { coat: COATS[h % COATS.length], hair: HAIR[(h >> 3) % HAIR.length] };
}
