/**
 * Utilidades geométricas para la navegación en vivo sobre el plano del hospital.
 * Trabajan en coordenadas del lienzo SVG (x, y en píxeles del plano de 1024 x 682).
 */

/**
 * Distancia euclidiana entre dos puntos.
 *
 * @param {{x:number,y:number}} a Punto inicial.
 * @param {{x:number,y:number}} b Punto final.
 * @returns {number} Distancia en píxeles.
 * @author calvarez
 */
export function distanciaEntrePuntos(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Longitud total de una polilínea.
 *
 * @param {Array<{x:number,y:number}>} puntos Vértices de la ruta.
 * @returns {number} Longitud en píxeles.
 * @author calvarez
 */
export function longitudPolilinea(puntos) {
  let total = 0
  for (let i = 0; i < puntos.length - 1; i++) total += distanciaEntrePuntos(puntos[i], puntos[i + 1])
  return total
}

/**
 * Proyecta un punto sobre la polilínea: encuentra el punto de la ruta más cercano, el tramo
 * en el que está y cuánto se ha recorrido. Ante empate se elige el tramo posterior, para que
 * al estar sobre un vértice se considere que ya se empezó el siguiente tramo.
 *
 * @param {{x:number,y:number}} punto Posición del paciente.
 * @param {Array<{x:number,y:number}>} puntos Vértices de la ruta.
 * @returns {{indiceSegmento:number, punto:{x:number,y:number}, distanciaRecorrida:number, distanciaALaRuta:number}|null}
 * @author calvarez
 */
export function proyectarEnPolilinea(punto, puntos) {
  if (!punto || !Array.isArray(puntos) || puntos.length < 2) return null

  let mejor = null
  let acumulado = 0
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i]
    const b = puntos[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const largo2 = dx * dx + dy * dy
    const largo = Math.sqrt(largo2)
    const t = largo2 === 0 ? 0 : Math.min(1, Math.max(0, ((punto.x - a.x) * dx + (punto.y - a.y) * dy) / largo2))
    const proyectado = { x: a.x + t * dx, y: a.y + t * dy }
    const distancia = distanciaEntrePuntos(punto, proyectado)

    if (!mejor || distancia <= mejor.distanciaALaRuta + 0.01) {
      mejor = {
        indiceSegmento: i,
        punto: proyectado,
        distanciaRecorrida: acumulado + t * largo,
        distanciaALaRuta: distancia,
      }
    }
    acumulado += largo
  }
  return mejor
}

/**
 * Divide la ruta en el tramo ya recorrido y el que falta, a partir de una proyección.
 *
 * @param {Array<{x:number,y:number}>} puntos Vértices de la ruta.
 * @param {{indiceSegmento:number, punto:{x:number,y:number}}} proyeccion Resultado de proyectarEnPolilinea.
 * @returns {{recorrida: Array<{x:number,y:number}>, restante: Array<{x:number,y:number}>}}
 * @author calvarez
 */
export function dividirPolilinea(puntos, proyeccion) {
  if (!proyeccion) return { recorrida: [], restante: puntos || [] }
  const corte = proyeccion.indiceSegmento + 1
  return {
    recorrida: [...puntos.slice(0, corte), proyeccion.punto],
    restante: [proyeccion.punto, ...puntos.slice(corte)],
  }
}

/**
 * Punto ubicado a una distancia dada a lo largo de la ruta (para la caminata simulada).
 *
 * @param {Array<{x:number,y:number}>} puntos Vértices de la ruta.
 * @param {number} distancia Distancia recorrida desde el inicio, en píxeles.
 * @returns {{x:number,y:number, terminado:boolean}}
 * @author calvarez
 */
export function puntoADistancia(puntos, distancia) {
  let restante = Math.max(0, distancia)
  for (let i = 0; i < puntos.length - 1; i++) {
    const largo = distanciaEntrePuntos(puntos[i], puntos[i + 1])
    if (restante <= largo) {
      const t = largo === 0 ? 0 : restante / largo
      return {
        x: puntos[i].x + t * (puntos[i + 1].x - puntos[i].x),
        y: puntos[i].y + t * (puntos[i + 1].y - puntos[i].y),
        terminado: false,
      }
    }
    restante -= largo
  }
  const ultimo = puntos[puntos.length - 1]
  return { x: ultimo.x, y: ultimo.y, terminado: true }
}

/**
 * Ángulo de la dirección de a hacia b, en grados en sentido horario desde "arriba" del mapa
 * (0° = hacia arriba, 90° = hacia la derecha), que es como se rota la flecha en el SVG.
 *
 * @param {{x:number,y:number}} a Punto inicial.
 * @param {{x:number,y:number}} b Punto final.
 * @returns {number} Ángulo entre 0 y 360.
 * @author calvarez
 */
export function anguloEntrePuntos(a, b) {
  const grados = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
  return (grados + 360) % 360
}

/**
 * Acerca suavemente un ángulo a otro por el camino más corto (evita giros de 350°).
 *
 * @param {number} actual Ángulo actual en grados.
 * @param {number} objetivo Ángulo objetivo en grados.
 * @param {number} factor Fracción del recorrido a avanzar (0..1).
 * @returns {number} Nuevo ángulo entre 0 y 360.
 * @author calvarez
 */
export function interpolarAngulo(actual, objetivo, factor) {
  const diferencia = ((objetivo - actual + 540) % 360) - 180
  return (actual + diferencia * factor + 360) % 360
}

/**
 * Convierte una secuencia de puntos al formato del atributo "points" de SVG.
 *
 * @param {Array<{x:number,y:number}>} puntos Vértices.
 * @returns {string} Cadena "x,y x,y ...".
 * @author calvarez
 */
export function aPuntosSvg(puntos) {
  return (puntos || []).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}
