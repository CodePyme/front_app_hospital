import clienteApi from './api.service'

export const servicioImagenes = {
  /**
   * Solicita al backend un acceso de un solo uso al visor de imágenes diagnósticas (Agfa Xero)
   * para el paciente en sesión.
   *
   * @param {string} [numeroAcceso] Número de acceso del estudio; si no se envía se muestran todos los estudios.
   * @returns {Promise<{ exito: boolean, mensaje: string, datos: { urlVisor: string, duracionSegundos: number, modo: string } }>}
   * @author calvarez
   */
  async generarAccesoVisor(numeroAcceso) {
    const cuerpo = numeroAcceso ? { numeroAcceso } : {}
    const respuesta = await clienteApi.post('/imagenes-diagnosticas/visor', cuerpo)
    return respuesta.data
  },
}
