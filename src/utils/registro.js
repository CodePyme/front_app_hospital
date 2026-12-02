/**
 * Registro seguro de errores en consola.
 * Nunca se imprime el objeto de error completo: en errores de axios incluye la configuración
 * de la petición (header Authorization con el JWT) y la respuesta (datos clínicos del paciente).
 */

/**
 * Registra un error en consola solo en desarrollo y solo con datos no sensibles
 * (mensaje y código HTTP). En producción no escribe nada.
 *
 * @param {string} contexto Descripción breve de dónde ocurrió el error.
 * @param {unknown} error Error capturado (de axios u otro origen).
 * @returns {void}
 * @author calvarez
 */
export function registrarError(contexto, error) {
  if (!import.meta.env.DEV) return
  console.error(`[${contexto}]`, {
    mensaje: error?.message,
    estado: error?.response?.status,
  })
}
