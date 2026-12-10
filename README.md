# Foco

App personal de gym: cargás tus series una a la vez, ves tu progreso y organizás tu rutina semanal.
Diseño "Señal" (amarillo, naranja y negro).

## Stack

- **Astro 7**: páginas estáticas, una por pantalla.
- **React 19** en islas (`client:load`) para todo lo interactivo.
- **Tailwind CSS 4** con los colores y fuentes de la app en `src/styles/global.css`.
- **TypeScript** en modo `strictest`.
- **IndexedDB** (con `idb`) para guardar todo en el celu. Funciona sin internet.
- **Vitest** para la lógica (estadísticas, rutina, datos, sincronización y API de wger).
- **wger.de** (API pública, sin clave) para la lista completa de ejercicios.
- **PWA**: se instala en el celu y funciona sin internet (service worker propio).

## Cómo correrlo

```bash
npm install
npm run dev      # http://localhost:4321
npm test         # tests
npm run check    # chequeo de tipos de Astro + TS
npm run build    # check + build a dist/
```

## Estructura

```
src/
  pages/                 una página por pantalla (rutas)
  layouts/AppLayout      html base, color de fondo, barra de pestañas
  components/
    TabBar.astro         barra de abajo (Hoy, Rutina, Progreso, Ejercicios, Cuenta)
    ui/                  piezas reutilizables (íconos, stepper, hoja inferior, barras)
    screens/             las pantallas en React: Ingreso, Tabs, Workout, Details
  lib/
    domain/              tipos y lógica pura, sin navegador: rutina, estadísticas, fechas, formato
    data/                de dónde salen los datos (repositorio + cuenta)
    state/hooks.ts       carga de datos y redirecciones
```

## Datos: en el celu y en tu cuenta

La app lee siempre de IndexedDB, así anda rápido y sin internet. La cuenta y la copia de los datos
viven en [foco-back](https://github.com/luciano130605/foco-back) (Fastify + Postgres).

- `IndexedDBRepository`: los datos en el celu.
- `SyncedRepository` (`src/lib/data/synced.ts`): cada cambio se guarda en el celu y entra a una cola
  (`outbox`). La cola se sube cuando hay internet; si el mismo entreno se guarda 10 veces sin
  conexión, sube una sola vez. Cada 5 minutos baja la copia del servidor (si no hay nada pendiente).
- `ApiAuthService` (`src/lib/data/api.ts`): crear cuenta, entrar y salir contra la API. El token
  (JWT) dura 30 días y se renueva solo después de 7.
- Al entrar desde otro celu se baja todo. Si entra otra persona en el mismo celu, se borran los
  datos del anterior.
- En **Cuenta** se ve si está todo guardado, si hay cambios sin subir y un botón para reintentar.

Variables (copiá `.env.example` a `.env`):

| Variable         | Para qué                     | Ejemplo                                |
| ---------------- | ---------------------------- | -------------------------------------- |
| `PUBLIC_API_URL` | Dirección de la API de Foco. | `https://api.foco.lucianodelapena.com` |

## Ejercicios desde la API

La lista sale de `https://wger.de/api/v2/exerciseinfo/` (983 ejercicios, 650 con nombre en
español; si no hay español se usa el inglés). La app:

1. La baja la primera vez (5 páginas, ~3 s) y la guarda en IndexedDB.
2. La vuelve a bajar cada 30 días o con el botón **Actualizar** en Ejercicios.
3. Si no hay internet, sigue con lo guardado. Los 17 ejercicios de la rutina armada vienen con la
   app (`domain/catalog.ts`), así que la rutina funciona aunque la lista todavía no se haya bajado.

La conversión está en `domain/wger.ts` (categoría → músculo, equipo principal, texto sin HTML) y
la descarga en `data/wger-api.ts` y `data/sync.ts`. Datos e imágenes: wger.de, licencia CC BY-SA 4.0.

## PWA y vista previa al compartir

- `public/manifest.webmanifest` + íconos en `public/icons/` (incluye uno _maskable_ para Android).
- `src/integrations/service-worker.ts` arma `dist/sw.js` en cada build con la lista de archivos a
  guardar. Las páginas van primero a la red y, sin conexión, usan la copia; js, css y fuentes
  usan la copia directo. Las imágenes de wger se guardan a medida que se ven.
- En **Cuenta** aparece «Instalar la app» (Android/Chrome) o cómo hacerlo en iPhone.
- Las etiquetas Open Graph y de X están en `AppLayout.astro`; la imagen es `public/og.png`
  (1200×630). Usan la dirección de `site` en `astro.config.mjs`: cambiala si la publicás en
  otro dominio.

## Pantallas

| Sección  | Rutas                                                                              |
| -------- | ---------------------------------------------------------------------------------- |
| Ingreso  | `/bienvenida`, `/ingresar`, `/registro`, `/onboarding/datos`, `/onboarding/semana` |
| Pestañas | `/hoy`, `/rutina`, `/progreso`, `/ejercicios`, `/cuenta`                           |
| Entreno  | `/entreno` (plan → serie → descanso → siguiente → terminaste)                      |
| Detalles | `/ejercicio?id=…`, `/rutina/dia?d=0…6`, `/peso`, `/cuenta/recordatorios`           |

Si cerrás la app en medio de un entreno, al volver a `/entreno` sigue donde estabas.

## Pendiente

- Avisos programados (necesitan servidor). El aviso de fin de descanso ya funciona (vibración).
