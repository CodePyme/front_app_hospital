import axios from 'axios'
import { useAlmacenAutenticacion } from '../stores/autenticacion.store'
import router from '../router'

const hostname = window.location.hostname

/**
 * Indica si el front corre en un equipo de desarrollo. Comparación exacta: antes se usaba
 * hostname.includes('local'), que también aceptaba dominios como "hospital-local.com" o
 * "localhost.atacante.com" y enviaba el tenant/URL de desarrollo.
 *
 * @param {string} nombreHost window.location.hostname.
 * @returns {boolean} true si es localhost, loopback IPv4/IPv6 o un subdominio *.localhost.
 * @author calvarez
 */
function esHostLocal(nombreHost) {
  const host = String(nombreHost || '').toLowerCase()
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host === '::1' ||
    host.endsWith('.localhost')
  )
}

const isLocalhost = esHostLocal(hostname)

// API URL: usa la variable de entorno VITE_URL_API (obligatoria en producción),
// o fallback automático para desarrollo local.
const urlBase = import.meta.env.VITE_URL_API || (isLocalhost
  ? 'http://localhost:3000/api/v1'
  : (() => { console.error('❌ VITE_URL_API no está configurada en producción'); return '' })()
)

// Dominio del tenant: en producción usamos el hostname del frontend.
// El tenant debe estar registrado con este dominio en la base de datos maestra.
const tenantDomain = isLocalhost
  ? (import.meta.env.VITE_TENANT_DOMAIN || 'localhost')
  : hostname

const clienteApi = axios.create({
  baseURL: urlBase,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    // Enviamos el dominio del tenant al backend para resolver la conexión correcta
    'X-Tenant-Domain': tenantDomain,
  },
})

/**
 * Interceptor de solicitud: agrega el token JWT automáticamente. Si el token ya expiró (claim
 * `exp`), cierra la sesión, lleva al login y cancela la petición para no enviar un token vencido.
 *
 * @param {import('axios').InternalAxiosRequestConfig} configuracion Configuración de la petición.
 * @returns {import('axios').InternalAxiosRequestConfig} Configuración con el header Authorization.
 * @author calvarez
 * @modified calvarez 2026-12-01 - Valida la expiración del JWT antes de enviar la petición.
 */
clienteApi.interceptors.request.use(
  (configuracion) => {
    const almacenAuth = useAlmacenAutenticacion()
    if (almacenAuth.token && almacenAuth.sesionExpirada()) {
      almacenAuth.cerrarSesion()
      router.push({ name: 'iniciar-sesion' })
      throw new axios.CanceledError('La sesión expiró')
    }
    if (almacenAuth.token) {
      configuracion.headers.Authorization = `Bearer ${almacenAuth.token}`
    }
    return configuracion
  },
  (error) => Promise.reject(error),
)

// Interceptor de respuesta: maneja errores 401 redirigiendo al login
clienteApi.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    if (error.response?.status === 401) {
      const almacenAuth = useAlmacenAutenticacion()
      almacenAuth.cerrarSesion()
      router.push({ name: 'iniciar-sesion' })
    }
    return Promise.reject(error)
  },
)

export default clienteApi
