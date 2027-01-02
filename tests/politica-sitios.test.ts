import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const headers = readFileSync('public/_headers', 'utf8');
const csp = /^ {2}Content-Security-Policy: (.+)$/m.exec(headers)?.[1] || '';
const rule = (name: string) => csp.split(';').map(s => s.trim().split(/\s+/)).find(p => p[0] === name)?.slice(1) || [];
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
const src = files('src').map(f => [f, readFileSync(f, 'utf8')] as const);

describe('bloqueo de sitios ajenos', () => {
  it('está activo, no solo en modo aviso, y cerrado por defecto', () => {
    expect(headers).not.toMatch(/^ {2}Content-Security-Policy-Report-Only:/m);
    expect(rule('default-src')).toEqual(["'self'"]);
    expect(rule('script-src')).not.toContain("'unsafe-inline'");
    expect(rule('script-src')).not.toContain("'unsafe-eval'");
  });
  it('ninguna regla acepta cualquier sitio ni un comodín', () => {
    expect(csp).not.toMatch(/\*|\shttps?:(\s|;|$)/);
  });
  it('cada servicio que usa la app está en la lista', () => {
    const used = new Set(src.flatMap(([, t]) => [...t.matchAll(/https:\/\/((?:www|api|generativelanguage)\.(?:googleapis|openai|anthropic|elevenlabs)\.\w+)/g)].map(m => `https://${m[1]}`)));
    expect(used.size).toBeGreaterThan(3);
    for (const u of [...used, 'https://api.anthropic.com']) expect(rule('connect-src')).toContain(u);
  });
  it('la app no escribe scripts en línea, porque quedarían bloqueados', () => {
    expect(src.filter(([, t]) => /<script[\s>]/i.test(t)).map(([f]) => f)).toEqual([]);
  });
});
