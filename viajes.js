// Un libro por viaje. Para añadir uno nuevo basta con copiar un bloque y cambiar sus datos:
// el aspecto del lomo sale solo a partir del id, salvo que se fije en `lomo`.
//
//   id        identificador único (también es el ancla de la URL: #madrid-2026)
//   titulo    lo que se lee en el lomo y en la portada
//   subtitulo línea pequeña de la portada
//   fecha     día del viaje (AAAA-MM-DD). Hasta ese día la carta sigue cerrada.
//   url       web del itinerario, que se abre en la página izquierda del libro
//   fotos     fotos fijas del repositorio (img/viajes/...), además de las que se añadan
//             desde la propia carta. Cada una: { src: 'img/viajes/x.jpg', pie: '...' }
//   lomo      opcional: { color, alto, ancho, estilo } para forzar el aspecto
const VIAJES = [
  {
    id: 'madrid-2026',
    titulo: 'Madrid',
    subtitulo: 'Nuestro primer viaje',
    fecha: '2026-12-26',
    url: 'https://alvaromdx.github.io/nuestro-primer-viaje/',
    fotos: [],
    lomo: { color: '#6e1f25', estilo: 'bandas' },
  },
];

// Capacidad de la estantería: dos baldas de diez.
const CAPACIDAD = 20;
const POR_BALDA = 10;
