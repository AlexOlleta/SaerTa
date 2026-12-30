# Estándares de desarrollo

> Las puertas de commits se activan con `pnpm exec lefthook install`.

Normas obligatorias para cualquier cambio, lo escriba una persona o una IA. La revisión independiente comprueba el diff contra este fichero.

## 1. Datos personales (regla de oro)

- **Ningún dato real** en el repositorio, en tests, en logs, en issues ni en el entorno de pruebas. Solo datos inventados de `packages/fixtures/`.
- Correos de ejemplo solo con dominios reservados: `example.com`, `example.org`, `*.example`, `*.test`, `*.invalid`.
- Nada de datos personales en URLs, nombres de fichero ni mensajes de error.
- Los logs registran identificadores técnicos, nunca nombres, correos ni contenido de entregas o correcciones.
- Secretos solo en `.env.local` (no versionado).
- Las entregas descargadas, los códigos y las correcciones se guardan **fuera de la carpeta del proyecto** (ADR 0002). La copia opcional va al Drive del propio docente (ADR 0015).

## 2. Forma de trabajar

1. **Spec → test → código.** Cada funcionalidad empieza con una spec corta en `docs/specs/` con criterios de aceptación. Los tests se escriben antes que la implementación.
2. Decisiones de arquitectura en `docs/adr/` (una página como máximo).
3. Ficheros de menos de 300 líneas; funciones pequeñas; nombres en inglés en el código y textos de interfaz en español (i18n).
4. Commits pequeños con [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `chore:`…).
5. TypeScript estricto: sin `any` explícito, sin `@ts-ignore` salvo justificado en el mismo comentario.

## 3. Puerta de commits

| Momento      | Qué se comprueba                                                                                                 | Dónde                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `pre-commit` | Escáner de datos personales y secretos, rutas prohibidas, gitleaks (si está instalado), tests rápidos            | `lefthook.yml`                                       |
| `pre-push`   | Suite completa de tests con umbrales de cobertura + **revisión ciega por otro modelo**                           | `lefthook.yml`, `scripts/revision-independiente.mjs` |
| Pull request | Todo lo anterior otra vez (salvo la revisión con IA), gitleaks obligatorio, Semgrep, accesibilidad y rendimiento | `.github/workflows/ci.yml`                           |

- La revisión ciega se ejecuta en un proceso nuevo, en una carpeta vacía y sin historial: solo recibe el diff, este fichero y `scripts/checklist-revision.md`. Devuelve `VEREDICTO: APTO` o `VEREDICTO: NO APTO`. Cualquier otra respuesta cuenta como NO APTO.
- Prohibido `--no-verify`. La rama `main` está protegida: solo merge por PR con la CI en verde.

## 4. Tests

| Capa                     | Herramienta                                                                      | Cobertura mínima                            |
| ------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------- |
| `packages/domain`        | Vitest                                                                           | 95 %                                        |
| Servidor e integraciones | Vitest + MSW (respuestas inventadas de Google) | 85 %                                        |
| Global                   | —                                                                                | 80 %                                        |
| Componentes              | Testing Library                                                                  | dentro del global                           |
| E2E                      | Playwright + @axe-core/playwright                                                | flujos principales                          |
| Mutación                 | Stryker                                                                          | login, sesión, anonimizador, cálculo de notas |

- Cada recurso protegido tiene un test de **“no puedo ver lo de otro”** (docente, rol y grupo ajenos).
- Los adaptadores de Google tienen tests de contrato con respuestas grabadas e inventadas.

## 5. Seguridad

- OWASP ASVS nivel 2 como checklist en cada épica.
- Permisos comprobados en el servidor, por recurso; nunca confiar en lo que oculta la interfaz.
- Validación con Zod en todas las entradas (formularios, APIs, respuestas de Google y texto pegado de una IA).
- CSP estricta con nonces, cabeceras de seguridad, CSRF de SvelteKit, cookies `HttpOnly; Secure; SameSite=Lax`.
- Sesión: 12 h máximo, 2 h de inactividad; reautenticación para acciones sensibles (contraseñas, exportaciones).
- Ámbitos OAuth mínimos, pedidos al usarlos; los tokens de Google solo en memoria (ADR 0006).
- Dependencias: Dependabot + `osv-scanner`; análisis estático con Semgrep.
- Gestor de paquetes **pnpm**, nunca npm ni yarn:
  - versión exacta en `packageManager` (Corepack);
  - `minimumReleaseAge: 1440` en `pnpm-workspace.yaml` (no se instalan versiones con menos de 24 h);
  - scripts de instalación bloqueados salvo los autorizados en `allowBuilds` (pnpm 11; de momento, solo `lefthook`);
  - en CI, `pnpm install --frozen-lockfile`;
  - una dependencia nueva se justifica en el PR.
- Node **26** (LTS activa hasta abril de 2029) en local (`.nvmrc`), CI e imagen Docker; `engines.node >= 24`.

## 6. Accesibilidad (WCAG 2.2 AA)

- axe en los tests E2E sin violaciones.
- Todo usable con teclado, foco visible, orden lógico; alternativas de teclado para arrastrar y soltar.
- Contraste AA; zoom al 200 % sin pérdida; no transmitir información solo con color.
- Revisión manual con ChromeVox al cerrar cada épica.

## 7. Rendimiento (Chromebooks 300e / 100e)

- ≤ 100 KB de JavaScript comprimido en la carga inicial de cada ruta.
- Fotos como miniaturas WebP (~96 px); listas de más de 100 filas virtualizadas.
- Sin librerías de gráficos pesadas.
- Lighthouse CI con CPU ×4 y red lenta; páginas de alumnado compatibles con Chrome ≥ 100.

## 8. IA en el producto

- Solo para ayudar a corregir entregas sin identificar (ADR 0003 y 0004). Nada de IA en el resto de la app.
- La IA propone y el docente valida cada entrega. Con rúbrica propone niveles y la app calcula la nota; sin rúbrica, solo comentarios.
- Se distingue siempre lo propuesto por la IA de lo validado. Lo no validado no sale de la app.
- La respuesta de una IA es una entrada externa: se valida y nunca se ejecuta ni se muestra como HTML.
- Una API de IA irá detrás de la interfaz `LlmProvider`.

## 9. Desarrollo con Claude Code

- `CLAUDE.md` corto; contexto adicional en los `CLAUDE.md` de cada paquete y en `docs/`.
- Plan mode para funcionalidades nuevas; Sonnet para tareas rutinarias, Opus para diseño y seguridad.
- Antes de un PR: `pnpm run revisar` (revisión ciega), `/code-review` y, si toca permisos o datos, `/security-review`.
