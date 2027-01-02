/** Quién ve la página de presentación y quién entra directo. */
import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {}, location: { hash: '', origin: 'https://x', pathname: '/', search: '' } }); });
import { introNeeded } from '../src/services/intro';
import { INTRO } from '../src/data/presentacion';

const nuevo = { hash: '', known: false, email: '', installed: false, pending: false };
describe('presentación', () => {
  it('la ve quien llega por primera vez', () => expect(introNeeded(nuevo)).toBe(true));
  it('entra directo quien ya usa la app, la tiene instalada o viene de un enlace', () => {
    for (const o of [{ known: true }, { email: 'a@b.c' }, { installed: true }, { pending: true }, { hash: '#previa=x' }, { hash: '#turnos=x' }]) expect(introNeeded({ ...nuevo, ...o })).toBe(false);
  });
  it('#conocer la muestra siempre', () => expect(introNeeded({ ...nuevo, known: true, email: 'a@b.c', hash: '#conocer' })).toBe(true));
  it('los dos idiomas tienen lo mismo', () => {
    for (const k of ['groups', 'more', 'safe', 'faq'] as const) expect(INTRO.pt[k].length).toBe(INTRO.es[k].length);
    const keys = (l: 'es' | 'pt') => INTRO[l].groups.map(g => g.shows.map(s => [s.img, s.phone]));
    expect(keys('pt')).toEqual(keys('es'));
  });
  it('están todas las capturas', () => {
    const files = Object.keys((import.meta as any).glob('../public/presentacion/*.webp'));
    for (const l of ['es', 'pt'] as const) for (const s of INTRO[l].groups.flatMap(g => g.shows)) for (const n of [s.img, s.phone]) if (n) expect(files).toContain(`../public/presentacion/${n}${n === 'cara' ? '' : `-${l}`}.webp`);
  });
});
