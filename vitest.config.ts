import { defineConfig } from 'vitest/config';

// En UTC, como la CI: un test que dependa de la zona del ordenador falla aquí también.
// Se fija al cargar la configuración para que lo hereden todos los procesos (también los de Stryker).
process.env['TZ'] = 'UTC';

// Umbrales de docs/estandares.md §4. La CI ejecuta `pnpm run test:cobertura` y falla si no se cumplen.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/web/src/lib/**/*.test.ts', 'apps/extension/src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/web/src/lib/**/*.ts', 'apps/extension/src/{plan,queue}.ts'],
      exclude: ['**/*.test.ts', '**/*.testing.ts', '**/index.ts'],
      reporter: ['text', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
        'packages/domain/src/**': { lines: 95, functions: 95, branches: 95, statements: 95 },
        'packages/{integrations,data,files}/src/**': { lines: 85, functions: 85, branches: 85, statements: 85 },
      },
    },
  },
});
