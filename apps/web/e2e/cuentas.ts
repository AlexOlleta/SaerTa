import { expect, type Page } from '@playwright/test';
import { type FixtureTeacher, generateCourses, generateTeachers } from '@saerta/fixtures';
import { entornoE2E } from './entorno';

// Los mismos docentes inventados que genera la app al arrancar en modo demo.
export const docentes = generateTeachers({
  seed: Number(entornoE2E.SAERTA_DEMO_SEMILLA),
  domain: entornoE2E.SAERTA_DOMINIO_CENTRO,
});

export const clases = generateCourses({ seed: Number(entornoE2E.SAERTA_DEMO_SEMILLA), teachers: docentes });

const [primero] = docentes;
if (!primero) throw new Error('Sin docentes inventados');
export const docente = primero;

/** Entra con el Google falso eligiendo al docente. La primera vez acaba en la página de conectar. */
export async function entrarComo(page: Page, cuenta: FixtureTeacher): Promise<void> {
  await page.goto('/acceso');
  await page.getByRole('link', { name: 'Entrar con Google' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Google inventado');
  await page.getByRole('button', { name: cuenta.email }).click();
  await expect(page).toHaveURL(/\/classroom\/conectar/);
}

/** Entra y da permiso para leer Classroom: el mismo recorrido que haría una persona. */
export async function conectarComo(page: Page, cuenta: FixtureTeacher): Promise<void> {
  await entrarComo(page, cuenta);
  await page.getByRole('link', { name: 'Conectar con Classroom' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await expect(page).toHaveURL(/\/clases$/);
}
