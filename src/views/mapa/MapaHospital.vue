<template>
  <LayoutPrincipal>
    <div class="mapa-waze-contenedor" :class="{ 'modo-pantalla-completa': enModoNavegacion }">
      
      <!-- CONTENEDOR PRINCIPAL DEL MAPA (Ocupa la pantalla completa en celular) -->
      <div class="mapa-viewport-wrapper elevation-3 position-relative overflow-hidden">
        
        <!-- ============================================================== -->
        <!-- CAPA FLOTANTE SUPERIOR: CUANDO NO ESTÁ NAVEGANDO -->
        <!-- ============================================================== -->
        <div v-if="!enModoNavegacion" class="capa-superior-flotante">
          <!-- Barra de Búsqueda Rápida Estilo Google Maps -->
          <div class="barra-busqueda-card elevation-3 mb-2">
            <v-text-field
              v-model="terminoBusqueda"
              placeholder="¿A qué consultorio o sala vas? (ej: Pediatría, Urgencias, Rayos X)"
              prepend-inner-icon="mdi-magnify"
              clearable
              density="compact"
              variant="plain"
              hide-details
              class="buscador-input"
              @update:model-value="alBuscar"
              @click:clear="limpiarBusqueda"
            >
              <template v-slot:append-inner>
                <v-btn
                  icon
                  size="x-small"
                  :color="gpsActivo ? 'success' : 'grey-darken-1'"
                  variant="text"
                  :title="gpsActivo ? 'GPS en Vivo Activo' : 'Activar GPS'"
                  @click="solicitarUbicacionGps"
                >
                  <v-icon size="20">{{ gpsActivo ? 'mdi-crosshairs-gps' : 'mdi-crosshairs' }}</v-icon>
                </v-btn>
              </template>
            </v-text-field>

            <!-- Dropdown con resultados de búsqueda -->
            <v-card
              v-if="resultadosBusqueda.length > 0"
              class="resultados-dropdown elevation-8 rounded-b-xl border-t mt-1"
            >
              <v-list density="compact" class="py-1">
                <v-list-item
                  v-for="(res, index) in resultadosBusqueda"
                  :key="index"
                  :title="res.titulo"
                  :subtitle="res.subtitulo"
                  :prepend-icon="res.icono"
                  rounded="lg"
                  class="px-3"
                  @click="seleccionarResultadoBusqueda(res)"
                >
                  <template v-slot:append>
                    <v-btn
                      size="x-small"
                      color="primary"
                      variant="flat"
                      rounded="pill"
                      class="text-none font-weight-bold"
                    >
                      Guiarme
                    </v-btn>
                  </template>
                </v-list-item>
              </v-list>
            </v-card>
          </div>

          <!-- Fila de Chips de Categorías (Texto Completo, NUNCA Cortado) -->
          <div class="chips-scroll-horizontal pb-1">
            <v-chip
              v-for="cat in categoriasFiltro"
              :key="cat.id"
              :color="categoriaActiva === cat.id ? 'primary' : undefined"
              :variant="categoriaActiva === cat.id ? 'flat' : 'outlined'"
              size="small"
              class="chip-categoria font-weight-bold"
              :class="{
                'chip-inactivo': categoriaActiva !== cat.id,
                'chip-activo elevation-2': categoriaActiva === cat.id
              }"
              @click="filtrarPorCategoria(cat.id)"
            >
              {{ cat.label }}
            </v-chip>
          </div>
        </div>

        <!-- ============================================================== -->
        <!-- CAPA FLOTANTE SUPERIOR: MODO NAVEGACIÓN ACTIVA (Google Maps / Waze) -->
        <!-- ============================================================== -->
        <v-fade-transition>
          <div v-if="enModoNavegacion && instruccionActual" class="hud-navegacion-google elevation-6">
            <div class="d-flex align-start gap-3">
              <!-- Icono de maniobra grande -->
              <div class="maniobra-icono-caja">
                <v-icon color="white" size="36">{{ instruccionActual.icono }}</v-icon>
              </div>

              <!-- Distancia y texto completo de instrucción SIN CORTAR -->
              <div class="flex-grow-1 overflow-hidden">
                <div class="d-flex align-center justify-space-between mb-1">
                  <span class="maniobra-distancia-texto font-weight-black">
                    {{ llegoADestino ? 'Destino alcanzado' : recalculandoRuta ? 'Recalculando ruta…' : `En ${metrosAlSiguientePaso} metros` }}
                  </span>
                  <span class="text-caption text-white opacity-80 font-weight-bold">
                    Paso {{ pasoActualIndex + 1 }} de {{ rutaCalculada?.instrucciones?.length || 1 }}
                  </span>
                </div>
                <!-- TEXTO COMPLETO SIN ELLIPSIS NI CORTES -->
                <div class="instruccion-texto-completo font-weight-bold text-white">
                  {{ instruccionActual.texto }}
                </div>
              </div>

              <!-- Botones de audio y salir -->
              <div class="d-flex flex-column gap-1">
                <v-btn
                  icon
                  size="small"
                  color="white"
                  variant="text"
                  aria-label="Repetir audio"
                  @click="pronunciarInstruccion(instruccionActual.texto)"
                >
                  <v-icon size="22">{{ vozActiva ? 'mdi-volume-high' : 'mdi-volume-off' }}</v-icon>
                </v-btn>
                <v-btn
                  icon
                  size="small"
                  color="white"
                  variant="text"
                  aria-label="Cerrar navegación"
                  @click="detenerNavegacion"
                >
                  <v-icon size="22">mdi-close</v-icon>
                </v-btn>
              </div>
            </div>
          </div>
        </v-fade-transition>

        <!-- Indicador contextual: "Toca cualquier bloque" (solo cuando no navega) -->
        <div v-if="!enModoNavegacion" class="ayuda-tactil-movil">
          <v-icon size="14" class="mr-1">mdi-gesture-tap</v-icon>
          <span>Toca cualquier bloque para guiarte en vivo</span>
        </div>

        <!-- Botón Recentrar en mi posición GPS flotante (Estilo Google Maps) -->
        <div class="controles-mapa-flotantes">
          <v-btn
            icon
            size="small"
            color="white"
            class="elevation-3 mb-1"
            aria-label="Acercar mapa"
            @click="hacerZoom(0.2)"
          >
            <v-icon color="primary" size="20">mdi-plus</v-icon>
          </v-btn>
          <v-btn
            icon
            size="small"
            color="white"
            class="elevation-3 mb-1"
            aria-label="Alejar mapa"
            @click="hacerZoom(-0.2)"
          >
            <v-icon color="primary" size="20">mdi-minus</v-icon>
          </v-btn>
          <v-btn
            icon
            size="default"
            color="white"
            class="elevation-4 boton-recentrar-gps"
            aria-label="Recentrar en mi posición"
            @click="recentrarYSeguir"
          >
            <v-icon color="primary" size="24">mdi-crosshairs-gps</v-icon>
          </v-btn>
        </div>

        <!-- Al mover el mapa durante la navegación se deja de seguir al paciente -->
        <v-fade-transition>
          <v-btn
            v-if="enModoNavegacion && !seguirUsuario"
            class="boton-recentrar-navegacion elevation-6 text-none font-weight-bold"
            color="info"
            variant="flat"
            rounded="pill"
            prepend-icon="mdi-navigation-variant"
            @click="recentrarYSeguir"
          >
            Recentrar
          </v-btn>
        </v-fade-transition>

        <!-- ============================================================== -->
        <!-- LIENZO SVG INTERACTIVO CON EL PLANO 3D ISOMÉTRICO -->
        <!-- ============================================================== -->
        <div
          ref="mapaScrollContainer"
          class="mapa-canvas-interactivo"
          :class="{ 'agarrando': estaArrastrando }"
          @mousedown="iniciarArrastre"
          @mousemove="arrastrarMapa"
          @mouseup="terminarArrastre"
          @mouseleave="terminarArrastre"
          @touchstart="iniciarToque"
          @touchmove="moverToque"
          @touchend="terminarArrastre"
        >
          <div
            class="mapa-transform-layer"
            :style="{
              transform: `translate(${panX}px, ${panY}px) scale(${nivelZoom})`,
              transformOrigin: 'top left'
            }"
          >
            <svg
              viewBox="0 0 1024 682"
              class="mapa-svg-root"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <filter id="sombra-edificio" x="-10%" y="-10%" width="130%" height="130%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity="0.3" />
                </filter>
                <filter id="brillo-seleccion" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="#00E676" flood-opacity="0.95" />
                </filter>
                <filter id="brillo-ruta" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="#00E676" flood-opacity="0.9" />
                </filter>

                <linearGradient id="gradienteRutaWaze" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#00C853" />
                  <stop offset="50%" stop-color="#00E676" />
                  <stop offset="100%" stop-color="#1DE9B6" />
                </linearGradient>
              </defs>

              <!-- IMAGEN 3D ISOMÉTRICA DE ALTA DEFINICIÓN (Imagen 2 del usuario) -->
              <image
                href="/mapa-hospital-3d.jpg"
                x="0"
                y="0"
                width="1024"
                height="682"
                preserveAspectRatio="none"
              />

              <!-- Red de Caminos Peatonales Interiores -->
              <g class="red-caminos-overlay" opacity="0.35">
                <line
                  v-for="(con, i) in conexionesGrafo"
                  :key="i"
                  :x1="nodosGrafo[con.de].x"
                  :y1="nodosGrafo[con.de].y"
                  :x2="nodosGrafo[con.a].x"
                  :y2="nodosGrafo[con.a].y"
                  stroke="#ffffff"
                  stroke-width="2.5"
                  stroke-dasharray="3,3"
                  stroke-linecap="round"
                />
              </g>

              <!-- BLOQUES CLICKEABLES CON 1 SOLO TOQUE -->
              <g class="bloques-interactivos">
                <g
                  v-for="bloque in bloquesMedellin"
                  :key="bloque.id"
                  class="grupo-bloque-interactivo cursor-pointer"
                  :class="{
                    'bloque-activo-destino': bloqueDestino?.id === bloque.id,
                    'bloque-atenuado': categoriaActiva !== 'todas' && bloque.categoria !== categoriaActiva
                  }"
                  @click.stop="alTocarBloque(bloque)"
                >
                  <template v-if="bloque.svgType === 'rect'">
                    <rect
                      :x="bloque.x"
                      :y="bloque.y"
                      :width="bloque.width"
                      :height="bloque.height"
                      :rx="bloque.rx || 6"
                      :fill="bloqueDestino?.id === bloque.id ? '#00E676' : bloque.color"
                      :fill-opacity="bloqueDestino?.id === bloque.id ? 0.45 : 0.08"
                      :stroke="bloqueDestino?.id === bloque.id ? '#00E676' : 'transparent'"
                      :stroke-width="bloqueDestino?.id === bloque.id ? 4 : 1"
                      :filter="bloqueDestino?.id === bloque.id ? 'url(#brillo-seleccion)' : 'none'"
                      class="transicion-bloque"
                    />
                  </template>

                  <template v-else-if="bloque.svgType === 'polygon'">
                    <polygon
                      :points="bloque.puntos"
                      :fill="bloqueDestino?.id === bloque.id ? '#00E676' : bloque.color"
                      :fill-opacity="bloqueDestino?.id === bloque.id ? 0.45 : 0.08"
                      :stroke="bloqueDestino?.id === bloque.id ? '#00E676' : 'transparent'"
                      :stroke-width="bloqueDestino?.id === bloque.id ? 4 : 1"
                      :filter="bloqueDestino?.id === bloque.id ? 'url(#brillo-seleccion)' : 'none'"
                      class="transicion-bloque"
                    />
                  </template>

                  <!-- Insignia flotante 3D del bloque -->
                  <g :transform="`translate(${bloque.centroX}, ${bloque.centroY})`" class="etiqueta-bloque">
                    <circle
                      r="13"
                      :fill="bloqueDestino?.id === bloque.id ? '#00C853' : '#ffffff'"
                      :stroke="bloqueDestino?.id === bloque.id ? '#ffffff' : '#1e293b'"
                      stroke-width="2"
                      class="sombra-badge"
                    />
                    <text
                      text-anchor="middle"
                      dominant-baseline="central"
                      font-size="11"
                      font-weight="900"
                      :fill="bloqueDestino?.id === bloque.id ? '#ffffff' : '#0f172a'"
                    >
                      {{ bloque.numero }}
                    </text>
                  </g>
                </g>
              </g>

              <!-- Puertas de Acceso (Entradas al Hospital) -->
              <g class="puntos-entradas">
                <g
                  v-for="entrada in entradasHospital"
                  :key="entrada.id"
                  :transform="`translate(${entrada.x}, ${entrada.y})`"
                  class="cursor-pointer grupo-entrada"
                  @click.stop="seleccionarEntradaComoOrigen(entrada)"
                >
                  <circle r="11" fill="#2E7D32" stroke="#ffffff" stroke-width="2" class="sombra-badge" />
                  <text
                    text-anchor="middle"
                    dominant-baseline="central"
                    font-size="8"
                    font-weight="bold"
                    fill="#ffffff"
                  >
                    IN
                  </text>
                </g>
              </g>

              <!-- TRAZADO DE RUTA ESTILO GOOGLE MAPS: tramo pendiente en puntos azules desde el
                   paciente y tramo ya caminado en gris (se va "consumiendo" al avanzar) -->
              <g v-if="rutaCalculada && rutaCalculada.nodos.length > 1" class="capa-ruta-waze">
                <polyline
                  v-if="polilineaRecorrida"
                  :points="polilineaRecorrida"
                  class="ruta-recorrida"
                  fill="none"
                  stroke-width="5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-dasharray="0.1,11"
                />
                <polyline
                  :points="polilineaRestante"
                  class="ruta-restante-halo"
                  fill="none"
                  stroke-width="11"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <polyline
                  :points="polilineaRestante"
                  class="ruta-restante-puntos"
                  fill="none"
                  stroke-width="7"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-dasharray="0.1,12"
                />

                <!-- PIN DE DESTINO -->
                <g :transform="`translate(${puntoDestinoCoords.x}, ${puntoDestinoCoords.y})`" class="marcador-destino-pin">
                  <path
                    d="M 0,0 C -11,-15 -11,-26 0,-32 C 11,-26 11,-15 0,0 Z"
                    fill="#FF1744"
                    stroke="#ffffff"
                    stroke-width="2"
                    filter="url(#sombra-edificio)"
                  />
                  <circle cx="0" cy="-20" r="4.5" fill="#ffffff" />
                </g>
              </g>

              <!-- MARCADOR EN VIVO ESTILO GOOGLE MAPS: flecha azul que gira según hacia dónde
                   camina el paciente, con halo de precisión del GPS -->
              <g
                :transform="`translate(${posicionMostrada.x}, ${posicionMostrada.y})`"
                class="marcador-origen-gps"
              >
                <circle
                  v-if="gpsActivo && estaEnCampus && precisionGpsPx > 16"
                  :r="precisionGpsPx"
                  class="halo-precision-gps"
                />
                <circle v-if="rumboMostrado === null" r="24" class="pulso-gps-radar halo-azul" />
                <circle r="15" fill="#ffffff" filter="url(#sombra-edificio)" />
                <g v-if="rumboMostrado !== null" :transform="`rotate(${rumboMostrado.toFixed(1)})`">
                  <path d="M 0,-11 L 8.5,8 L 0,3.5 L -8.5,8 Z" class="flecha-navegacion" />
                </g>
                <circle v-else r="9" class="punto-azul" />
              </g>
            </svg>
          </div>
        </div>

        <!-- ============================================================== -->
        <!-- CAPA FLOTANTE INFERIOR: BARRA DE NAVEGACIÓN ACTIVA GOOGLE MAPS -->
        <!-- ============================================================== -->
        <v-fade-transition>
          <div v-if="enModoNavegacion" class="barra-navegacion-google-inferior elevation-8">
            <div class="d-flex align-center justify-space-between w-100 gap-2">
              <div>
                <div class="d-flex align-baseline gap-2">
                  <span class="tiempo-grande-texto text-green-darken-3 font-weight-black">
                    {{ llegoADestino ? 'Llegaste' : `${minutosRestantes} min` }}
                  </span>
                  <span v-if="!llegoADestino" class="distancia-texto text-grey-darken-2 font-weight-bold">
                    ({{ metrosRestantes }} m)
                  </span>
                </div>
                <div class="text-caption text-grey-darken-1 font-weight-medium">
                  Llegada est. {{ horaLlegadaEstimada }}
                  <span v-if="caminataSimulada" class="text-amber-darken-3 font-weight-bold ml-1">
                    • 🚶 Simulación (x{{ FACTOR_SIMULACION }})
                  </span>
                </div>
              </div>

              <!-- Controles de Navegación Paso a Paso -->
              <div class="d-flex align-center gap-2">
                <v-btn
                  icon
                  size="small"
                  variant="outlined"
                  color="grey-darken-2"
                  :disabled="pasoActualIndex <= 0"
                  aria-label="Paso anterior"
                  @click="retrocederPaso"
                >
                  <v-icon size="18">mdi-chevron-left</v-icon>
                </v-btn>

                <v-btn
                  v-if="pasoActualIndex < (rutaCalculada?.instrucciones?.length || 1) - 1"
                  size="small"
                  color="primary"
                  variant="flat"
                  rounded="pill"
                  class="text-none font-weight-bold px-3"
                  @click="avanzarPaso"
                >
                  Siguiente
                  <v-icon end size="16">mdi-chevron-right</v-icon>
                </v-btn>
                <v-btn
                  v-else
                  size="small"
                  color="success"
                  variant="flat"
                  rounded="pill"
                  class="text-none font-weight-bold px-3"
                  @click="detenerNavegacion"
                >
                  ¡Llegaste!
                  <v-icon end size="16">mdi-check</v-icon>
                </v-btn>

                <!-- Botón rojo para salir de la ruta -->
                <v-btn
                  icon
                  size="small"
                  color="error"
                  variant="flat"
                  aria-label="Detener navegación"
                  @click="detenerNavegacion"
                >
                  <v-icon size="18">mdi-close</v-icon>
                </v-btn>
              </div>
            </div>
          </div>
        </v-fade-transition>

        <!-- ============================================================== -->
        <!-- FICHA BOTTOM SHEET INFORMATIVA (CUANDO SE TOCA UN BLOQUE) -->
        <!-- ============================================================== -->
        <v-slide-y-reverse-transition>
          <div v-if="bloqueSeleccionado && !enModoNavegacion" class="ficha-bloque-flotante elevation-8">
            <div class="d-flex align-start justify-space-between gap-2 mb-2">
              <div class="d-flex align-center gap-2">
                <v-avatar :color="bloqueSeleccionado.color" size="38" class="text-white font-weight-bold text-subtitle-2">
                  {{ bloqueSeleccionado.numero }}
                </v-avatar>
                <div>
                  <div class="text-subtitle-1 font-weight-black text-grey-darken-4 lh-sm">
                    {{ bloqueSeleccionado.nombre }}
                  </div>
                  <div class="text-caption text-grey-darken-1">
                    {{ bloqueSeleccionado.descripcion }}
                  </div>
                </div>
              </div>
              <v-btn icon size="x-small" variant="text" @click="bloqueSeleccionado = null">
                <v-icon>mdi-close</v-icon>
              </v-btn>
            </div>

            <v-divider class="my-2" />

            <!-- Servicios del bloque -->
            <div class="mb-3">
              <div class="text-caption font-weight-bold text-grey-darken-3 mb-1">
                Servicios disponibles en este bloque ({{ bloqueSeleccionado.servicios.length }}):
              </div>
              <div class="chips-servicios-grid">
                <v-chip
                  v-for="(serv, sIndex) in bloqueSeleccionado.servicios"
                  :key="sIndex"
                  size="small"
                  class="font-weight-medium"
                >
                  {{ serv }}
                </v-chip>
              </div>
            </div>

            <!-- Botones de Acción -->
            <div class="d-flex align-center justify-space-between flex-wrap gap-2 pt-1">
              <div class="text-caption font-weight-bold text-grey-darken-2">
                🚶 {{ rutaCalculada?.tiempoMinutos || 1 }} min ({{ rutaCalculada?.distanciaMetros || 0 }} m)
              </div>

              <div class="d-flex align-center gap-2">
                <v-btn
                  size="small"
                  variant="tonal"
                  color="amber-darken-4"
                  rounded="pill"
                  prepend-icon="mdi-walk"
                  class="text-none font-weight-bold"
                  @click="iniciarCaminataSimulada"
                >
                  Simular Caminata
                </v-btn>

                <v-btn
                  size="small"
                  variant="flat"
                  color="primary"
                  rounded="pill"
                  prepend-icon="mdi-navigation"
                  class="text-none font-weight-bold px-4"
                  @click="iniciarNavegacionWaze"
                >
                  Iniciar Guía Waze
                </v-btn>
              </div>
            </div>
          </div>
        </v-slide-y-reverse-transition>

      </div>
    </div>
  </LayoutPrincipal>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import LayoutPrincipal from '../../layouts/LayoutPrincipal.vue'
import {
  SEDES_DISPONIBLES,
  ENTRADAS_HOSPITAL,
  BLOQUES_MEDELLIN,
  NODOS_GRAFO,
  CONEXIONES_GRAFO,
  CATEGORIAS_FILTRO,
  HOSPITAL_GPS,
  calcularRutaOptima,
  buscarDestinos,
  gpsACoordenadasCampus,
  calcularDistanciaGpsMetros,
  encontrarNodoMasCercano,
  rumboCompasAMapa,
  PIXELES_POR_METRO
} from '../../data/mapaMedellinData'
import {
  longitudPolilinea,
  proyectarEnPolilinea,
  dividirPolilinea,
  puntoADistancia,
  anguloEntrePuntos,
  interpolarAngulo,
  distanciaEntrePuntos,
  aPuntosSvg
} from '../../utils/geometriaRuta'

const ruta = useRoute()

// Catálogo de Datos
const entradasHospital = ref(ENTRADAS_HOSPITAL)
const bloquesMedellin = ref(BLOQUES_MEDELLIN)
const nodosGrafo = ref(NODOS_GRAFO)
const conexionesGrafo = ref(CONEXIONES_GRAFO)
const categoriasFiltro = ref(CATEGORIAS_FILTRO)
const categoriaActiva = ref('todas')

// Destino y Ruta
const origenSeleccionadoId = ref('node_sur_calle64')
const destinoSeleccionadoId = ref('node_b11_sur')
const rutaCalculada = ref(null)
const bloqueSeleccionado = ref(null)

// Modo Navegación Google Maps / Waze
const enModoNavegacion = ref(false)
const pasoActualIndex = ref(0)
const vozActiva = ref(true)

// GPS y Posición en Vivo
const gpsActivo = ref(false)
const estaEnCampus = ref(false)
const posicionActualUsuario = ref({ x: 470, y: 570 }) // Inicia en Puerta Calle 64
let watchIdGps = null

// Navegación en vivo estilo Google Maps
const METROS_FUERA_DE_RUTA = 25 // desvío que obliga a recalcular
const METROS_LLEGADA = 6 // distancia al destino para darlo por alcanzado
const VELOCIDAD_CAMINATA_MS = 1.2 // metros por segundo para la hora estimada
const FACTOR_SIMULACION = 3 // la caminata simulada va 3 veces más rápida que a pie
const posicionMostrada = ref({ x: 470, y: 570 }) // posición animada (suave) del marcador
const rumboMostrado = ref(null) // ángulo animado de la flecha, null = sin dirección conocida
const precisionGpsPx = ref(0) // radio del halo de precisión del GPS
const seguirUsuario = ref(true) // la cámara sigue al paciente hasta que mueva el mapa
const llegoADestino = ref(false)
const recalculandoRuta = ref(false)
let rumboObjetivo = null
let ultimoMovimientoMs = 0
let ultimaPosicionRumbo = null
let lecturasFueraDeRuta = 0
let idAnimacion = null
let ultimoCuadroMs = 0
let distanciaSimuladaPx = 0
let puntosSimulacion = []
let eventoOrientacion = null

// Simulación de caminata continua
const caminataSimulada = ref(false)

// Búsqueda inteligente
const terminoBusqueda = ref('')
const resultadosBusqueda = ref([])

// Manipulación y Zoom del Mapa
const mapaScrollContainer = ref(null)
const nivelZoom = ref(1.0)
const panX = ref(0)
const panY = ref(0)
const estaArrastrando = ref(false)
const arrastreInicioX = ref(0)
const arrastreInicioY = ref(0)
const toqueInicialDist = ref(null)

const bloqueDestino = computed(() => {
  return bloquesMedellin.value.find(b => b.nodeId === destinoSeleccionadoId.value)
})

const puntoDestinoCoords = computed(() => {
  const n = nodosGrafo.value[destinoSeleccionadoId.value]
  return n ? { x: n.x, y: n.y } : { x: 755, y: 185 }
})

const instruccionActual = computed(() => {
  if (!rutaCalculada.value || !rutaCalculada.value.instrucciones) return null
  return rutaCalculada.value.instrucciones[pasoActualIndex.value] || null
})

// ---------- Progreso sobre la ruta (se recalcula con cada posición) ----------
const puntosRuta = computed(() => (rutaCalculada.value?.nodos || []).map((n) => ({ x: n.x, y: n.y })))
const longitudRutaPx = computed(() => longitudPolilinea(puntosRuta.value))
// Metros por píxel según la ruta calculada (los metros del grafo son la referencia real)
const metrosPorPixel = computed(() => {
  const metros = rutaCalculada.value?.distanciaMetros || 0
  return metros > 0 && longitudRutaPx.value > 0 ? metros / longitudRutaPx.value : 1 / PIXELES_POR_METRO
})
const proyeccionMostrada = computed(() => proyectarEnPolilinea(posicionMostrada.value, puntosRuta.value))
const tramosRuta = computed(() => dividirPolilinea(puntosRuta.value, proyeccionMostrada.value))
// Tramo ya caminado (gris) y tramo pendiente (azul) que arranca exactamente en el paciente
const polilineaRecorrida = computed(() => (enModoNavegacion.value ? aPuntosSvg(tramosRuta.value.recorrida) : ''))
const polilineaRestante = computed(() => {
  if (!enModoNavegacion.value) return rutaCalculada.value?.polilinea || ''
  return aPuntosSvg([posicionMostrada.value, ...tramosRuta.value.restante])
})
const metrosRestantes = computed(() => {
  if (!rutaCalculada.value) return 0
  if (!enModoNavegacion.value || !proyeccionMostrada.value) return rutaCalculada.value.distanciaMetros || 0
  return Math.max(0, Math.round((longitudRutaPx.value - proyeccionMostrada.value.distanciaRecorrida) * metrosPorPixel.value))
})
const minutosRestantes = computed(() => Math.max(1, Math.ceil(metrosRestantes.value / (VELOCIDAD_CAMINATA_MS * 60))))
// Metros hasta la próxima maniobra (fin del tramo actual)
const metrosAlSiguientePaso = computed(() => {
  const proyeccion = proyeccionMostrada.value
  const puntos = puntosRuta.value
  if (!proyeccion || puntos.length < 2) return 0
  const finTramo = puntos[Math.min(proyeccion.indiceSegmento + 1, puntos.length - 1)]
  return Math.round(distanciaEntrePuntos(proyeccion.punto, finTramo) * metrosPorPixel.value)
})

const horaLlegadaEstimada = computed(() => {
  const ahora = new Date()
  ahora.setMinutes(ahora.getMinutes() + minutosRestantes.value)
  return ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
})

/**
 * TOCAR UN BLOQUE: Acción de 1 solo toque para fijar destino y comenzar guía
 */
function alTocarBloque(bloque) {
  bloqueSeleccionado.value = bloque
  destinoSeleccionadoId.value = bloque.nodeId

  // Origen automático: Si el usuario tiene GPS o ya está en un punto, busca el nodo más cercano
  const nodoOrigen = encontrarNodoMasCercano(posicionActualUsuario.value.x, posicionActualUsuario.value.y)
  origenSeleccionadoId.value = nodoOrigen.id

  trazarRuta()
  iniciarNavegacionWaze()
}

function seleccionarEntradaComoOrigen(entrada) {
  origenSeleccionadoId.value = entrada.nodeId
  posicionActualUsuario.value = { x: entrada.x, y: entrada.y }
  trazarRuta()
  centrarEnMiPosicion()
}

function trazarRuta() {
  if (!origenSeleccionadoId.value || !destinoSeleccionadoId.value) return
  const resultado = calcularRutaOptima(origenSeleccionadoId.value, destinoSeleccionadoId.value)
  rutaCalculada.value = resultado
  pasoActualIndex.value = 0
}

/**
 * Inicia la navegación guiada: traza la ruta, activa la brújula y la cámara sigue al paciente.
 *
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Navegación en vivo: brújula, seguimiento de cámara y estado de llegada.
 */
function iniciarNavegacionWaze() {
  trazarRuta()
  enModoNavegacion.value = true
  llegoADestino.value = false
  pasoActualIndex.value = 0
  lecturasFueraDeRuta = 0
  solicitarPermisoBrujula()
  recentrarYSeguir()

  if (vozActiva.value && instruccionActual.value) {
    pronunciarInstruccion(instruccionActual.value.texto)
  }
}

/**
 * Detiene la navegación guiada y la caminata simulada.
 *
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Restablece el estado de llegada y de recálculo.
 */
function detenerNavegacion() {
  detenerCaminataSimulada()
  enModoNavegacion.value = false
  llegoADestino.value = false
  recalculandoRuta.value = false
  pasoActualIndex.value = 0
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
}

/**
 * Evalúa la posición real del paciente durante la navegación: avanza los pasos solos,
 * detecta la llegada y recalcula la ruta si se desvía.
 *
 * @param {{x:number,y:number}} posicion Posición real (GPS o simulada).
 * @param {boolean} desdeGps true si la posición viene del GPS (más ruidosa).
 * @author calvarez
 */
function actualizarProgresoNavegacion(posicion, desdeGps) {
  if (!enModoNavegacion.value || llegoADestino.value || !rutaCalculada.value) return
  const proyeccion = proyectarEnPolilinea(posicion, puntosRuta.value)
  if (!proyeccion) return

  // 1. Desvío: se exigen 2 lecturas seguidas del GPS para no recalcular por ruido
  const metrosFuera = proyeccion.distanciaALaRuta * metrosPorPixel.value
  if (metrosFuera > METROS_FUERA_DE_RUTA) {
    lecturasFueraDeRuta++
    if (!desdeGps || lecturasFueraDeRuta >= 2) {
      recalcularRutaDesde(posicion)
    }
    return
  }
  lecturasFueraDeRuta = 0

  // 2. Llegada
  const metrosFaltantes = (longitudRutaPx.value - proyeccion.distanciaRecorrida) * metrosPorPixel.value
  if (metrosFaltantes <= METROS_LLEGADA) {
    llegoADestino.value = true
    pasoActualIndex.value = rutaCalculada.value.instrucciones.length - 1
    detenerCaminataSimulada()
    pronunciarInstruccion(instruccionActual.value?.texto || '¡Has llegado a tu destino!')
    return
  }

  // 3. Paso actual = tramo de la ruta en el que está el paciente
  const ultimoPaso = rutaCalculada.value.instrucciones.length - 2
  const pasoNuevo = Math.max(0, Math.min(proyeccion.indiceSegmento, ultimoPaso))
  if (pasoNuevo !== pasoActualIndex.value) {
    pasoActualIndex.value = pasoNuevo
    if (vozActiva.value && instruccionActual.value) {
      pronunciarInstruccion(instruccionActual.value.texto)
    }
  }
}

/**
 * Recalcula la ruta desde el nodo del grafo más cercano a la posición actual.
 *
 * @param {{x:number,y:number}} posicion Posición del paciente.
 * @author calvarez
 */
function recalcularRutaDesde(posicion) {
  lecturasFueraDeRuta = 0
  recalculandoRuta.value = true
  origenSeleccionadoId.value = encontrarNodoMasCercano(posicion.x, posicion.y).id
  trazarRuta()
  pronunciarInstruccion('Recalculando la ruta')
  window.setTimeout(() => {
    recalculandoRuta.value = false
  }, 2500)
}

function avanzarPaso() {
  if (rutaCalculada.value && pasoActualIndex.value < rutaCalculada.value.instrucciones.length - 1) {
    pasoActualIndex.value++
    const inst = instruccionActual.value
    if (inst) {
      registrarRumboPorMovimiento({ x: inst.x, y: inst.y })
      posicionActualUsuario.value = { x: inst.x, y: inst.y }
      seguirUsuario.value = true
      if (vozActiva.value) {
        pronunciarInstruccion(inst.texto)
      }
    }
  }
}

function retrocederPaso() {
  if (pasoActualIndex.value > 0) {
    pasoActualIndex.value--
    const inst = instruccionActual.value
    if (inst) {
      posicionActualUsuario.value = { x: inst.x, y: inst.y }
      seguirUsuario.value = true
      if (vozActiva.value) {
        pronunciarInstruccion(inst.texto)
      }
    }
  }
}

/**
 * SIMULACIÓN DE CAMINATA EN VIVO (para probar desde cualquier lugar): el paciente avanza de
 * forma continua por la ruta, como si caminara, y se ejercita toda la navegación en vivo.
 *
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Movimiento continuo sobre la ruta (antes saltaba de nodo en nodo).
 */
function iniciarCaminataSimulada() {
  if (!rutaCalculada.value || rutaCalculada.value.nodos.length < 2) {
    trazarRuta()
  }
  if (!rutaCalculada.value) return
  iniciarNavegacionWaze()
  caminataSimulada.value = true
  puntosSimulacion = puntosRuta.value.slice()
  distanciaSimuladaPx = 0
  posicionActualUsuario.value = { ...puntosSimulacion[0] }
  posicionMostrada.value = { ...puntosSimulacion[0] }
  ultimaPosicionRumbo = null
}

/**
 * Avanza la caminata simulada según el tiempo transcurrido.
 *
 * @param {number} segundos Tiempo desde el cuadro anterior.
 * @author calvarez
 */
function avanzarCaminataSimulada(segundos) {
  if (!caminataSimulada.value || puntosSimulacion.length < 2) return
  const pixelesPorSegundo = (VELOCIDAD_CAMINATA_MS * FACTOR_SIMULACION) / metrosPorPixel.value
  distanciaSimuladaPx += pixelesPorSegundo * segundos
  const punto = puntoADistancia(puntosSimulacion, distanciaSimuladaPx)
  registrarRumboPorMovimiento(punto)
  posicionActualUsuario.value = { x: punto.x, y: punto.y }
}

/**
 * Detiene la caminata simulada.
 *
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Sin temporizador: la simulación corre en el ciclo de animación.
 */
function detenerCaminataSimulada() {
  caminataSimulada.value = false
  puntosSimulacion = []
}

/**
 * GEOLOCALIZACIÓN GPS REAL (Al caminar dentro del hospital con el celular)
 */
function solicitarUbicacionGps() {
  if (!('geolocation' in navigator)) {
    alert('Tu navegador no soporta geolocalización GPS.')
    return
  }

  if (watchIdGps) {
    navigator.geolocation.clearWatch(watchIdGps)
    watchIdGps = null
    gpsActivo.value = false
    return
  }

  gpsActivo.value = true

  watchIdGps = navigator.geolocation.watchPosition(
    (pos) => {
      const lat = pos.coords.latitude
      const lng = pos.coords.longitude
      const metrosAlHospital = calcularDistanciaGpsMetros(lat, lng, HOSPITAL_GPS.centerLat, HOSPITAL_GPS.centerLng)

      estaEnCampus.value = metrosAlHospital <= 450

      if (estaEnCampus.value && !caminataSimulada.value) {
        const coords = gpsACoordenadasCampus(lat, lng)
        const nuevaPosicion = { x: coords.x, y: coords.y }
        precisionGpsPx.value = Math.min(80, (pos.coords.accuracy || 0) * PIXELES_POR_METRO)

        // Rumbo: el del GPS cuando hay velocidad; si no, el del propio desplazamiento
        const rumboGps = pos.coords.heading
        if (rumboGps !== null && !isNaN(rumboGps) && (pos.coords.speed || 0) > 0.5) {
          rumboObjetivo = rumboCompasAMapa(rumboGps)
          ultimoMovimientoMs = Date.now()
        } else {
          registrarRumboPorMovimiento(nuevaPosicion)
        }

        posicionActualUsuario.value = nuevaPosicion

        if (enModoNavegacion.value) {
          // Durante la navegación la ruta solo se recalcula si el paciente se desvía
          actualizarProgresoNavegacion(nuevaPosicion, true)
        } else if (destinoSeleccionadoId.value) {
          // Vista previa: la ruta parte del punto del campus más cercano al paciente
          const nodoCercano = encontrarNodoMasCercano(coords.x, coords.y)
          if (nodoCercano.id !== origenSeleccionadoId.value) {
            origenSeleccionadoId.value = nodoCercano.id
            trazarRuta()
          }
        }
      }
    },
    (err) => {
      console.warn('Error GPS:', err.message)
      gpsActivo.value = false
    },
    {
      enableHighAccuracy: true,
      maximumAge: 1000,
      timeout: 8000
    }
  )

  escucharBrujula()
}

/**
 * Escucha la brújula del celular. En Android se usa "deviceorientationabsolute" (referido al
 * norte real); en iOS, webkitCompassHeading.
 *
 * @author calvarez
 */
function escucharBrujula() {
  if (eventoOrientacion || !window.DeviceOrientationEvent) return
  eventoOrientacion = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
  window.addEventListener(eventoOrientacion, alCambiarOrientacion, true)
}

/**
 * iOS exige pedir permiso de la brújula desde un toque del usuario (al iniciar la navegación).
 *
 * @author calvarez
 */
function solicitarPermisoBrujula() {
  const Orientacion = window.DeviceOrientationEvent
  if (Orientacion && typeof Orientacion.requestPermission === 'function') {
    Orientacion.requestPermission()
      .then((estado) => {
        if (estado === 'granted') escucharBrujula()
      })
      .catch(() => {})
  } else {
    escucharBrujula()
  }
}

/**
 * Usa la brújula para orientar la flecha solo cuando el paciente está quieto (caminando, el
 * rumbo del desplazamiento es más confiable).
 *
 * @param {DeviceOrientationEvent} event Evento de orientación.
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Convierte el rumbo al ángulo del plano isométrico.
 */
function alCambiarOrientacion(event) {
  if (Date.now() - ultimoMovimientoMs < 3000) return
  let rumboCompas = null
  if (typeof event.webkitCompassHeading === 'number') {
    rumboCompas = event.webkitCompassHeading
  } else if (event.absolute !== false && event.alpha !== null) {
    rumboCompas = 360 - event.alpha
  }
  if (rumboCompas !== null) {
    rumboObjetivo = rumboCompasAMapa(rumboCompas)
  }
}

/**
 * Calcula el rumbo a partir del desplazamiento del paciente (si se movió lo suficiente).
 *
 * @param {{x:number,y:number}} nuevaPosicion Posición recién recibida.
 * @author calvarez
 */
function registrarRumboPorMovimiento(nuevaPosicion) {
  if (ultimaPosicionRumbo && distanciaEntrePuntos(ultimaPosicionRumbo, nuevaPosicion) >= 3) {
    rumboObjetivo = anguloEntrePuntos(ultimaPosicionRumbo, nuevaPosicion)
    ultimoMovimientoMs = Date.now()
    ultimaPosicionRumbo = { ...nuevaPosicion }
  } else if (!ultimaPosicionRumbo) {
    ultimaPosicionRumbo = { ...nuevaPosicion }
  }
}

function pronunciarInstruccion(mensaje) {
  if (!('speechSynthesis' in window) || !vozActiva.value) return
  window.speechSynthesis.cancel()
  const locucion = new SpeechSynthesisUtterance(mensaje)
  locucion.lang = 'es-CO'
  locucion.rate = 1.05
  locucion.pitch = 1.0
  window.speechSynthesis.speak(locucion)
}

function alBuscar(valor) {
  if (!valor || valor.trim().length === 0) {
    resultadosBusqueda.value = []
    return
  }
  resultadosBusqueda.value = buscarDestinos(valor)
}

function limpiarBusqueda() {
  terminoBusqueda.value = ''
  resultadosBusqueda.value = []
}

function seleccionarResultadoBusqueda(res) {
  if (res.bloque) {
    alTocarBloque(res.bloque)
  } else if (res.entrada) {
    seleccionarEntradaComoOrigen(res.entrada)
  }
  limpiarBusqueda()
}

function filtrarPorCategoria(catId) {
  categoriaActiva.value = catId
  if (catId !== 'todas') {
    const b = bloquesMedellin.value.find(item => item.categoria === catId)
    if (b) alTocarBloque(b)
  }
}

function hacerZoom(delta) {
  const nuevo = Math.min(Math.max(nivelZoom.value + delta, 0.7), 2.5)
  nivelZoom.value = parseFloat(nuevo.toFixed(2))
}

function centrarVista() {
  nivelZoom.value = 1.0
  panX.value = 0
  panY.value = 0
}

/**
 * Centra el mapa en el paciente con el zoom de navegación.
 *
 * @author Calvarez
 * @modified calvarez 2026-12-01 - Usa la posición animada y el cálculo compartido con el seguimiento.
 */
function centrarEnMiPosicion() {
  nivelZoom.value = Math.max(nivelZoom.value, 1.35)
  encuadrarPunto(posicionMostrada.value)
}

/**
 * Ubica un punto del plano en el centro de la vista con el zoom actual.
 *
 * @param {{x:number,y:number}} punto Punto del plano.
 * @author calvarez
 */
function encuadrarPunto(punto) {
  if (!mapaScrollContainer.value) return
  const ancho = mapaScrollContainer.value.clientWidth
  const alto = mapaScrollContainer.value.clientHeight
  panX.value = Math.round((ancho / 2) - (punto.x * (ancho / 1024) * nivelZoom.value))
  panY.value = Math.round((alto / 2) - (punto.y * (alto / 682) * nivelZoom.value))
}

/**
 * Vuelve a centrar en el paciente y reactiva el seguimiento de la cámara.
 *
 * @author calvarez
 */
function recentrarYSeguir() {
  seguirUsuario.value = true
  centrarEnMiPosicion()
}

/**
 * Ciclo de animación: mueve suavemente el marcador y la flecha hacia la posición real,
 * avanza la caminata simulada y mantiene la cámara sobre el paciente.
 *
 * @param {number} ahoraMs Marca de tiempo del cuadro.
 * @author calvarez
 */
function cicloAnimacion(ahoraMs) {
  const segundos = ultimoCuadroMs ? Math.min(0.1, (ahoraMs - ultimoCuadroMs) / 1000) : 0
  ultimoCuadroMs = ahoraMs

  avanzarCaminataSimulada(segundos)

  const objetivo = posicionActualUsuario.value
  const actual = posicionMostrada.value
  const suavizado = 1 - Math.exp(-segundos / 0.25)
  if (distanciaEntrePuntos(actual, objetivo) > 0.3) {
    posicionMostrada.value = {
      x: actual.x + (objetivo.x - actual.x) * suavizado,
      y: actual.y + (objetivo.y - actual.y) * suavizado,
    }
  } else if (actual.x !== objetivo.x || actual.y !== objetivo.y) {
    posicionMostrada.value = { ...objetivo }
  }

  if (rumboObjetivo !== null) {
    rumboMostrado.value = rumboMostrado.value === null
      ? rumboObjetivo
      : interpolarAngulo(rumboMostrado.value, rumboObjetivo, 1 - Math.exp(-segundos / 0.2))
  }

  if (enModoNavegacion.value && seguirUsuario.value && !estaArrastrando.value) {
    encuadrarPunto(posicionMostrada.value)
  }

  idAnimacion = window.requestAnimationFrame(cicloAnimacion)
}

function iniciarArrastre(e) {
  seguirUsuario.value = false
  estaArrastrando.value = true
  arrastreInicioX.value = e.clientX - panX.value
  arrastreInicioY.value = e.clientY - panY.value
}

function arrastrarMapa(e) {
  if (!estaArrastrando.value) return
  panX.value = e.clientX - arrastreInicioX.value
  panY.value = e.clientY - arrastreInicioY.value
}

function terminarArrastre() {
  estaArrastrando.value = false
  toqueInicialDist.value = null
}

function iniciarToque(e) {
  seguirUsuario.value = false
  if (e.touches.length === 1) {
    estaArrastrando.value = true
    arrastreInicioX.value = e.touches[0].clientX - panX.value
    arrastreInicioY.value = e.touches[0].clientY - panY.value
  } else if (e.touches.length === 2) {
    const dx = e.touches[0].clientX - e.touches[1].clientX
    const dy = e.touches[0].clientY - e.touches[1].clientY
    toqueInicialDist.value = Math.hypot(dx, dy)
  }
}

function moverToque(e) {
  if (e.touches.length === 1 && estaArrastrando.value) {
    panX.value = e.touches[0].clientX - arrastreInicioX.value
    panY.value = e.touches[0].clientY - arrastreInicioY.value
  } else if (e.touches.length === 2 && toqueInicialDist.value) {
    const dx = e.touches[0].clientX - e.touches[1].clientX
    const dy = e.touches[0].clientY - e.touches[1].clientY
    const distActual = Math.hypot(dx, dy)
    const factor = distActual / toqueInicialDist.value
    if (Math.abs(factor - 1) > 0.05) {
      hacerZoom(factor > 1 ? 0.05 : -0.05)
      toqueInicialDist.value = distActual
    }
  }
}

// La simulación y los saltos manuales también deben hacer avanzar pasos y detectar llegada
watch(posicionActualUsuario, (posicion) => {
  if (caminataSimulada.value) actualizarProgresoNavegacion(posicion, false)
})

onMounted(() => {
  idAnimacion = window.requestAnimationFrame(cicloAnimacion)
  solicitarUbicacionGps()

  if (ruta.query.destino) {
    const b = bloquesMedellin.value.find(
      item => item.id === ruta.query.destino || item.nodeId === ruta.query.destino || item.nombre.toLowerCase().includes(String(ruta.query.destino).toLowerCase())
    )
    if (b) alTocarBloque(b)
  } else {
    destinoSeleccionadoId.value = 'node_b11_sur'
    bloqueSeleccionado.value = bloquesMedellin.value.find(b => b.id === 'b11')
    trazarRuta()
  }
})

onUnmounted(() => {
  if (watchIdGps) {
    navigator.geolocation.clearWatch(watchIdGps)
  }
  if (idAnimacion) {
    window.cancelAnimationFrame(idAnimacion)
  }
  if (eventoOrientacion) {
    window.removeEventListener(eventoOrientacion, alCambiarOrientacion, true)
  }
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
})
</script>

<style scoped>
.mapa-waze-contenedor {
  position: relative;
  width: 100%;
}

/* ========================================================= */
/* VIEWPORT DEL MAPA 3D (OCUPA LA PANTALLA EN CELULAR) */
/* ========================================================= */
.mapa-viewport-wrapper {
  height: calc(100vh - 130px);
  min-height: 520px;
  max-height: 860px;
  background: #1e293b;
  border-radius: 20px;
  border: 1px solid #334155;
  touch-action: none;
  position: relative;
}

@media (max-width: 600px) {
  .mapa-viewport-wrapper {
    height: calc(100dvh - 110px);
    min-height: 480px;
    border-radius: 16px;
  }
}

.mapa-canvas-interactivo {
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  user-select: none;
}

.mapa-canvas-interactivo.agarrando {
  cursor: grabbing;
}

.mapa-transform-layer {
  width: 100%;
  height: 100%;
  transition: transform 0.05s ease-out;
}

.mapa-svg-root {
  width: 100%;
  height: 100%;
  display: block;
}

/* ========================================================= */
/* CAPA FLOTANTE SUPERIOR (BUSCADOR Y CHIPS) */
/* ========================================================= */
.capa-superior-flotante {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 25;
}

.barra-busqueda-card {
  background: #ffffff;
  border-radius: 28px;
  padding: 4px 14px;
  border: 1px solid #e2e8f0;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}

.buscador-input :deep(.v-field__input) {
  font-size: 14px;
  color: #0f172a;
}

.resultados-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 50;
  max-height: 280px;
  overflow-y: auto;
  background: #ffffff;
}

/* ========================================================= */
/* CHIPS DE CATEGORÍA (NUNCA CORTADOS NI CON ...) */
/* ========================================================= */
.chips-scroll-horizontal {
  display: flex;
  overflow-x: auto;
  white-space: nowrap;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  gap: 8px;
}

.chips-scroll-horizontal::-webkit-scrollbar {
  display: none;
}

.chip-categoria {
  flex-shrink: 0 !important;
  white-space: nowrap !important;
  display: inline-flex !important;
  cursor: pointer;
  font-size: 13px !important;
  font-weight: 700 !important;
  padding: 0 14px !important;
  height: 34px !important;
  border-radius: 20px !important;
  transition: all 0.2s ease;
}

.chip-categoria :deep(.v-chip__content) {
  overflow: visible !important;
  text-overflow: clip !important;
  white-space: nowrap !important;
}

.chip-inactivo {
  background-color: #ffffff !important;
  color: #1e293b !important;
  border: 1px solid #cbd5e1 !important;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

.chip-activo {
  background-color: #166534 !important;
  color: #ffffff !important;
  border: 1px solid #14532d !important;
  box-shadow: 0 3px 8px rgba(22, 101, 52, 0.35);
}

/* ========================================================= */
/* HUD SUPERIOR DE NAVEGACIÓN TIPO GOOGLE MAPS / WAZE */
/* ========================================================= */
.hud-navegacion-google {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 30;
  background: linear-gradient(135deg, #15803d 0%, #166534 100%);
  border-radius: 20px;
  padding: 14px 16px;
  color: white;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.4);
  animation: slideDown 0.25s ease-out;
}

@keyframes slideDown {
  from {
    transform: translateY(-20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.maniobra-icono-caja {
  background: rgba(255, 255, 255, 0.22);
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.maniobra-distancia-texto {
  font-size: 15px;
  letter-spacing: 0.02em;
  color: #bbf7d0;
  text-transform: uppercase;
}

/* TEXTO COMPLETO SIN CORTAR CON ... */
.instruccion-texto-completo {
  font-size: 15px;
  line-height: 1.35;
  white-space: normal !important;
  word-break: break-word;
}

/* ========================================================= */
/* BARRA INFERIOR DE NAVEGACIÓN (GOOGLE MAPS) */
/* ========================================================= */
.barra-navegacion-google-inferior {
  position: absolute;
  bottom: 12px;
  left: 12px;
  right: 12px;
  z-index: 30;
  background: #ffffff;
  border-radius: 20px;
  padding: 12px 18px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  animation: slideUp 0.25s ease-out;
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.tiempo-grande-texto {
  font-size: 22px;
  line-height: 1;
}

.distancia-texto {
  font-size: 14px;
}

/* ========================================================= */
/* FICHA BOTTOM SHEET INFORMATIVA DEL BLOQUE */
/* ========================================================= */
.ficha-bloque-flotante {
  position: absolute;
  bottom: 12px;
  left: 12px;
  right: 12px;
  z-index: 28;
  background: #ffffff;
  border-radius: 22px;
  padding: 16px;
  box-shadow: 0 10px 35px rgba(0, 0, 0, 0.25);
  max-height: 45vh;
  overflow-y: auto;
}

.chips-servicios-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 120px;
  overflow-y: auto;
}

.chips-servicios-grid :deep(.v-chip) {
  font-size: 12px !important;
  font-weight: 600;
  color: #14532d !important;
  background-color: #f0fdf4 !important;
  border: 1px solid #86efac !important;
}

/* ========================================================= */
/* CONTROLES FLOTANTES (ZOOM Y RECENTRAR) */
/* ========================================================= */
.controles-mapa-flotantes {
  position: absolute;
  right: 14px;
  bottom: 90px;
  z-index: 22;
  display: flex;
  flex-direction: column;
}

.boton-recentrar-gps {
  border-radius: 50% !important;
  width: 44px !important;
  height: 44px !important;
}

.ayuda-tactil-movil {
  position: absolute;
  top: 96px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.85);
  color: white;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 11px;
  pointer-events: none;
  z-index: 10;
  display: flex;
  align-items: center;
  backdrop-filter: blur(4px);
  border: 1px solid rgba(255, 255, 255, 0.15);
}

/* ========================================================= */
/* ANIMACIONES SVG Y LÍNEA WAZE */
/* ========================================================= */
.transicion-bloque {
  transition: all 0.25s ease;
}

.grupo-bloque-interactivo:hover rect,
.grupo-bloque-interactivo:hover polygon {
  fill-opacity: 0.4 !important;
  stroke: #00E676 !important;
  stroke-width: 3px !important;
}

.bloque-atenuado {
  opacity: 0.35;
}

.sombra-badge {
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
}

.linea-waze-flujo {
  animation: flujoRuta 1s linear infinite;
}

@keyframes flujoRuta {
  from {
    stroke-dashoffset: 18;
  }
  to {
    stroke-dashoffset: 0;
  }
}

/* ========================================================= */
/* NAVEGACIÓN EN VIVO ESTILO GOOGLE MAPS (colores del tema) */
/* ========================================================= */
.ruta-restante-halo {
  stroke: rgba(var(--v-theme-info), 0.22);
}

.ruta-restante-puntos {
  stroke: rgb(var(--v-theme-info));
}

.ruta-recorrida {
  stroke: rgba(var(--v-theme-on-surface), 0.35);
}

.flecha-navegacion {
  fill: rgb(var(--v-theme-info));
}

.punto-azul {
  fill: rgb(var(--v-theme-info));
}

.halo-azul {
  fill: rgba(var(--v-theme-info), 0.25);
}

.halo-precision-gps {
  fill: rgba(var(--v-theme-info), 0.12);
  stroke: rgba(var(--v-theme-info), 0.35);
  stroke-width: 1;
}

.boton-recentrar-navegacion {
  position: absolute !important;
  left: 14px;
  bottom: 96px;
  z-index: 23;
}

.pulso-gps-radar {
  animation: pulsoRadar 2s infinite ease-out;
  transform-origin: center;
}

@keyframes pulsoRadar {
  0% {
    r: 10;
    opacity: 0.85;
  }
  100% {
    r: 34;
    opacity: 0;
  }
}
</style>
