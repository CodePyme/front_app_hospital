/**
 * Utilidades mínimas para leer el JWT de la sesión en el navegador.
 * Solo se decodifica el payload para conocer la expiración (`exp`); la firma la valida el API.
 */

/**
 * Decodifica un segmento base64url a texto UTF-8.
 *
 * @param {string} segmento Segmento del JWT en base64url.
 * @returns {string} Texto decodificado.
 * @author calvarez
 */
function decodificarBase64Url(segmento) {
  const base64 = segmento.replace(/-/g, '+').replace(/_/g, '/')
  const relleno = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4))
  const binario = atob(base64 + relleno)
  const bytes = Uint8Array.from(binario, (caracter) => caracter.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/**
 * Obtiene la fecha de expiración (`exp`, en segundos epoch) del payload de un JWT.
 *
 * @param {string|null} token JWT de la sesión.
 * @returns {number|null} Valor de `exp` en segundos, o null si el token no es válido o no lo trae.
 * @author calvarez
 */
export function obtenerExpiracionToken(token) {
  if (!token || typeof token !== 'string') return null
  const partes = token.split('.')
  if (partes.length !== 3) return null
  try {
    const payload = JSON.parse(decodificarBase64Url(partes[1]))
    return typeof payload?.exp === 'number' ? payload.exp : null
  } catch {
    return null
  }
}

/**
 * Indica si el JWT ya expiró (o no se puede leer). Un token ilegible se trata como expirado
 * para no mantener una sesión con un token corrupto.
 *
 * @param {string|null} token JWT de la sesión.
 * @param {number} margenSegundos Margen de seguridad antes de la expiración real.
 * @returns {boolean} true si el token expiró o no es válido.
 * @author calvarez
 */
export function tokenExpirado(token, margenSegundos = 5) {
  if (!token) return true
  const expiracion = obtenerExpiracionToken(token)
  if (expiracion === null) return true
  return Date.now() / 1000 >= expiracion - margenSegundos
}
