import { watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useAlmacenAutenticacion } from '../stores/autenticacion.store'
import { usarAlertas } from './usarAlertas'

// Tiempo máximo sin actividad antes de cerrar la sesión (política de sesión: 15 minutos)
const MINUTOS_INACTIVIDAD = 15
// Cada cuánto se revisa si se superó el tiempo de inactividad o expiró el token
const INTERVALO_REVISION_MS = 30 * 1000
// Throttle: como máximo se registra una actividad por segundo (mousemove/scroll disparan mucho)
const THROTTLE_ACTIVIDAD_MS = 1000
const EVENTOS_ACTIVIDAD = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']

/**
 * Cierra la sesión tras un periodo sin actividad del usuario (o cuando el JWT expira) y lleva
 * a la pantalla de inicio de sesión con un aviso. Solo vigila mientras hay sesión activa.
 * Debe usarse dentro de un componente montado una sola vez (App.vue).
 *
 * @param {object} [opciones] Opciones del vigilante.
 * @param {number} [opciones.minutos=15] Minutos de inactividad permitidos.
 * @returns {{ registrarActividad: Function }} Permite marcar actividad manualmente.
 * @author calvarez
 */
export function usarInactividad({ minutos = MINUTOS_INACTIVIDAD } = {}) {
  const almacenAuth = useAlmacenAutenticacion()
  const enrutador = useRouter()
  const { mostrarAdvertencia } = usarAlertas()
  const limiteInactividadMs = minutos * 60 * 1000

  let ultimaActividad = Date.now()
  let idIntervalo = null
  let vigilando = false

  /**
   * Marca el momento de la última actividad, con throttle para no recalcular en cada evento.
   *
   * @returns {void}
   * @author calvarez
   */
  function registrarActividad() {
    const ahora = Date.now()
    if (ahora - ultimaActividad >= THROTTLE_ACTIVIDAD_MS) {
      ultimaActividad = ahora
    }
  }

  /**
   * Cierra la sesión, redirige al login y muestra el motivo al usuario.
   *
   * @param {string} mensaje Texto del aviso (se muestra con `text`, nunca como HTML).
   * @returns {void}
   * @author calvarez
   */
  function expirarSesion(mensaje) {
    detenerVigilancia()
    almacenAuth.cerrarSesion()
    enrutador.push({ name: 'iniciar-sesion' })
    mostrarAdvertencia(mensaje, 'Sesión cerrada')
  }

  /**
   * Revisa si se superó el tiempo de inactividad o si el token ya expiró.
   * Se calcula con marcas de tiempo, así funciona aunque la pestaña haya estado suspendida.
   *
   * @returns {void}
   * @author calvarez
   */
  function revisarSesion() {
    if (!almacenAuth.estaAutenticado) {
      detenerVigilancia()
      return
    }
    if (Date.now() - ultimaActividad >= limiteInactividadMs) {
      expirarSesion(`Por tu seguridad cerramos la sesión tras ${minutos} minutos sin actividad. Vuelve a iniciar sesión para continuar.`)
      return
    }
    if (almacenAuth.sesionExpirada()) {
      expirarSesion('Tu sesión expiró. Vuelve a iniciar sesión para continuar.')
    }
  }

  /**
   * Revisa la sesión apenas la pestaña vuelve a estar visible (el intervalo puede estar
   * pausado por el navegador mientras la pestaña está oculta).
   *
   * @returns {void}
   * @author calvarez
   */
  function alCambiarVisibilidad() {
    if (document.visibilityState === 'visible') revisarSesion()
  }

  /**
   * Empieza a escuchar la actividad del usuario y a revisar periódicamente la sesión.
   *
   * @returns {void}
   * @author calvarez
   */
  function iniciarVigilancia() {
    if (vigilando) return
    vigilando = true
    ultimaActividad = Date.now()
    EVENTOS_ACTIVIDAD.forEach((evento) => {
      window.addEventListener(evento, registrarActividad, { passive: true, capture: true })
    })
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    idIntervalo = window.setInterval(revisarSesion, INTERVALO_REVISION_MS)
  }

  /**
   * Deja de escuchar eventos y detiene la revisión periódica.
   *
   * @returns {void}
   * @author calvarez
   */
  function detenerVigilancia() {
    if (!vigilando) return
    vigilando = false
    EVENTOS_ACTIVIDAD.forEach((evento) => {
      window.removeEventListener(evento, registrarActividad, { capture: true })
    })
    document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    if (idIntervalo !== null) {
      window.clearInterval(idIntervalo)
      idIntervalo = null
    }
  }

  // Solo se vigila mientras hay sesión
  watch(
    () => almacenAuth.estaAutenticado,
    (autenticado) => {
      if (autenticado) iniciarVigilancia()
      else detenerVigilancia()
    },
    { immediate: true },
  )

  onBeforeUnmount(detenerVigilancia)

  return { registrarActividad }
}
