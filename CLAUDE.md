# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Una página sencilla para organizar una posada: invitación, lugar y fecha, intercambio de tazas (amigo secreto, el «sorteo», con ruleta) y la lista de quién lleva qué a la comida, con cupo por categoría. No tiene framework, paso de build, dependencias ni pruebas. El código, los comentarios, los identificadores, los textos de la interfaz y los nombres de las acciones de la API están en español (es-MX); el código nuevo debe seguir igual.

El frontend es estático y se publica con GitHub Pages desde `docs/` (rama `main`, carpeta `/docs`). El backend es Supabase: tablas y lógica en `supabase/posada.sql`. La primera versión usaba PHP + SQLite; quedó en el primer commit del historial.

## Comandos

```bash
python3 -m http.server 8000 -d docs     # correr local (usa la misma base de Supabase que producción)
node --check docs/app.js                # revisar sintaxis (no hay linter ni pruebas)
# probar la API directo (URL y clave en docs/config.js):
curl -s "$URL/rest/v1/rpc/posada" -H "apikey: $KEY" -H 'Content-Type: application/json' -d '{"accion":"estado"}'
```

Los cambios a `supabase/posada.sql` se aplican pegando el archivo completo en el SQL Editor de Supabase: es idempotente (`create table if not exists`, `create or replace function`, datos iniciales con `on conflict do nothing`). El PIN de organización se guarda como hash bcrypt en `posada_interno.ajustes` y se cambia con `select posada_interno.cambiar_pin('…')` desde el SQL Editor. No lo escribas en ningún archivo del repo.

## Arquitectura

- **`supabase/posada.sql`**: las tablas viven en el esquema `posada_interno`, que la API de Supabase no expone, con RLS activado y sin políticas. La página solo puede llamar a `public.posada(accion, datos, pin)` (security definer), que hace lo que antes hacía `api.php`: un `case accion` con las acciones públicas `estado`, `registrar`, `mi`, `actualizar` y `baja`, y las de organización `admin_*`, que exigen `pin`. Siempre devuelve jsonb; los errores salen como `{error, status}` con HTTP 200. Las validaciones usan `posada_interno.fallar(mensaje, estado)`, que lanza SQLSTATE `PP<estado>`; el bloque `exception` del final lo convierte en `{error, status}` y deshace lo escrito. La autenticación (`intento()`) va **antes** de ese bloque, para que los intentos fallidos se guarden: 8 seguidos bloquean 10 minutos. Si agregas una función ayudante, no la expongas: va en `posada_interno` y los `revoke` del final le quitan permisos a `anon`. Si agregas una acción, mantén `where` en todos los `update`/`delete` (Supabase puede rechazar los que no lo tienen).
- **Caché:** GitHub Pages deja que el navegador guarde los archivos 10 minutos. Por eso `index.html` pide `estilos.css`, `config.js` y `app.js` con `?v=N`: **sube ese número en las tres ligas cada vez que cambies alguno**, o la gente seguirá viendo la versión vieja.
- **`docs/config.js`**: URL de Supabase y clave publishable/anon. Son públicas por diseño.
- **`docs/app.js`**: un solo IIFE. `api(accion, datos, admin)` hace POST a `/rest/v1/rpc/posada` con `{accion, datos, pin}` y lanza un Error con `status` si la respuesta trae `error`. La página cambia de vista según `location.hash`, con el mapa `rutas` (`clave → [título, funciónVista]`). Cada función `vista*()` reconstruye `#vista` con plantillas de texto en `innerHTML` y luego conecta sus eventos. Todo dato del usuario que se interpole **debe** pasar por `esc()`. `recargar()` vuelve a pedir `estado` y repinta el dock inferior (cuenta regresiva y botón «Me apunto»/«Mi registro»).
- **`docs/estilos.css`**: los tokens de diseño viven en `:root`. La estética es de cartel de posada: marco rojo alrededor de la página, papel crema, Abril Fatface (solo tiene peso 400; no le pongas negritas) para títulos y cifras, y Oswald condensada para todo lo demás. Ambas fuentes están alojadas en `docs/fonts/`. El dock es una franja roja redondeada con la cuenta regresiva y un borde de bastón de caramelo (franjas rojas y blancas hechas con `repeating-linear-gradient` en el `border-box`). No hay modo oscuro y nada se carga de un CDN.
- **`docs/index.html`**: el esqueleto (encabezado, `<main id="vista">`, dock) y un sprite SVG en línea. Los íconos son `<symbol id="i-*">` y en JS se usan con `ic('nombre')`. También está el destello decorativo (`#destello`).
- **`docs/img/`**: ilustraciones de Santa en PNG transparente, recortadas de imágenes que dio el usuario y repintadas al rojo de la página (#B3202C) para que se vean bien sobre el crema. Sobre fondo rojo no se ven: ponlas sobre crema o papel. En `docs/img/dibujos/` están 11 dibujos navideños (del mismo modo, de una hoja que dio el usuario) que sirven de avatar en «Quién va»: `dibujo(id)` elige uno a partir del id, así que no se guarda nada en la base y cada persona conserva siempre el suyo.
- **La invitación** (`vistaInvitacion`, ruta `#inicio`) es la página principal y junta casi todo: el cartel, los contadores, los enlaces a las únicas dos páginas aparte (`#tazas` y `#comida`), «Lugar y fecha» y «Quién va». Las rutas viejas `#invitacion`, `#lugar` y `#lista` están en `alias` y llevan ahí (las dos últimas hacen scroll a su sección). `#registro`, `#mi` y `#admin` siguen siendo pantallas propias. El cartel se arma así: `tituloCartel()` parte el título del evento («Posada» arriba, conectores chicos y palabras de más de 7 letras en dos renglones), y `chispas()` reparte los destellos.
- **Contadores**: `faltan()` calcula cuánto falta para el evento y lo usa el dock. Los contadores grandes se arman con `htmlContador({ tit, hasta, pie, img, fin, chico })`: guardan la fecha objetivo en `data-hasta` y `pintarContador()` los actualiza todos (cada 10 s, junto con el dock). La cuenta regresiva de la posada solo está en el dock; el único contador grande es el del cierre de tazas (`cierreTazas()`, que es `limite_tazas` a las 23:59:59). El de tazas sale en la invitación solo mientras `tazasAbiertas()`, y en la página de tazas hasta que se hace el sorteo. Las fechas límite solo avisan, no bloquean.
- **La ruleta** (`htmlRuleta()` / `enlazarRuleta()`, en «Mi registro») es solo una animación: el resultado ya lo decidió el sorteo y el cliente solo conoce su propio `amigo`. Se arma con hasta 12 nombres del sorteo (sin incluirte a ti) y el giro calcula el ángulo para que el gajo de tu amigo termine bajo la flecha.

### Posada Navideña (`docs/navidena/`)

Segunda página, con su propia liga (`/navidena/`), sus propios datos y otro diseño (borde rojo ondulado, letras de cuadros rojo/verde/dorado, calcomanías SVG en el sprite de su `index.html`: `#s-mono`, `#s-foquitos`, `#s-pinata`…). Es una **copia** de `docs/app.js` y `docs/estilos.css`, no los comparte: un arreglo en uno no llega al otro, aplícalo en los dos si hace falta. Diferencias: llama a `public.navidena` (`supabase/navidena.sql`, esquema `navidena_interno`, mismo proyecto de Supabase), guarda `navidena-yo`/`navidena-pin` (mismo dominio que practicantes, por eso otras llaves), usa `../config.js`, `../fonts/` e `../img/`, y la invitación se arma con `tituloNavidad()` y `calcomanias()`. No usa los Santas rojos: en su lugar van calcomanías SVG (`<svg class="cal"><use href="#s-…"/></svg>`, también `#s-taza` y `#s-olla`) o fotos, y el contador recibe `img: 'taza'` (nombre del símbolo). Las fotos (hámster, gato, casita, señora, perro, Grinch) están en `docs/img/navidena/` en WebP, recortadas de las invitaciones que dio el usuario (también reno, muñecos, gatito, copas y la esfera de Chayanne). Su CSS es el de practicantes más un bloque «Tema navideño» al final. Su PIN es aparte: `select navidena_interno.cambiar_pin('…')`. Diferencias que ya no son copia:
  - **Título del cartel:** «POSADA NAVIDEÑA» es una imagen recortada de la invitación original (`img/navidena/titulo.webp`, el texto real va en el `alt`). Fecha, hora, lugar y lema sí son texto. (`cuando`, `donde` y `lema.webp` también están recortados, pero no se usan.) La invitación no lleva encabezado: `body[data-ruta]` guarda la ruta y el CSS esconde `.top` en `inicio`. Por eso `.top`, `main` y `.dock` tienen su `grid-row` fija; sin eso la página deja de desplazarse.
  - **Luces:** `#s-guirnalda` es media guirnalda en parábola (40° bajo la horizontal en la esquina, ~130° con la orilla). Se usa dos veces, pegadas a las esquinas de arriba de `main` (la derecha volteada con `scaleX(-1)`), y no se tocan: en medio va el moño (`.mono-centro`, ancho `2 × --mono-mitad`).
  - **Stickers repartidos:** fotos sin fondo con contorno blanco (hecho con `drop-shadow`), pegadas a las orillas de cada tarjeta de la invitación con `pegar([[foto, ancho, alto, 'ar|ab iz|de', altoCSS, giro]])`. Asoman por arriba (en la esquina, junto al título) o por abajo (solo sobre el relleno). El hueco entre secciones (`--hueco`) es del tamaño de lo que asoman. Con las tazas apagadas, «¿Qué llevo?» queda solo en una fila centrada (`.secciones.una`) y en pantalla ancha sus stickers van a los lados.
  - **Intercambio de tazas opcional:** `conTazas()` lee `evento.tazas` (`'1'` prendido; si falta o vale `'0'`, apagado). Apagado esconde el enlace, el contador, el aviso del sorteo, las preguntas de intercambio y pistas, la ruleta, la tarjeta del sorteo en Organización y la ruta `#tazas`. Se cambia en Organización. `navidena.sql` salió de `posada.sql` cambiando nombres y datos iniciales; si cambias la lógica de uno, cámbiala en el otro.

### Modelo de datos (`posada_interno`)

- `evento`: tabla clave/valor con los datos del evento, sembrada en el script. Un dato nuevo necesita su fila inicial en el `insert … on conflict do nothing` y, si se edita desde Organización, entrar en la lista de `admin_evento` con su largo máximo. `sorteo` vale `'0'` o `'1'`. `reglas` se guarda aparte para conservar los saltos de línea (`texto()` colapsa los espacios).
- `categorias`: categorías de comida con `cupo` (0 significa sin límite). `validar_categoria()` hace cumplir el cupo. `admin_categorias` reemplaza la lista completa: las filas que no vienen en la petición se borran.
- `personas`: asistentes. `codigo` es la clave aleatoria de 4 números que se entrega al apuntarse. `regala_a` es el id de a quién le regala; queda en NULL hasta que se hace el sorteo. El nombre es único sin importar mayúsculas.
- `ajustes` (el hash del PIN) e `intentos` (intentos fallidos por persona o `admin`).

### Identidad y acceso

No hay cuentas. Al apuntarse, el cliente guarda `{id, codigo, nombre}` en `localStorage['posada-yo']`, y cada acción personal manda `id` + `codigo`. Un 403 hace que el cliente olvide la identidad guardada. El PIN de organización se guarda en `sessionStorage['posada-pin']` y viaja en el parámetro `pin`. `publica()` y `propia()` deciden qué ve cada quien: nunca pongas `codigo`, `pista` ni `regala_a` en `publica()`.

### Regla del sorteo

`admin_sorteo` baraja a todos los que tienen `intercambio` (mínimo 3) en **un solo círculo**: cada quien le regala al siguiente y nadie se toca a sí mismo. `admin_borrar` mantiene el círculo: quien le regalaba a la persona borrada pasa a regalarle a quien ella tenía. Ya dentro del sorteo (`regala_a` no nulo), nadie puede salirse del intercambio ni darse de baja solo; solo la organización puede borrarlo. Respeta estas reglas al tocar esas acciones.

## Convenciones de interfaz

- Nunca uses `alert`/`confirm`/`prompt`. Los botones destructivos usan `dobleToque(boton, fn)` (se toca dos veces para confirmar) y los avisos salen con `avisar(texto, error)`, un mensaje flotante en `#aviso`.
- Se usa sobre todo desde el celular, así que el diseño va primero para móvil.
