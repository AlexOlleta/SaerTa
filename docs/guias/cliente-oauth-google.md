# Guía · Cliente OAuth de Google para el login

Para probar la app con una cuenta real. Lo hace una persona de TIC con una cuenta **del dominio del centro** que pueda crear proyectos en Google Cloud. Tiempo: unos 15 minutos.

> El secreto del cliente **solo se muestra una vez**, al crearlo. Ten preparado dónde guardarlo (paso 4).

## 1. Proyecto de Google Cloud

1. Entra en <https://console.cloud.google.com> con la cuenta del centro.
2. Crea un proyecto **propio, solo para esta app**:
   - Nombre: por ejemplo `saerta-pruebas`.
   - **Organización: la del dominio del centro.** Sin organización no se puede elegir el tipo "Interno" del paso 2.
3. Selecciona ese proyecto en la barra superior.

## 2. Google Auth Platform (pantalla de consentimiento)

Menú → **Google Auth Platform** (o busca "Google Auth Platform"). Si es la primera vez, pulsa **Empezar**:

1. **Información de la aplicación**
   - Nombre: `SaerTa`.
   - Correo de asistencia: un grupo de TIC del centro, no una persona.
2. **Público: Interno.** Solo podrán entrar cuentas de la organización y Google no exige verificar la app.
3. **Información de contacto:** el mismo grupo de TIC.
4. Acepta la política de datos de usuario de las API de Google y pulsa **Crear**.

En **Acceso a datos**, **Añadir o quitar permisos** y añade estos cinco. Los cuatro primeros son de **solo lectura**:

- `https://www.googleapis.com/auth/classroom.courses.readonly` (clases)
- `https://www.googleapis.com/auth/classroom.coursework.students.readonly` (tareas, entregas y rúbricas)
- `https://www.googleapis.com/auth/classroom.rosters.readonly` (nombres del alumnado)
- `https://www.googleapis.com/auth/drive.readonly` (archivos entregados; ver ADR 0007)
- `https://www.googleapis.com/auth/drive.file` (guardar copias en Drive; solo alcanza lo que crea la app; ver ADR 0015)

Al entrar, la app solo pide `openid`, `email` y `profile`; los de Classroom, al pulsar **Conectar con Classroom**. El de Drive se pide aparte, la primera vez que descargas trabajos, y el de guardar copias, la primera vez que usas **Copia en Drive**. No hace falta Education Plus.

En **API y servicios → Biblioteca**, busca **Google Classroom API** y **Google Drive API** y pulsa **Habilitar** en cada una.

En la **consola de administración**, **Aplicaciones → Google Workspace → Classroom → Acceso a los datos**, comprueba que los usuarios pueden autorizar a las apps el acceso a sus datos de Classroom.

## 3. Cliente OAuth

Google Auth Platform → **Clientes** → **Crear cliente**:

| Campo                          | Valor                                    |
| ------------------------------ | ---------------------------------------- |
| Tipo de aplicación             | Aplicación web                           |
| Nombre                         | `SaerTa local`                      |
| Orígenes de JavaScript         | (vacío: el login se hace en el servidor) |
| URI de redirección autorizados | `http://localhost:5174/auth/callback` y `http://localhost:5174/auth/classroom/callback` |

Pulsa **Crear**.

- Las dos URI tienen que coincidir exactamente: puerto, `http` y sin barra final.

## 4. Guardar el ID y el secreto

En el cuadro **Cliente OAuth creado**, copia el **ID de cliente** y el **secreto del cliente**. Al cerrarlo, el secreto ya no se puede volver a ver.

- Abre `apps/web/.env.local` (git no lo sube; ahora activa el modo demo) y **sustituye todo su contenido** por:

  ```
  GOOGLE_CLIENT_ID=<ID de cliente>
  GOOGLE_CLIENT_SECRET=<secreto del cliente>
  SAERTA_DOMINIO_CENTRO=<dominio del centro, p. ej. el de los correos del profesorado>
  ```

- Nunca pegues el secreto en un chat, un correo o el repositorio.
- **Si se pierde o se filtra:** en el cliente, **Añadir secreto**, cambia la configuración y después **borra el secreto antiguo**.

## 5. Probar

```powershell
pnpm --filter @saerta/web dev
```

Abre <http://localhost:5174>. Te lleva a **Acceso**. Comprueba:

1. **Entrar con Google** con una cuenta del centro → ves tu nombre arriba y la página **Conecta con Classroom**.
2. **Conectar con Classroom** → Google pide los tres permisos → ves tus clases. Entra en la clase de prueba y en una tarea con rúbrica, y compara con lo que ves en Classroom.
3. **Cerrar sesión** → vuelves a Acceso.
4. Con una cuenta personal o de otro dominio, si Google la deja pasar → mensaje "Solo se puede entrar con una cuenta de Google del centro". Con el público "Interno", lo normal es que Google la rechace antes.

Las sesiones se guardan en memoria: al reiniciar la app hay que volver a entrar.

## Problemas frecuentes

| Mensaje                                            | Causa y solución                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `redirect_uri_mismatch`                            | Falta una de las dos URI del paso 3 o no coincide exactamente. |
| "El centro no deja que la app lea Classroom" | Falta habilitar Google Classroom API (paso 2) o la consola de administración no permite el acceso a los datos. |
| "Sin todos los permisos no se pueden leer tus clases" | En la pantalla de Google quedó alguna casilla sin marcar o se canceló. Reintenta y márcalas todas. Si sigue, la terminal de la app dice qué permiso falta (`classroom: faltan permisos …`). |
| "Google no deja leer Drive" | Falta habilitar Google Drive API (paso 2). Tras activarla puede tardar unos minutos. |
| `Falta la variable de entorno …` al arrancar       | Falta `apps/web/.env.local` o una de sus variables.                                                          |
| Sigue saliendo "Google inventado"                   | Queda `SAERTA_MODO_DEMO=1` en `apps/web/.env.local`. Quítalo y reinicia la app.                                |
| `invalid_client`                                   | ID o secreto mal copiados, o un secreto borrado. Crea uno nuevo (paso 4).                                    |
| "Acceso bloqueado" o "app no verificada"           | El público no es "Interno" o la cuenta no es del centro. En la consola de administración de Workspace, revisa Seguridad → Controles de API. |
| Vuelve a Acceso con "No se ha podido iniciar sesión" | Faltan las cookies (abre `localhost`, no `127.0.0.1`) o pasaron más de 10 min en la pantalla de Google. Reintenta. |
