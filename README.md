# Posada de Practicantes

Página para organizar la posada: invitación, lugar y fecha, intercambio de tazas (amigo secreto con ruleta) y quién lleva qué a la comida.
La estética es de cartel de posada: marco rojo, papel crema, títulos en Abril Fatface, textos en Oswald condensada, ilustraciones de Santa y una franja roja abajo con la cuenta regresiva.

La página es estática y se publica con **GitHub Pages** desde la carpeta `docs/`. Los datos viven en **Supabase**.

## Base de datos (Supabase, una sola vez)

1. Crea un proyecto en <https://supabase.com> (el plan gratis alcanza).
2. Ve a **SQL Editor → New query**, pega todo `supabase/posada.sql` y dale **Run**. Se puede volver a correr sin perder datos.
3. En otra consulta, pon el PIN de organización (escríbelo ahí; no lo guardes en ningún archivo):

   ```sql
   select posada_interno.cambiar_pin('tu-pin');
   ```

4. En **Project Settings → API** copia la **URL del proyecto** y la clave **publishable** (o `anon`), y ponlas en `docs/config.js`. Las dos son públicas por diseño: solo pueden llamar a la función `posada`, que valida todo.

Ojo: Supabase pausa los proyectos gratis que pasan una semana sin uso. Si pasa, se reactiva desde el panel.

## Correr en tu compu

```bash
python3 -m http.server 8000 -d docs
```

Abre `http://localhost:8000`. Usa la misma base de Supabase que la página publicada.

## Organización

Entra a `#admin` (o al enlace «Organización» al pie de la invitación) con el PIN. Ahí editas fecha, hora, lugar, dirección, enlace de mapa, texto de la invitación, presupuesto, fechas límite, reglas y categorías de comida con su cupo; ves la lista con las claves (por si alguien olvida la suya), borras personas y haces el sorteo.

## Cómo funciona

- Al apuntarse, cada quien recibe una **clave de 4 números**. Se recuerda en su teléfono; desde otro dispositivo entra con nombre + clave. Después de 8 intentos fallidos, esa persona (o el PIN de organización) queda bloqueada 10 minutos.
- **Ruleta**: después del sorteo, cada quien entra a «Mi registro» con su clave y gira una ruleta que se detiene en su persona sorpresa.
- **Sorteo**: arma un solo círculo (cada quien le regala al siguiente), así nadie se toca a sí mismo. Repetirlo cambia todas las parejas. Si borras a alguien después del sorteo, el círculo se cierra solo.
- **Comida**: categorías con cupo; las llenas aparecen apagadas.
- Quien está en el sorteo no puede darse de baja solo: le pide a la organización que lo borre.

## Posada Navideña (segunda página)

Vive en `docs/navidena/` y se ve en `…/posada-practicantes/navidena/`. Usa el mismo proyecto de Supabase pero con datos aparte:

1. En **SQL Editor → New query**, pega todo `supabase/navidena.sql` y dale **Run**.
2. Pon su PIN de organización (puede ser distinto al de practicantes): `select navidena_interno.cambiar_pin('tu-pin');`

Organización está en `…/navidena/#admin`.
