import { createRouter, createWebHistory } from 'vue-router'
import Configuracion from '../views/Configuracion.vue'
import { useAlmacenAutenticacion } from '../stores/autenticacion.store'

const rutas = [
  // Rutas públicas
  {
    path: '/iniciar-sesion',
    name: 'iniciar-sesion',
    component: () => import('../views/autenticacion/IniciarSesion.vue'),
    meta: { requiereAuth: false, layout: 'autenticacion' },
  },

  // Rutas protegidas
  {
    path: '/',
    name: 'dashboard',
    component: () => import('../views/Dashboard.vue'),
    meta: { requiereAuth: true },
  },
  {
    path: '/pacientes',
    name: 'lista-pacientes',
    component: () => import('../views/pacientes/ListaPacientes.vue'),
    meta: { requiereAuth: true, permiso: 'pacientes.ver' },
  },
  {
    path: '/pacientes/:id',
    name: 'detalle-paciente',
    component: () => import('../views/pacientes/DetallePaciente.vue'),
    meta: { requiereAuth: true, permiso: 'pacientes.ver' },
  },
  {
    path: '/citas',
    name: 'citas',
    component: () => import('../views/citas/ListaCitas.vue'),
    meta: { requiereAuth: true, permiso: 'citas.ver' },
  },
  {
    path: '/resultados',
    name: 'resultados',
    component: () => import('../views/resultados/Resultados.vue'),
    meta: { requiereAuth: true, permiso: 'resultados.ver' },
  },
  {
    path: '/historia',
    name: 'historia',
    component: () => import('../views/historia/HistoriaClinica.vue'),
    meta: { requiereAuth: true, permiso: 'historia.ver' },
  },
  {
    path: '/medicamentos',
    name: 'medicamentos',
    component: () => import('../views/medicamentos/Medicamentos.vue'),
    meta: { requiereAuth: true, permiso: 'medicamentos.ver' },
  },
  {
    path: '/citas/:id',
    name: 'detalle-cita',
    component: () => import('../views/citas/DetalleCita.vue'),
    meta: { requiereAuth: true, permiso: 'citas.ver' },
  },
  {
    path: '/mapa',
    name: 'mapa-hospital',
    component: () => import('../views/mapa/MapaHospital.vue'),
    meta: { requiereAuth: false },
  },
  {
    path: '/como-llegar',
    redirect: '/mapa',
  },


  // Módulos de Administración (Plataforma)
  {
    path: '/usuarios',
    name: 'usuarios',
    component: () => import('../views/usuarios/GestionUsuarios.vue'),
    meta: { requiereAuth: true, permiso: 'usuarios.ver' },
  },
  {
    path: '/roles',
    name: 'roles',
    component: () => import('../views/roles/GestionRoles.vue'),
    meta: { requiereAuth: true, permiso: 'roles.ver' },
  },
  {
    path: '/permisos',
    name: 'permisos',
    component: () => import('../views/permisos/GestionPermisos.vue'),
    meta: { requiereAuth: true, permiso: 'permisos.ver' },
  },

  {
    path: '/integraciones',
    name: 'parametros-integracion',
    component: () => import('../views/parametros/ParametrosIntegracion.vue'),
    meta: { requiereAuth: true, permiso: 'parametros.ver' },
  },

  // Rutas de configuración y super admin
  {
    path: '/configuracion',
    name: 'configuracion',
    component: Configuracion,
    meta: { requiereAuth: true, permiso: 'configuracion.ver', soloAdmin: true },
  },
  {
    path: '/tenants',
    name: 'gestion-tenants',
    component: () => import('../views/tenants/GestionTenants.vue'),
    meta: { requiereAuth: true, soloSuperAdmin: true },
  },

  // Ruta por defecto
  {
    path: '/:catchAll(.*)',
    redirect: '/',
  },
]

const enrutador = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: rutas,
})

// Guardia de navegación global
// Los accesos salen solo de los permisos y del flag esSuperAdmin que entrega el API.
// La seguridad real está en el API; esto solo evita mostrar pantallas sin permiso.
enrutador.beforeEach(async (hacia, desde, siguiente) => {
  const almacenAuth = useAlmacenAutenticacion()
  const requiereAuth = hacia.meta.requiereAuth !== false

  // Token vencido (claim exp del JWT): cerrar sesión antes de cualquier otra validación
  if (almacenAuth.estaAutenticado && almacenAuth.sesionExpirada()) {
    almacenAuth.cerrarSesion()
    if (requiereAuth) {
      return siguiente({ name: 'iniciar-sesion' })
    }
  }

  // Al cargar la app, refrescar permisos desde el API en vez de confiar en el almacenamiento local
  if (almacenAuth.estaAutenticado && !almacenAuth.perfilSincronizado) {
    await almacenAuth.obtenerPerfil()
  }

  // Módulo exclusivo del super administrador de la plataforma
  if (hacia.path === '/tenants' || hacia.name === 'gestion-tenants' || hacia.meta.soloSuperAdmin) {
    if (!almacenAuth.esSuperAdmin) {
      return siguiente({ name: 'dashboard' })
    }
  }

  if (requiereAuth && !almacenAuth.estaAutenticado) {
    siguiente({ name: 'iniciar-sesion' })
  } else if (!requiereAuth && almacenAuth.estaAutenticado && hacia.name === 'iniciar-sesion') {
    siguiente({ name: 'dashboard' })
  } else if (hacia.meta.permiso && !almacenAuth.tienePermiso(hacia.meta.permiso)) {
    // Si no tiene el permiso requerido por la ruta, se le deniega el paso al recurso
    siguiente({ name: 'dashboard' })
  } else {
    siguiente()
  }
})

export default enrutador
