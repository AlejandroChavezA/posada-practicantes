# Posada de Practicantes

Página para organizar la posada: invitación, lugar y fecha, intercambio de tazas (amigo secreto) y quién lleva qué a la comida.
La estética es de cartel de posada: marco rojo, papel crema, títulos en Abril Fatface, textos en Oswald condensada, destellos y una franja roja abajo con la cuenta regresiva.

## Correr

Necesita PHP 8.1+ con `pdo_sqlite` (viene por defecto).

```bash
php -S 0.0.0.0:8000 -t public
```

Abre `http://localhost:8000`. Para que entren desde sus celulares en la misma red, usa la IP de tu máquina (`http://192.168.x.x:8000`).
La base `datos/posada.sqlite` se crea sola la primera vez.

## Organización

Entra a `#admin` (o al enlace «Organización» al pie del inicio). PIN por defecto: **2412**. Cámbialo antes de compartir la liga:

```bash
POSADA_PIN=mi-pin php -S 0.0.0.0:8000 -t public
```

o crea `config.local.php` (no se sube a git):

```php
<?php return ['pin_admin' => 'mi-pin'];
```

Ahí editas fecha, hora, lugar, dirección, enlace de mapa, texto de la invitación, presupuesto, reglas y categorías de comida con su cupo; ves la lista con las claves (por si alguien olvida la suya), borras personas y haces el sorteo.

## Cómo funciona

- Al apuntarse, cada quien recibe una **clave de 4 números**. Se recuerda en su teléfono; desde otro dispositivo entra con nombre + clave.
- **Ruleta**: después del sorteo, cada quien entra a «Mi registro» con su clave y gira una ruleta que se detiene en su persona sorpresa.
- **Sorteo**: arma un solo círculo (cada quien le regala al siguiente), así nadie se toca a sí mismo. Repetirlo cambia todas las parejas. Si borras a alguien después del sorteo, el círculo se cierra solo.
- **Comida**: categorías con cupo; las llenas aparecen apagadas.
- Quien está en el sorteo no puede darse de baja solo: le pide a la organización que lo borre.
