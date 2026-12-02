<template>
  <div>
    <v-alert v-if="mensajeError" type="error" variant="tonal" class="mb-4 rounded-xl" closable @click:close="mensajeError = null">
      {{ mensajeError }}
    </v-alert>

    <v-card elevation="0" class="pa-6 pa-md-10 border rounded-xl bg-white">
      <div class="d-flex flex-column flex-md-row align-center ga-6">
        <v-avatar color="primary" variant="tonal" size="96" class="flex-shrink-0">
          <v-icon size="52">mdi-radiology-box-outline</v-icon>
        </v-avatar>

        <div class="flex-grow-1 text-center text-md-left">
          <h3 class="text-h6 font-weight-bold text-primary mb-2">Tus estudios de imágenes diagnósticas</h3>
          <p class="text-body-2 text-grey-darken-1 mb-0">
            Consulta tus radiografías, ecografías, tomografías, resonancias y demás estudios en el visor
            de imágenes de la institución. Por tu seguridad, cada acceso es de un solo uso y expira a los pocos minutos.
          </p>
        </div>

        <div v-if="puedeVerImagenes" class="d-flex flex-column ga-2 flex-shrink-0 w-100 w-md-auto">
          <v-btn
            color="primary"
            size="large"
            prepend-icon="mdi-image-search-outline"
            :loading="cargandoVisor"
            :disabled="cargandoVentana"
            @click="abrirVisorEnModal"
          >
            Ver mis estudios
          </v-btn>
          <v-btn
            color="primary"
            variant="outlined"
            prepend-icon="mdi-open-in-new"
            :loading="cargandoVentana"
            :disabled="cargandoVisor"
            @click="abrirVisorEnVentana"
          >
            Abrir en otra pestaña
          </v-btn>
        </div>
        <v-chip v-else color="warning" variant="tonal" prepend-icon="mdi-lock-outline">
          No tienes permiso para ver imágenes diagnósticas
        </v-chip>
      </div>
    </v-card>

    <!-- Visor Xero a pantalla completa -->
    <v-dialog v-model="dialogoVisor" fullscreen transition="dialog-bottom-transition" @after-leave="limpiarVisor">
      <v-card>
        <v-toolbar color="primary">
          <v-toolbar-title class="text-white">Imágenes diagnósticas</v-toolbar-title>
          <v-spacer />
          <v-btn
            color="secondary"
            variant="flat"
            class="text-white mr-2 d-none d-sm-flex"
            prepend-icon="mdi-open-in-new"
            :loading="cargandoVentana"
            @click="abrirVisorEnVentana"
          >
            Abrir en otra pestaña
          </v-btn>
          <v-btn color="error" variant="flat" class="text-white mr-2" @click="cerrarVisor">Cerrar</v-btn>
        </v-toolbar>

        <div class="contenedor-visor">
          <!-- sandbox sin allow-top-navigation: el visor no puede redirigir ni suplantar la
               ventana del portal (phishing / tabnabbing). El origen del visor es distinto al del
               portal, así que allow-same-origin solo le da acceso a su propio origen. -->
          <iframe
            v-if="urlVisor"
            :src="urlVisor"
            title="Visor de imágenes diagnósticas"
            class="iframe-visor"
            allow="fullscreen"
            allowfullscreen
            referrerpolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
          ></iframe>
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { servicioImagenes } from '../../services/imagenes.service'
import { useAlmacenAutenticacion } from '../../stores/autenticacion.store'

const almacenAuth = useAlmacenAutenticacion()

const dialogoVisor = ref(false)
const urlVisor = ref('')
const cargandoVisor = ref(false)
const cargandoVentana = ref(false)
const mensajeError = ref(null)

const puedeVerImagenes = computed(() => almacenAuth.tienePermiso('imagenes.ver'))

/**
 * Traduce el error de la API a un mensaje legible para el paciente.
 *
 * @param {any} error Error lanzado por axios.
 * @returns {string} Mensaje para mostrar.
 * @author calvarez
 */
function obtenerMensajeError(error) {
  const mensaje = error?.response?.data?.message
  if (Array.isArray(mensaje)) return mensaje.join('. ')
  return mensaje || 'No fue posible abrir el visor de imágenes. Intenta de nuevo en unos minutos.'
}

/**
 * Pide al backend un ticket nuevo y devuelve la URL del visor. Cada ticket es de un
 * solo uso, por eso se solicita uno por cada apertura.
 *
 * @returns {Promise<string>} URL del visor con el ticket.
 * @author calvarez
 * @modified calvarez 2026-12-01 - Se valida que la URL sea https y del origen configurado.
 */
async function solicitarUrlVisor() {
  const respuesta = await servicioImagenes.generarAccesoVisor()
  const url = respuesta?.datos?.urlVisor
  if (!url) throw new Error('Respuesta sin URL del visor')
  // Defensa en profundidad: solo se abre el visor configurado (https y mismo origen esperado)
  const origenEsperado = import.meta.env.VITE_ORIGEN_VISOR_IMAGENES
  let urlValidada
  try {
    urlValidada = new URL(url)
  } catch {
    throw new Error('URL del visor no válida')
  }
  if (urlValidada.protocol !== 'https:' || (origenEsperado && urlValidada.origin !== origenEsperado)) {
    throw new Error('El visor no corresponde al origen configurado')
  }
  return urlValidada.toString()
}

/**
 * Abre el visor Xero incrustado en un modal a pantalla completa.
 *
 * @returns {Promise<void>}
 * @author calvarez
 */
async function abrirVisorEnModal() {
  cargandoVisor.value = true
  mensajeError.value = null
  try {
    urlVisor.value = await solicitarUrlVisor()
    dialogoVisor.value = true
  } catch (error) {
    mensajeError.value = obtenerMensajeError(error)
  } finally {
    cargandoVisor.value = false
  }
}

/**
 * Abre el visor Xero en una pestaña nueva (alternativa si el hospital no permite el iframe).
 * La pestaña se abre antes de la petición para que el navegador no la bloquee como emergente.
 *
 * @returns {Promise<void>}
 * @author calvarez
 */
async function abrirVisorEnVentana() {
  const ventana = window.open('', '_blank')
  cargandoVentana.value = true
  mensajeError.value = null
  try {
    const url = await solicitarUrlVisor()
    if (ventana) {
      ventana.opener = null
      ventana.location.replace(url)
    } else {
      window.location.assign(url)
    }
  } catch (error) {
    ventana?.close()
    mensajeError.value = obtenerMensajeError(error)
  } finally {
    cargandoVentana.value = false
  }
}

/**
 * Cierra el modal del visor.
 *
 * @author calvarez
 */
function cerrarVisor() {
  dialogoVisor.value = false
}

/**
 * Descarga el iframe al terminar la animación de cierre para no dejar la sesión del visor abierta.
 *
 * @author calvarez
 */
function limpiarVisor() {
  urlVisor.value = ''
}
</script>

<style scoped>
.contenedor-visor {
  height: calc(100vh - 64px);
  background-color: rgb(var(--v-theme-surface-variant));
}

.iframe-visor {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}
</style>
