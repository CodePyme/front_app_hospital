import clienteApi from './api.service'

export const servicioResultados = {
  /**
   * Obtiene el listado de órdenes de laboratorio para el paciente en sesión
   */
  async obtenerOrdenes(params = {}) {
    const respuesta = await clienteApi.get('/resultados', { params })
    return respuesta.data
  },

  /**
   * Obtiene el detalle (estudios, analitos, PDF) de una orden seleccionada
   */
  async obtenerDetalleOrden(internalNumber, clientCode = '') {
    const respuesta = await clienteApi.post('/resultados/detalle', {
      internalNumber,
      clientCode,
    })
    return respuesta.data
  },

  /**
   * Genera la URL del endpoint que entrega el PDF de una orden. El API ya no acepta URLs del
   * cliente: el PDF se obtiene en el servidor a partir del número de orden, validando que
   * pertenezca al paciente.
   *
   * @param {string} internalNumber Número interno de la orden.
   * @returns {string} URL del endpoint de PDF, o '' si no hay número de orden.
   * @author calvarez
   * @modified calvarez 2026-12-01 - Se envía el número de orden en vez de la URL de Labcore.
   */
  obtenerUrlPdf(internalNumber) {
    if (!internalNumber) return ''
    const urlBase = clienteApi.defaults.baseURL || ''
    return `${urlBase}/resultados/pdf?internalNumber=${encodeURIComponent(internalNumber)}`
  },

  /**
   * Descarga el PDF de una orden como Blob.
   *
   * @param {string} internalNumber Número interno de la orden.
   * @returns {Promise<Blob>} Contenido del PDF.
   * @author calvarez
   * @modified calvarez 2026-12-01 - Recibe el número de orden en vez de la URL.
   */
  async descargarPdfBlob(internalNumber) {
    const urlFull = this.obtenerUrlPdf(internalNumber)
    const respuesta = await clienteApi.get(urlFull, { responseType: 'blob' })
    return respuesta.data
  },
}
