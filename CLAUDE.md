# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Una página sencilla para organizar una posada: invitación, lugar y fecha, intercambio de tazas (amigo secreto, el «sorteo») y la lista de quién lleva qué a la comida, con cupo por categoría. No tiene framework, paso de build, dependencias ni pruebas. El código, los comentarios, los identificadores, los textos de la interfaz y los nombres de las acciones de la API están en español (es-MX); el código nuevo debe seguir igual.

## Comandos

```bash
php -S 0.0.0.0:8000 -t public                     # correr (PHP 8.1+ con pdo_sqlite)
POSADA_PIN=mi-pin php -S 0.0.0.0:8000 -t public   # cambiar el PIN de organización (por defecto 2412)
php -l public/api.php                             # revisar sintaxis (no hay linter ni pruebas)
curl -s 'localhost:8000/api.php?accion=estado'    # prueba rápida de la API
```

La vista de organización está en `#admin`. El PIN sale de `config.php`, que toma primero `config.local.php` (no se sube a git), luego `POSADA_PIN` y al final el valor por defecto.

## Arquitectura

Son tres archivos en `public/`, más `config.php` en la raíz:

- **`public/api.php`**: todo el backend en un archivo. Las peticiones son `api.php?accion=<nombre>` y siempre responden JSON. `estado` es GET; todas las demás acciones son POST con cuerpo JSON. Las acciones `admin_*` exigen el encabezado `X-Admin-Pin`. El `switch ($accion)` del final reparte las peticiones. `responder()` y `fallar()` son de tipo `never` y hacen `exit`, así que lo que sigue nunca se ejecuta. Si `fallar()` ocurre dentro de una transacción, SQLite descarta lo no confirmado al cerrarse la conexión.
- **`public/app.js`**: un solo IIFE. La página cambia de vista según `location.hash`, con el mapa `rutas` (`clave → [título, funciónVista]`). Cada función `vista*()` reconstruye `#vista` con plantillas de texto en `innerHTML` y luego conecta sus eventos. Todo dato del usuario que se interpole **debe** pasar por `esc()`. `api(accion, datos, admin)` envuelve a fetch: sin `datos` hace GET, y con `admin=true` manda el encabezado del PIN. `recargar()` vuelve a pedir `estado` y repinta el dock inferior (cuenta regresiva y botón «Me apunto»/«Mi registro»).
- **`public/estilos.css`**: los tokens de diseño viven en `:root`. La estética es de cartel de posada: marco rojo alrededor de la página, papel crema, Abril Fatface (solo tiene peso 400; no le pongas negritas) para títulos y cifras, y Oswald condensada para todo lo demás. Ambas fuentes están alojadas en `public/fonts/`. El dock es una franja roja con la cuenta regresiva entre viñetas. No hay modo oscuro y nada se carga de un CDN.
- **`public/index.html`**: el esqueleto (encabezado, `<main id="vista">`, dock) y un sprite SVG en línea. Los íconos son `<symbol id="i-*">` y en JS se usan con `ic('nombre')`. También está el destello decorativo (`#destello`).
- **`public/img/`**: ilustraciones de Santa en PNG transparente, recortadas de imágenes que dio el usuario y repintadas al rojo de la página (#B3202C) para que se vean bien sobre el crema. Sobre fondo rojo no se ven: ponlas sobre crema o papel.
- **La invitación** (`vistaInvitacion`, ruta `#inicio`) es la página principal y junta casi todo: el cartel, los enlaces a las únicas dos páginas aparte (`#tazas` y `#comida`), «Lugar y fecha» y «Quién va». Las rutas viejas `#invitacion`, `#lugar` y `#lista` están en `alias` y llevan ahí (las dos últimas hacen scroll a su sección). `#registro`, `#mi` y `#admin` siguen siendo pantallas propias. El cartel se arma así: `tituloCartel()` parte el título del evento («Posada» arriba, conectores chicos y palabras de más de 7 letras en dos renglones), y `chispas()` reparte los destellos. `faltan()` calcula cuánto falta para el evento y lo usa el dock. Los contadores grandes se arman con `htmlContador({ tit, hasta, pie, img, fin, chico })`: guardan la fecha objetivo en `data-hasta` y `pintarContador()` los actualiza todos (cada 10 s, junto con el dock). Hay uno para la posada y otro para el cierre de tazas (`cierreTazas()`, que es `limite_tazas` a las 23:59:59); el de tazas sale en la invitación solo mientras `tazasAbiertas()`, y en la página de tazas hasta que se hace el sorteo.
- **La ruleta** (`htmlRuleta()` / `enlazarRuleta()`, en «Mi registro») es solo una animación: el resultado ya lo decidió el sorteo y el cliente solo conoce su propio `amigo`. Se arma con hasta 12 nombres del sorteo (sin incluirte a ti) y el giro calcula el ángulo para que el gajo de tu amigo termine bajo la flecha.

### Modelo de datos (SQLite en `datos/posada.sqlite`, fuera de git)

`db()` crea el esquema con `CREATE TABLE IF NOT EXISTS` y lo llena con datos iniciales la primera vez. No hay migraciones: un cambio de esquema necesita un `ALTER TABLE` protegido dentro de `db()`, o en desarrollo puedes borrar el `.sqlite` local.

- `evento`: tabla clave/valor con los datos del evento. Los valores por defecto están en `EVENTO_INICIAL` y `evento()` los mezcla debajo de lo guardado, así que un dato nuevo necesita su valor por defecto ahí. `sorteo` vale `'0'` o `'1'`. La lista blanca de `admin_evento` (`$campos`) fija el largo máximo de cada campo. `reglas` se guarda aparte para conservar los saltos de línea (`texto()` colapsa los espacios).
- `categorias`: categorías de comida con `cupo` (0 significa sin límite). `validarCategoria()` hace cumplir el cupo. `admin_categorias` reemplaza la lista completa: las filas que no vienen en la petición se borran.
- `personas`: asistentes. `codigo` es la clave aleatoria de 4 números que se entrega al apuntarse. `regala_a` es el id de a quién le regala; queda en NULL hasta que se hace el sorteo.

### Identidad y acceso

No hay cuentas. Al apuntarse, el cliente guarda `{id, codigo, nombre}` en `localStorage['posada-yo']`, y cada acción personal manda `id` + `codigo`, que `personaConClave()` compara con `hash_equals`. Un 403 hace que el cliente olvide la identidad guardada. El PIN de organización se guarda en `sessionStorage['posada-pin']`. `publica()` y `propia()` deciden qué ve cada quien: nunca pongas `codigo`, `pista` ni `regala_a` en `publica()`.

### Regla del sorteo

`admin_sorteo` baraja a todos los que tienen `intercambio = 1` (mínimo 3) en **un solo círculo**: cada quien le regala al siguiente y nadie se toca a sí mismo. `admin_borrar` mantiene el círculo: quien le regalaba a la persona borrada pasa a regalarle a quien ella tenía. Ya dentro del sorteo (`regala_a` no nulo), nadie puede salirse del intercambio ni darse de baja solo; solo la organización puede borrarlo. Respeta estas reglas al tocar esas acciones.

## Convenciones de interfaz

- Nunca uses `alert`/`confirm`/`prompt`. Los botones destructivos usan `dobleToque(boton, fn)` (se toca dos veces para confirmar) y los avisos salen con `avisar(texto, error)`, un mensaje flotante en `#aviso`.
- Se usa sobre todo desde celulares en la misma red (`http://192.168.x.x:8000`), así que el diseño va primero para móvil.
