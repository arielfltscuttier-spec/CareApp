import { defineConfig } from 'vitest/config';

// Las fechas se prueban en la hora de Paraguay, que es la de los médicos que usan la app.
process.env.TZ = 'America/Asuncion';

export default defineConfig({ test: { include: ['tests/**/*.test.{ts,tsx,mjs}'], environment: 'node' } });
