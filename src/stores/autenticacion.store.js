import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { servicioAutenticacion } from '../services/autenticacion.service'

const CLAVE_TOKEN = 'portal_paciente_token'
const CLAVE_USUARIO = 'portal_paciente_usuario'
const CLAVE_PACIENTE = 'portal_paciente_datos'

export const useAlmacenAutenticacion = defineStore('autenticacion', () => {
  // Estado
  const token = ref(localStorage.getItem(CLAVE_TOKEN) || null)
  const usuario = ref(JSON.parse(localStorage.getItem(CLAVE_USUARIO) || 'null'))
  const paciente = ref(JSON.parse(localStorage.getItem(CLAVE_PACIENTE) || 'null'))
  const cargando = ref(false)
  const error = ref(null)
  // Indica si en esta carga de la app ya se refrescaron permisos y perfil desde el API
  // (no se confía en lo guardado en localStorage, que el usuario puede manipular).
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
      localStorage.setItem(CLAVE_TOKEN, token.value)
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario.value))
      if (paciente.value) {
        localStorage.setItem(CLAVE_PACIENTE, JSON.stringify(paciente.value))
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
      localStorage.setItem(CLAVE_TOKEN, token.value)
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario.value))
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
   */
  async function obtenerPerfil() {
    cargando.value = true
    try {
      const respuesta = await servicioAutenticacion.obtenerPerfil()
      usuario.value = respuesta.datos
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario.value))
      perfilSincronizado.value = true
    } catch (err) {
      if (err?.response?.status === 401) cerrarSesion()
    } finally {
      cargando.value = false
    }
  }

  function cerrarSesion() {
    token.value = null
    usuario.value = null
    paciente.value = null
    error.value = null
    perfilSincronizado.value = false
    localStorage.removeItem(CLAVE_TOKEN)
    localStorage.removeItem(CLAVE_USUARIO)
    localStorage.removeItem(CLAVE_PACIENTE)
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
    cerrarSesion,
  }
})
