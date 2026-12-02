import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { servicioAutenticacion } from '../services/autenticacion.service'
import { tokenExpirado } from '../utils/jwt'
import { useAlmacenCitas } from './citas.store'
import { useAlmacenPacientes } from './pacientes.store'

const CLAVE_TOKEN = 'portal_paciente_token'
const CLAVE_USUARIO = 'portal_paciente_usuario'
const CLAVE_PACIENTE = 'portal_paciente_datos'
const CLAVES_SESION = [CLAVE_TOKEN, CLAVE_USUARIO, CLAVE_PACIENTE]

/**
 * Almacenamiento de la sesión. Se usa sessionStorage (y no localStorage) para que el token y
 * los datos del paciente se borren al cerrar la pestaña/navegador: reduce el riesgo en equipos
 * compartidos (hospital, cafés internet, familiares).
 */
const almacenamientoSesion = window.sessionStorage

/**
 * Borra los datos de sesión que versiones anteriores dejaban en localStorage (persistían
 * aunque se cerrara el navegador).
 *
 * @returns {void}
 * @author calvarez
 */
function eliminarSesionLegadaLocalStorage() {
  try {
    CLAVES_SESION.forEach((clave) => window.localStorage.removeItem(clave))
  } catch {
    // Almacenamiento bloqueado por el navegador: no hay nada que migrar.
  }
}

/**
 * Lee y parsea un JSON del almacenamiento de sesión sin romper la app si está corrupto.
 *
 * @param {string} clave Clave a leer.
 * @returns {*} Valor parseado o null.
 * @author calvarez
 */
function leerJsonSesion(clave) {
  try {
    return JSON.parse(almacenamientoSesion.getItem(clave) || 'null')
  } catch {
    return null
  }
}

/**
 * Guarda un valor (string u objeto) en el almacenamiento de sesión.
 *
 * @param {string} clave Clave a escribir.
 * @param {*} valor Valor a guardar; los objetos se serializan a JSON.
 * @returns {void}
 * @author calvarez
 */
function guardarEnSesion(clave, valor) {
  almacenamientoSesion.setItem(clave, typeof valor === 'string' ? valor : JSON.stringify(valor))
}

eliminarSesionLegadaLocalStorage()

export const useAlmacenAutenticacion = defineStore('autenticacion', () => {
  // Estado
  const token = ref(almacenamientoSesion.getItem(CLAVE_TOKEN) || null)
  const usuario = ref(leerJsonSesion(CLAVE_USUARIO))
  const paciente = ref(leerJsonSesion(CLAVE_PACIENTE))
  const cargando = ref(false)
  const error = ref(null)
  // Indica si en esta carga de la app ya se refrescaron permisos y perfil desde el API
  // (no se confía en lo guardado en sessionStorage, que el usuario puede manipular).
  const perfilSincronizado = ref(false)

  // Getters
  const estaAutenticado = computed(() => !!token.value)
  const nombreCompleto = computed(() => {
    if (paciente.value) {
      return `${paciente.value.nombres} ${paciente.value.apellidos}`.trim()
    }
    return usuario.value ? `${usuario.value.nombres} ${usuario.value.apellidos}`.trim() : ''
  })
  const rolUsuario = computed(() => usuario.value?.rol || '')
  // El API decide quién es super admin (correo reservado + tenant plataforma); nunca el front.
  const esSuperAdmin = computed(() => usuario.value?.esSuperAdmin === true)
  const permisos = computed(() => {
    if (!usuario.value) return []
    return Array.isArray(usuario.value.permisos) ? usuario.value.permisos : []
  })

  function tienePermiso(permisoRequerido) {
    if (!estaAutenticado.value) return false
    if (!permisoRequerido) return true

    const listaPermisos = permisos.value
    if (listaPermisos.includes('*')) return true

    if (Array.isArray(permisoRequerido)) {
      return permisoRequerido.some((p) => listaPermisos.includes(p))
    }

    return listaPermisos.includes(permisoRequerido)
  }

  // Acciones
  async function solicitarOtp(datos) {
    cargando.value = true
    error.value = null
    try {
      const respuesta = await servicioAutenticacion.solicitarOtp(datos)
      return respuesta
    } catch (err) {
      error.value = err.response?.data?.message || 'Error al solicitar el código de autenticación'
      throw err
    } finally {
      cargando.value = false
    }
  }

  async function verificarOtp(datos) {
    cargando.value = true
    error.value = null
    try {
      const respuesta = await servicioAutenticacion.verificarOtp(datos)
      token.value = respuesta.datos.token
      usuario.value = respuesta.datos.usuario
      paciente.value = respuesta.datos.paciente || null
      guardarEnSesion(CLAVE_TOKEN, token.value)
      guardarEnSesion(CLAVE_USUARIO, usuario.value)
      if (paciente.value) {
        guardarEnSesion(CLAVE_PACIENTE, paciente.value)
      }
      return respuesta
    } catch (err) {
      error.value = err.response?.data?.message || 'Error al verificar el código dinámico'
      throw err
    } finally {
      cargando.value = false
    }
  }

  async function iniciarSesion(correoElectronico, contrasena) {
    cargando.value = true
    error.value = null
    try {
      const respuesta = await servicioAutenticacion.iniciarSesion({
        correoElectronico,
        contrasena,
      })
      token.value = respuesta.datos.token
      usuario.value = respuesta.datos.usuario
      guardarEnSesion(CLAVE_TOKEN, token.value)
      guardarEnSesion(CLAVE_USUARIO, usuario.value)
      return respuesta
    } catch (err) {
      error.value = err.response?.data?.message || 'Error al iniciar sesión'
      throw err
    } finally {
      cargando.value = false
    }
  }

  /**
   * Refresca el usuario y sus permisos desde el API.
   * Un 401 cierra la sesión (lo maneja el interceptor); otros errores conservan la sesión.
   *
   * @returns {Promise<void>}
   * @author calvarez
   * @modified calvarez 2026-12-01 - Marca el perfil como sincronizado y ya no cierra sesión por
   *   errores de red.
   * @modified calvarez 2026-12-01 - Persiste en sessionStorage en vez de localStorage.
   */
  async function obtenerPerfil() {
    cargando.value = true
    try {
      const respuesta = await servicioAutenticacion.obtenerPerfil()
      usuario.value = respuesta.datos
      guardarEnSesion(CLAVE_USUARIO, usuario.value)
      perfilSincronizado.value = true
    } catch (err) {
      if (err?.response?.status === 401) cerrarSesion()
    } finally {
      cargando.value = false
    }
  }

  /**
   * Indica si hay un token en sesión pero ya expiró según su claim `exp`.
   *
   * @returns {boolean} true si existe token y está vencido (o es ilegible).
   * @author calvarez
   */
  function sesionExpirada() {
    return !!token.value && tokenExpirado(token.value)
  }

  /**
   * Cierra la sesión: limpia el estado en memoria y el almacenamiento del navegador.
   *
   * @returns {void}
   * @author calvarez
   * @modified calvarez 2026-12-01 - Limpia sessionStorage y cualquier resto en localStorage.
   * @modified calvarez 2026-12-01 - Reinicia los stores de citas y pacientes para no dejar en
   *   memoria datos clínicos del paciente anterior. El store de configuración solo guarda el
   *   branding del tenant (no datos del usuario), por eso no se reinicia.
   */
  function cerrarSesion() {
    token.value = null
    usuario.value = null
    paciente.value = null
    error.value = null
    perfilSincronizado.value = false
    CLAVES_SESION.forEach((clave) => almacenamientoSesion.removeItem(clave))
    eliminarSesionLegadaLocalStorage()
    useAlmacenCitas().reiniciarEstado()
    useAlmacenPacientes().reiniciarEstado()
  }

  return {
    token,
    usuario,
    paciente,
    cargando,
    error,
    estaAutenticado,
    nombreCompleto,
    rolUsuario,
    esSuperAdmin,
    perfilSincronizado,
    permisos,
    tienePermiso,
    solicitarOtp,
    verificarOtp,
    iniciarSesion,
    obtenerPerfil,
    sesionExpirada,
    cerrarSesion,
  }
})
