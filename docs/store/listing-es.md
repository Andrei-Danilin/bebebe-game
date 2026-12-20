# Ficha de la tienda: español (es-419, Argentina: voseo)

SPEC-056 AC 7. Para que Andrei lo pegue en Play Console (Crecimiento, Presencia en la tienda, Ficha principal). `tests/core/listing.test.mjs` lee los tres bloques de abajo y falla si se pasa un límite o aparece una palabra prohibida. Los hechos son los del juego (README, `docs/game-design.md`); lo de papá, con las palabras suaves de D-1 (un empujón y una caída, nunca algo roto); sin palabras de ranking, sin precios en el texto, sin "gratis" en el título ni en la descripción breve. La línea de créditos es `creditsIdea` / `creditsMade` de `src/i18n.js` en una frase.

## Título (30 caracteres como máximo)

```text
BeBeBe Atrapar
```

## Descripción breve (80 caracteres como máximo)

```text
¡Acercate por detrás de papá y abrazalo! Un juego pensado por chicos.
```

## Descripción completa (4000 caracteres como máximo)

```text
¡Acercate por detrás de papá y dale un abrazo!

BeBeBe Atrapar es un juego de acción visto desde arriba para chicos y sus familias. Sos uno de los Pequeños, un equipo de cinco amigos. El Grandote es papá, y está muy enojado. Cada abrazo por la espalda le saca un corazón de enojo. Cuando se va el último, papá sonríe, se pone colorado y vuelve a su casa: "¡Papá se puso bueno otra vez!"

CÓMO SE JUEGA
• Papá mira alrededor con un cono de visión amarillo. Caminá por detrás, escondete entre los arbustos, las paredes y los árboles, y abrazalo cuando no te ve.
• Si papá te ve, te empuja y te caés. Un amigo se para al lado tuyo y te ayuda a levantarte. Si papá gana esta vez, podés jugar el nivel de nuevo enseguida. Nadie se lastima.
• Cuando estés cerca de papá, andá en puntas de pie para que no te escuche.
• Ganá monedas y estrellas y usalas en besitos voladores, curitas mágicas, mejoras y ropa.
• Al final de cada mundo te espera un jefe: el jefe del parque, el entrenador de fútbol, el constructor y el papá más enojón de todos.

SEIS MUNDOS
Parque, Cancha, Ciudad y Escuela, y además los mundos extra Playa e Invierno. Cada mundo tiene 20 niveles con casas, arbustos, lagunas, objetos y trucos propios. Después del último nivel, les llueven monedas a todos.

JUGÁ CON TUS AMIGOS
Hasta cinco chicos, cada uno en su dispositivo, pueden jugar un nivel juntos en línea. Uno crea una sala y dice en voz alta el código de 5 letras; los demás lo escriben y entran. No hay chat, ni texto libre entre los jugadores, ni cuentas: las salas son privadas y los nombres se eligen de listas.

COLECCIONÁ Y VESTITE
Encontrá las figuritas escondidas para tu álbum, descubrí doce cosas secretas que puede hacer papá y probate gorros, anteojos y más cosas divertidas, a los chicos y al mismo papá.

PARA LOS ADULTOS
• Sin anuncios, sin rastreo, sin cuentas.
• El Parque, el tutorial y unirse a la partida en línea de un amigo son gratis. Una sola compra, el Juego completo, abre todos los demás mundos y permite crear partidas en línea. Sin suscripciones.
• El progreso queda en el dispositivo. Un código de la pantalla para adultos lo pasa a otro dispositivo.
• Lo que es para adultos (el código, las copias, borrar todo, el texto de privacidad, compartir el enlace de una sala, la compra) está detrás de una pregunta para adultos.
• Después del primer inicio, el juego anda sin internet; solo las salas en línea lo necesitan.
• En español, inglés, portugués y ruso.
• Política de privacidad: https://atrapar.bebebegames.com/privacy

PENSADO POR CHICOS
La idea y la historia las pensaron tres chicos: Kostya, Italo y Marco. El juego lo hizo Andrei, con Claude.
```

## Categoría y etiquetas

- Categoría: **Juegos → Casuales**.
- Etiquetas (las más cercanas de la lista de Play, hasta cinco): Casual, Arcade, Multijugador, Familiar, Para chicos.
- Contacto: `support@bebebegames.com`; sitio `https://atrapar.bebebegames.com/`; política de privacidad `https://atrapar.bebebegames.com/privacy`.

## Para una versión sin la compra (antes de SPEC-055)

La viñeta de la compra de arriba solo es cierta en una versión con cobro (SPEC-055). **Hasta entonces, pegá estas dos viñetas en su lugar** (la segunda y la cuarta de PARA LOS PAPÁS), para que la ficha nunca diga que hay una compra que la versión no tiene; volvé a las de arriba cuando salga la compra.

> • Todos los mundos, el tutorial y las partidas en línea son gratis. Sin publicidad, sin suscripciones.
> • Lo que es para adultos (el código, las copias, borrar todo, el texto de privacidad, compartir el enlace de una sala) está detrás de una pregunta para adultos.
