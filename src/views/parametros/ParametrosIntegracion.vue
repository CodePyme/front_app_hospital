<template>
  <LayoutPrincipal>
    <!-- Encabezado -->
    <div class="d-flex flex-column flex-sm-row align-start align-sm-center justify-space-between mb-4 mb-sm-6 gap-3 border-b pb-4">
      <div>
        <div class="d-flex align-center flex-wrap gap-2 mb-1">
          <v-icon icon="mdi-api" color="primary" size="28" />
          <h1 class="text-h5 font-weight-bold text-primary mb-0">Integraciones</h1>
          <v-chip color="primary" variant="tonal" size="small" class="font-weight-bold">Administración</v-chip>
        </div>
        <p class="text-caption text-medium-emphasis mb-0">
          URLs, usuarios, contraseñas y tiempos de espera de los servicios externos. Lo que se guarda aquí
          reemplaza al archivo .env del servidor; si un valor no se guarda, se usa el del .env.
        </p>
      </div>
      <v-btn
        color="primary"
        variant="tonal"
        rounded="pill"
        prepend-icon="mdi-refresh"
        class="text-none font-weight-bold"
        :loading="cargando"
        @click="cargarDatos"
      >
        Actualizar
      </v-btn>
    </div>

    <v-alert v-if="mensajeError" type="error" variant="tonal" class="mb-4 rounded-xl" closable @click:close="mensajeError = null">
      {{ mensajeError }}
    </v-alert>

    <v-alert v-if="!cargando && !cifradoDisponible" type="warning" variant="tonal" class="mb-4 rounded-xl" icon="mdi-lock-alert-outline">
      Las contraseñas solo se pueden cambiar en el servidor (.env) hasta que se configure la llave de cifrado
      <strong>PARAMETROS_CLAVE_CIFRADO</strong>. URLs, usuarios y tiempos sí se pueden editar aquí.
    </v-alert>

    <div v-if="cargando && integraciones.length === 0" class="d-flex justify-center py-10">
      <v-progress-circular indeterminate color="primary" />
    </div>

    <!-- Tarjeta por integración -->
    <v-row dense>
      <v-col v-for="integracion in integraciones" :key="integracion.codigo" cols="12" lg="6">
        <v-card rounded="xl" elevation="0" class="border h-100">
          <v-card-item>
            <template #prepend>
              <v-avatar color="primary" variant="tonal" size="40">
                <v-icon :icon="iconoIntegracion(integracion.codigo)" />
              </v-avatar>
            </template>
            <v-card-title class="text-subtitle-1 font-weight-bold text-primary text-wrap">{{ integracion.nombre }}</v-card-title>
            <v-card-subtitle class="text-wrap">{{ integracion.descripcion }}</v-card-subtitle>
            <template #append>
              <v-btn
                v-if="puedeEditar"
                color="warning"
                variant="flat"
                rounded="pill"
                size="small"
                prepend-icon="mdi-pencil"
                class="text-none font-weight-bold"
                @click="abrirEdicion(integracion)"
              >
                Editar
              </v-btn>
            </template>
          </v-card-item>
          <v-divider />
          <v-list density="compact" class="py-0">
            <v-list-item v-for="parametro in integracion.parametros" :key="parametro.clave" class="py-2">
              <div class="d-flex align-center justify-space-between gap-2">
                <div class="overflow-hidden">
                  <div class="text-body-2 font-weight-medium">{{ parametro.etiqueta }}</div>
                  <div class="text-caption text-medium-emphasis texto-valor">{{ textoValor(parametro) }}</div>
                </div>
                <v-chip :color="colorFuente(parametro.fuente)" size="x-small" variant="tonal" class="flex-shrink-0 font-weight-bold">
                  {{ textoFuente(parametro.fuente) }}
                </v-chip>
              </div>
            </v-list-item>
          </v-list>
        </v-card>
      </v-col>
    </v-row>

    <!-- Auditoría de cambios -->
    <v-card rounded="xl" elevation="0" class="border mt-6">
      <v-card-title class="text-subtitle-1 font-weight-bold text-primary d-flex align-center gap-2">
        <v-icon icon="mdi-history" color="primary" />
        Últimos cambios
      </v-card-title>
      <v-divider />
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Parámetro</th>
            <th>Acción</th>
            <th>Cambio</th>
            <th>Usuario</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="registro in auditoria" :key="registro.id">
            <td class="text-no-wrap">{{ formatearFecha(registro.creadoEn) }}</td>
            <td><code>{{ registro.clave }}</code></td>
            <td>
              <v-chip size="x-small" :color="registro.accion === 'restablecer' ? 'info' : 'warning'" variant="tonal">
                {{ registro.accion === 'restablecer' ? 'Volvió al .env' : 'Actualizado' }}
              </v-chip>
            </td>
            <td class="texto-valor">{{ registro.valorAnterior ?? '—' }} → {{ registro.valorNuevo ?? '.env' }}</td>
            <td>{{ registro.usuarioCorreo || '—' }}</td>
          </tr>
          <tr v-if="auditoria.length === 0">
            <td colspan="5" class="text-center text-medium-emphasis py-6">Aún no hay cambios registrados.</td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Edición en pantalla completa: botones arriba, sin pie de botones -->
    <v-dialog v-model="dialogoEdicion" fullscreen transition="dialog-bottom-transition">
      <v-card v-if="integracionEditada">
        <v-toolbar color="primary">
          <v-toolbar-title class="text-white">Editar · {{ integracionEditada.nombre }}</v-toolbar-title>
          <v-spacer />
          <v-btn color="error" variant="flat" class="text-white mr-2" :disabled="guardando" @click="cerrarEdicion">Cancelar</v-btn>
          <v-btn color="success" variant="flat" class="mr-2" :loading="guardando" @click="guardarCambios">Guardar</v-btn>
        </v-toolbar>
        <v-card-text class="pa-4 pa-md-8">
          <v-alert type="info" variant="tonal" class="mb-6 rounded-xl" density="compact">
            Si cambias la URL del servidor debes escribir de nuevo la contraseña: así nadie puede enviar las
            credenciales guardadas a otro servidor. Los cambios aplican en máximo 1 minuto y quedan en el historial.
          </v-alert>
          <v-form ref="formularioRef" @submit.prevent="guardarCambios">
            <v-row>
              <v-col v-for="parametro in integracionEditada.parametros" :key="parametro.clave" cols="12" md="6">
                <v-text-field
                  v-model="formulario[parametro.clave]"
                  :label="parametro.etiqueta"
                  :type="tipoCampo(parametro)"
                  :hint="parametro.descripcion"
                  persistent-hint
                  :placeholder="parametro.tipo === 'secreto' ? (parametro.configurado ? 'Configurada · dejar vacío para conservarla' : 'Sin configurar') : (parametro.configurado ? '' : 'Sin configurar · dejar vacío para no cambiarlo')"
                  :disabled="restablecer[parametro.clave] || (parametro.tipo === 'secreto' && !cifradoDisponible)"
                  :rules="reglasCampo(parametro)"
                  autocomplete="off"
                  variant="outlined"
                />
                <v-checkbox
                  v-if="parametro.fuente === 'bd'"
                  v-model="restablecer[parametro.clave]"
                  label="Volver a usar el valor del .env"
                  density="compact"
                  hide-details
                  color="info"
                />
                <div class="text-caption text-medium-emphasis mt-1">
                  <code>{{ parametro.clave }}</code> · {{ textoFuente(parametro.fuente) }}
                </div>
              </v-col>
            </v-row>
          </v-form>
        </v-card-text>
      </v-card>
    </v-dialog>
  </LayoutPrincipal>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import LayoutPrincipal from '../../layouts/LayoutPrincipal.vue'
import { servicioParametros } from '../../services/parametros.service'
import { useAlmacenAutenticacion } from '../../stores/autenticacion.store'
import { usarAlertas } from '../../composables/usarAlertas'
import { registrarError } from '../../utils/registro'

const almacenAuth = useAlmacenAutenticacion()
const { mostrarExito } = usarAlertas()

const integraciones = ref([])
const auditoria = ref([])
const cifradoDisponible = ref(true)
const cargando = ref(false)
const guardando = ref(false)
const mensajeError = ref(null)
const dialogoEdicion = ref(false)
const integracionEditada = ref(null)
const formularioRef = ref(null)
const formulario = reactive({})
const restablecer = reactive({})

const puedeEditar = computed(() => almacenAuth.tienePermiso('parametros.editar'))

/**
 * Traduce un error del API a un mensaje legible (incluye la lista de validaciones).
 *
 * @param {any} error Error de axios.
 * @returns {string} Mensaje para mostrar.
 * @author calvarez
 */
function obtenerMensajeError(error) {
  const mensaje = error?.response?.data?.message
  if (Array.isArray(mensaje)) return mensaje.join(' ')
  return mensaje || 'No fue posible completar la operación. Intenta de nuevo.'
}

/**
 * Carga las integraciones y el historial de cambios.
 *
 * @returns {Promise<void>}
 * @author calvarez
 */
async function cargarDatos() {
  cargando.value = true
  mensajeError.value = null
  try {
    const [respuestaIntegraciones, respuestaAuditoria] = await Promise.all([
      servicioParametros.obtenerIntegraciones(),
      servicioParametros.obtenerAuditoria(30),
    ])
    integraciones.value = respuestaIntegraciones?.datos?.integraciones || []
    cifradoDisponible.value = respuestaIntegraciones?.datos?.cifradoDisponible !== false
    auditoria.value = respuestaAuditoria?.datos || []
  } catch (error) {
    registrarError('Carga de parámetros de integración', error)
    mensajeError.value = obtenerMensajeError(error)
  } finally {
    cargando.value = false
  }
}

/**
 * Abre la edición de una integración con sus valores actuales (los secretos quedan vacíos).
 *
 * @param {object} integracion Integración a editar.
 * @author calvarez
 */
function abrirEdicion(integracion) {
  integracionEditada.value = integracion
  Object.keys(formulario).forEach((clave) => delete formulario[clave])
  Object.keys(restablecer).forEach((clave) => delete restablecer[clave])
  integracion.parametros.forEach((parametro) => {
    formulario[parametro.clave] = parametro.tipo === 'secreto' ? '' : (parametro.valor ?? '')
    restablecer[parametro.clave] = false
  })
  dialogoEdicion.value = true
}

/**
 * Cierra la edición sin guardar.
 *
 * @author calvarez
 */
function cerrarEdicion() {
  dialogoEdicion.value = false
  integracionEditada.value = null
}

/**
 * Arma solo los cambios reales: valores distintos, contraseñas escritas y restablecimientos.
 *
 * @returns {Record<string, string|null>} Cambios a enviar.
 * @author calvarez
 */
function construirCambios() {
  const cambios = {}
  integracionEditada.value.parametros.forEach((parametro) => {
    if (restablecer[parametro.clave]) {
      cambios[parametro.clave] = null
      return
    }
    const valor = String(formulario[parametro.clave] ?? '').trim()
    if (parametro.tipo === 'secreto') {
      if (valor) cambios[parametro.clave] = valor
    } else if (valor && valor !== (parametro.valor ?? '')) {
      cambios[parametro.clave] = valor
    }
  })
  return cambios
}

/**
 * Valida y guarda los cambios de la integración abierta.
 *
 * @returns {Promise<void>}
 * @author calvarez
 */
async function guardarCambios() {
  const { valid } = await formularioRef.value.validate()
  if (!valid) return
  const cambios = construirCambios()
  if (Object.keys(cambios).length === 0) {
    cerrarEdicion()
    return
  }
  guardando.value = true
  mensajeError.value = null
  try {
    const respuesta = await servicioParametros.actualizarIntegracion(integracionEditada.value.codigo, cambios)
    integraciones.value = respuesta?.datos?.integraciones || integraciones.value
    cerrarEdicion()
    mostrarExito('Los cambios se guardaron y aplican en máximo 1 minuto.', 'Integración actualizada')
    const respuestaAuditoria = await servicioParametros.obtenerAuditoria(30)
    auditoria.value = respuestaAuditoria?.datos || []
  } catch (error) {
    registrarError('Guardado de parámetros de integración', error)
    mensajeError.value = obtenerMensajeError(error)
    cerrarEdicion()
  } finally {
    guardando.value = false
  }
}

/**
 * Reglas de validación del campo según el tipo del parámetro (el API vuelve a validar).
 *
 * @param {object} parametro Definición del parámetro.
 * @returns {Array<Function>} Reglas de Vuetify.
 * @author calvarez
 */
function reglasCampo(parametro) {
  if (restablecer[parametro.clave] || parametro.tipo === 'secreto') return []
  // Vacío = no cambiar: el formato solo se valida cuando se escribe algo
  const vacio = (valor) => !String(valor ?? '').trim()
  const reglas = []
  if (parametro.tipo === 'url') {
    reglas.push((valor) => vacio(valor) || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(String(valor).trim()) || 'Debe ser una URL http o https válida')
  }
  if (parametro.tipo === 'numero') {
    reglas.push((valor) => vacio(valor) || /^\d+$/.test(String(valor).trim()) || 'Debe ser un número entero')
    if (parametro.minimo !== undefined) reglas.push((valor) => vacio(valor) || Number(valor) >= parametro.minimo || `Mínimo ${parametro.minimo}`)
    if (parametro.maximo !== undefined) reglas.push((valor) => vacio(valor) || Number(valor) <= parametro.maximo || `Máximo ${parametro.maximo}`)
  }
  return reglas
}

/**
 * Tipo de campo HTML según el tipo del parámetro.
 *
 * @param {object} parametro Definición del parámetro.
 * @returns {string} Tipo de input.
 * @author calvarez
 */
function tipoCampo(parametro) {
  if (parametro.tipo === 'secreto') return 'password'
  if (parametro.tipo === 'numero') return 'number'
  if (parametro.tipo === 'url') return 'url'
  return 'text'
}

/**
 * Texto visible del valor (los secretos nunca se muestran).
 *
 * @param {object} parametro Parámetro con su valor efectivo.
 * @returns {string} Texto.
 * @author calvarez
 */
function textoValor(parametro) {
  if (parametro.tipo === 'secreto') return parametro.configurado ? '•••••••• (configurada)' : 'Sin configurar'
  return parametro.valor ?? 'Sin configurar'
}

/**
 * Etiqueta del origen del valor.
 *
 * @param {string} fuente bd | env | sin_configurar.
 * @returns {string} Etiqueta.
 * @author calvarez
 */
function textoFuente(fuente) {
  return { bd: 'Portal', env: 'Servidor (.env)', sin_configurar: 'Sin configurar' }[fuente] || fuente
}

/**
 * Color del chip de origen (colores del tema).
 *
 * @param {string} fuente bd | env | sin_configurar.
 * @returns {string} Color del tema.
 * @author calvarez
 */
function colorFuente(fuente) {
  return { bd: 'success', env: 'info', sin_configurar: 'error' }[fuente] || 'info'
}

/**
 * Ícono de cada integración.
 *
 * @param {string} codigo Código de la integración.
 * @returns {string} Ícono MDI.
 * @author calvarez
 */
function iconoIntegracion(codigo) {
  return { sap_demograficos: 'mdi-account-search-outline', sap_citas: 'mdi-calendar-clock', labcore: 'mdi-flask-outline', xero: 'mdi-radiology-box-outline' }[codigo] || 'mdi-api'
}

/**
 * Formatea una fecha para el historial.
 *
 * @param {string} fecha Fecha ISO.
 * @returns {string} Fecha legible.
 * @author calvarez
 */
function formatearFecha(fecha) {
  return fecha ? new Date(fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—'
}

onMounted(cargarDatos)
</script>

<style scoped>
.texto-valor {
  word-break: break-all;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
</style>
