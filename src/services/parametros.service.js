import clienteApi from './api.service'

export const servicioParametros = {
  /**
   * Obtiene las integraciones con el valor y el origen de cada parámetro (los secretos nunca llegan).
   *
   * @returns {Promise<{ exito: boolean, datos: { integraciones: Array, cifradoDisponible: boolean } }>}
   * @author calvarez
   */
  async obtenerIntegraciones() {
    const respuesta = await clienteApi.get('/parametros-integracion')
    return respuesta.data
  },

  /**
   * Guarda o restablece (null) parámetros de una integración.
   *
   * @param {string} codigoIntegracion Código de la integración (ej. labcore).
   * @param {Record<string, string|null>} valores Clave → valor nuevo o null para volver al .env.
   * @returns {Promise<object>} Integraciones actualizadas.
   * @author calvarez
   */
  async actualizarIntegracion(codigoIntegracion, valores) {
    const respuesta = await clienteApi.put(`/parametros-integracion/${encodeURIComponent(codigoIntegracion)}`, { valores })
    return respuesta.data
  },

  /**
   * Obtiene los últimos cambios realizados a los parámetros.
   *
   * @param {number} limite Cantidad de registros.
   * @returns {Promise<object>} Registros de auditoría.
   * @author calvarez
   */
  async obtenerAuditoria(limite = 30) {
    const respuesta = await clienteApi.get('/parametros-integracion/auditoria', { params: { limite } })
    return respuesta.data
  },
}
