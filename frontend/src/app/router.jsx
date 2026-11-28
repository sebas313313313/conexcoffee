import { Suspense, lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

// Guards
import ProtectedRoute from '@/guards/ProtectedRoute';
import RoleGuard from '@/guards/RoleGuard';
import GuestRoute from '@/guards/GuestRoute';

// Layouts
import { AuthLayout, DashboardLayout, PublicLayout } from '@/layouts';

// Context Providers por Rol
import { SuperAdminProvider } from '@/context/SuperAdminContext';
import { EmpresaProvider } from '@/context/EmpresaContext';
import { OfertasExternasProvider } from '@/context/OfertasExternasContext';
import { BrokerProvider } from '@/context/BrokerContext';
import { CaficultorProvider } from '@/context/CaficultorContext';
import { CompradorProvider } from '@/context/CompradorContext';
import { OfertasPublicasProvider } from '@/context/OfertasPublicasContext';
import { LaboratorioProvider } from '@/context/LaboratorioContext';
import { TecnicoProvider } from '@/context/TecnicoContext';
import { TrazabilidadProvider } from '@/context/TrazabilidadContext';
import { CatadorProvider } from '@/context/CatadorContext';

// Feedback
import { RouteError } from '@/components/feedback';
import { Spinner } from '@/components/ui';

// Constantes
import { ROLES } from '@/lib/constants';

const lazyPage = (loader, name) =>
  lazy(() => loader().then((module) => ({ default: module[name] })));

const page = (Component, props) => (
  <Suspense
    fallback={
      <div className="flex items-center justify-center min-h-[50vh]">
        <Spinner size="lg" />
      </div>
    }
  >
    <Component {...props} />
  </Suspense>
);

// ---------- Landing / Legal ----------
const landing = () => import('@/features/landing');
const LandingPage = lazyPage(landing, 'LandingPage');
const DestinosPage = lazyPage(landing, 'DestinosPage');
const DestinoContenedorPage = lazyPage(landing, 'DestinoContenedorPage');
const NosotrosPage = lazyPage(landing, 'NosotrosPage');
const BlogPage = lazyPage(landing, 'BlogPage');
const ContactPage = lazyPage(landing, 'ContactPage');
const AddProductPage = lazyPage(landing, 'AddProductPage');
const TrazabilidadPage = lazyPage(() => import('@/features/trazabilidad'), 'TrazabilidadPage');

const legal = () => import('@/features/legal');
const TermsPage = lazyPage(legal, 'TermsPage');
const PrivacyPage = lazyPage(legal, 'PrivacyPage');
const LegalNoticePage = lazyPage(legal, 'LegalNoticePage');

// ---------- Auth ----------
const auth = () => import('@/features/auth');
const LoginPage = lazyPage(auth, 'LoginPage');
const RegisterPage = lazyPage(auth, 'RegisterPage');
const NotFoundPage = lazyPage(auth, 'NotFoundPage');
const UnauthorizedPage = lazyPage(auth, 'UnauthorizedPage');

// ---------- SuperAdmin ----------
const superadmin = () => import('@/features/superadmin');
const SuperAdminDashboardPage = lazyPage(superadmin, 'SuperAdminDashboardPage');
const CaficultoresPage = lazyPage(superadmin, 'CaficultoresPage');
const CatadoresPage = lazyPage(superadmin, 'CatadoresPage');
const EmpresasPage = lazyPage(superadmin, 'EmpresasPage');
const BrokersPage = lazyPage(superadmin, 'BrokersPage');
const CompradoresPage = lazyPage(superadmin, 'CompradoresPage');
const ComprasPage = lazyPage(superadmin, 'ComprasPage');
const ContenedoresPage = lazyPage(superadmin, 'ContenedoresPage');
const FincasPage = lazyPage(superadmin, 'FincasPage');
const LaboratoriosPage = lazyPage(superadmin, 'LaboratoriosPage');
const MuestrasPage = lazyPage(superadmin, 'MuestrasPage');
const OfertasPage = lazyPage(superadmin, 'OfertasPage');
const TecnicosPage = lazyPage(superadmin, 'TecnicosPage');
const BlogAdminPage = lazyPage(superadmin, 'BlogAdminPage');
const ConfiguracionPage = lazyPage(superadmin, 'ConfiguracionPage');

// ---------- Empresa ----------
const empresa = () => import('@/features/empresa');
const EmpresaDashboardPage = lazyPage(empresa, 'EmpresaDashboardPage');
const EmpresaBrokersPage = lazyPage(empresa, 'EmpresaBrokersPage');
const EmpresaCaficultoresPage = lazyPage(empresa, 'EmpresaCaficultoresPage');
const EmpresaContenedoresPage = lazyPage(empresa, 'EmpresaContenedoresPage');
const EmpresaVentasPage = lazyPage(empresa, 'EmpresaVentasPage');
const EmpresaTrillaPage = lazyPage(empresa, 'EmpresaTrillaPage');
const EmpresaLaboratoriosPage = lazyPage(empresa, 'EmpresaLaboratoriosPage');
const EmpresaMuestrasPage = lazyPage(empresa, 'EmpresaMuestrasPage');
const EmpresaPreOfertasPage = lazyPage(empresa, 'EmpresaPreOfertasPage');
const EmpresaOfertasPage = lazyPage(empresa, 'EmpresaOfertasPage');
const EmpresaConfigurarOfertaPage = lazyPage(empresa, 'EmpresaConfigurarOfertaPage');
const EmpresaOfertasLibresPage = lazyPage(empresa, 'EmpresaOfertasLibresPage');
const EmpresaTecnicosPage = lazyPage(empresa, 'EmpresaTecnicosPage');
const EmpresaPrecintosPage = lazyPage(empresa, 'EmpresaPrecintosPage');

// ---------- Broker ----------
const broker = () => import('@/features/broker');
const BrokerDashboardPage = lazyPage(broker, 'BrokerDashboardPage');
const BrokerContenedoresPage = lazyPage(broker, 'BrokerContenedoresPage');
const BrokerOfertasPage = lazyPage(broker, 'BrokerOfertasPage');
const BrokerPreofertasPage = lazyPage(broker, 'BrokerPreofertasPage');
const BrokerMuestrasPage = lazyPage(broker, 'BrokerMuestrasPage');
const BrokerTrazabilidadPage = lazyPage(broker, 'BrokerTrazabilidadPage');
const BrokerCompradoresPage = lazyPage(broker, 'BrokerCompradoresPage');
const BrokerEventosPage = lazyPage(broker, 'BrokerEventosPage');

// ---------- Caficultor ----------
const caficultor = () => import('@/features/caficultor');
const CaficultorDashboardPage = lazyPage(caficultor, 'CaficultorDashboardPage');
const CaficultorFincasPage = lazyPage(caficultor, 'CaficultorFincasPage');
const CaficultorLotesPage = lazyPage(caficultor, 'CaficultorLotesPage');
const CaficultorPreOfertasPage = lazyPage(caficultor, 'CaficultorPreOfertasPage');
const CaficultorOfertasPage = lazyPage(caficultor, 'CaficultorOfertasPage');

// ---------- Comprador ----------
const comprador = () => import('@/features/comprador');
const CompradorDashboardPage = lazyPage(comprador, 'CompradorDashboardPage');
const CompradorContenedoresPage = lazyPage(comprador, 'CompradorContenedoresPage');
const DetalleVariedadPage = lazyPage(comprador, 'DetalleVariedadPage');
const OfertasPublicasPage = lazy(() => import('@/features/comprador/pages/OfertasPublicasPage'));

// ---------- Laboratorio ----------
const laboratorio = () => import('@/features/laboratorio');
const LaboratorioDashboardPage = lazyPage(laboratorio, 'LaboratorioDashboardPage');
const LaboratorioCatadoresPage = lazyPage(laboratorio, 'LaboratorioCatadoresPage');
const LaboratorioAnalisisFisicoPage = lazyPage(laboratorio, 'LaboratorioAnalisisFisicoPage');
const LaboratorioAnalisisSensorialPage = lazyPage(laboratorio, 'LaboratorioAnalisisSensorialPage');
const LaboratorioResultadosPage = lazyPage(laboratorio, 'LaboratorioResultadosPage');
const LaboratorioHojasCatacionPage = lazyPage(laboratorio, 'LaboratorioHojasCatacionPage');
const LaboratorioMuestrasPage = lazyPage(laboratorio, 'LaboratorioMuestrasPage');

// ---------- Técnico ----------
const tecnico = () => import('@/features/tecnico');
const TecnicoDashboardPage = lazyPage(tecnico, 'TecnicoDashboardPage');
const TecnicoPrecintosPage = lazyPage(tecnico, 'TecnicoPrecintosPage');

// ---------- Catador ----------
const catador = () => import('@/features/catador');
const CatadorDashboardPage = lazyPage(catador, 'CatadorDashboardPage');
const EvaluacionPage = lazyPage(catador, 'EvaluacionPage');

// ---------- Compartidas ----------
const profile = () => import('@/features/profile');
const ProfilePage = lazyPage(profile, 'ProfilePage');

const payments = () => import('@/features/payments');
const PaymentContainer = lazyPage(payments, 'PaymentContainer');

/**
 * Helper para declarar un bloque de rol:
 * RoleGuard → RoleProvider → DashboardLayout → rutas del rol.
 */
const roleRoutes = (role, Provider, children) => ({
  element: <RoleGuard allowedRoles={[role]} />,
  children: [
    {
      element: (
        <Provider>
          <DashboardLayout />
        </Provider>
      ),
      children,
    },
  ],
});

const router = createBrowserRouter([
  // ============================================
  // RUTAS PÚBLICAS — Landing, Módulos Públicos & Legal
  // ============================================
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: page(LandingPage) },
      { path: '/destinos', element: page(DestinosPage) },
      { path: '/ofertas', element: <OfertasPublicasProvider>{page(OfertasPublicasPage)}</OfertasPublicasProvider> },
      { path: '/destinos/:destinoId', element: page(DestinoContenedorPage) },
      { path: '/nosotros', element: page(NosotrosPage) },
      { path: '/blog', element: page(BlogPage) },
      { path: '/contacto', element: page(ContactPage) },
      { path: '/contactanos', element: <Navigate to="/contacto" replace /> },
      { path: '/agregar-producto', element: <OfertasExternasProvider key="publicar">{page(AddProductPage)}</OfertasExternasProvider> },
      { path: '/agregar-producto/confirmar', element: <OfertasExternasProvider key="confirmar">{page(AddProductPage, { mode: 'confirmar' })}</OfertasExternasProvider> },
      { path: '/agregar-producto/invitacion', element: <OfertasExternasProvider key="invitacion">{page(AddProductPage, { mode: 'invitacion' })}</OfertasExternasProvider> },
      { path: '/trazabilidad/:token', element: <TrazabilidadProvider>{page(TrazabilidadPage)}</TrazabilidadProvider> },
      { path: '/terms', element: page(TermsPage) },
      { path: '/privacy', element: page(PrivacyPage) },
      { path: '/legal', element: page(LegalNoticePage) },
    ],
  },

  // ============================================
  // RUTAS DE INVITADO — Login, Register
  // ============================================
  {
    element: <GuestRoute />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: page(LoginPage) },
          { path: '/register', element: page(RegisterPage) },
        ],
      },
    ],
  },

  // ============================================
  // RUTAS PROTEGIDAS — Requieren autenticación
  // ============================================
  {
    element: <ProtectedRoute />,
    errorElement: <RouteError />,
    children: [
      roleRoutes(ROLES.SUPERADMIN, SuperAdminProvider, [
        { path: '/superadmin',              element: <Navigate to="/superadmin/dashboard" replace /> },
        { path: '/superadmin/dashboard',    element: page(SuperAdminDashboardPage) },
        { path: '/superadmin/caficultores', element: page(CaficultoresPage) },
        { path: '/superadmin/catadores',    element: page(CatadoresPage) },
        { path: '/superadmin/empresas',     element: page(EmpresasPage) },
        { path: '/superadmin/brokers',      element: page(BrokersPage) },
        { path: '/superadmin/compras',      element: page(ComprasPage) },
        { path: '/superadmin/compradores',  element: page(CompradoresPage) },
        { path: '/superadmin/contenedores', element: page(ContenedoresPage) },
        { path: '/superadmin/fincas',       element: page(FincasPage) },
        { path: '/superadmin/laboratorios', element: page(LaboratoriosPage) },
        { path: '/superadmin/muestras',     element: page(MuestrasPage) },
        { path: '/superadmin/ofertas',      element: page(OfertasPage) },
        { path: '/superadmin/tecnicos',     element: page(TecnicosPage) },
        { path: '/superadmin/blog', element: page(BlogAdminPage) },
        { path: '/superadmin/settings',     element: page(ConfiguracionPage) },
        { path: '/superadmin/configuracion', element: <Navigate to="/superadmin/settings" replace /> },
      ]),

      roleRoutes(ROLES.EMPRESA, EmpresaProvider, [
        { path: '/empresa',                element: <Navigate to="/empresa/dashboard" replace /> },
        { path: '/empresa/dashboard',      element: page(EmpresaDashboardPage) },
        { path: '/empresa/ofertas-libres', element: page(EmpresaOfertasLibresPage) },
        { path: '/empresa/brokers',        element: page(EmpresaBrokersPage) },
        { path: '/empresa/caficultores',   element: page(EmpresaCaficultoresPage) },
        { path: '/empresa/contenedores',   element: page(EmpresaContenedoresPage) },
        { path: '/empresa/ventas',         element: page(EmpresaVentasPage) },
        { path: '/empresa/trilla',         element: page(EmpresaTrillaPage) },
        { path: '/empresa/laboratorios',   element: page(EmpresaLaboratoriosPage) },
        { path: '/empresa/muestras',       element: page(EmpresaMuestrasPage) },
        { path: '/empresa/pre-ofertas',    element: page(EmpresaPreOfertasPage) },
        { path: '/empresa/ofertas',        element: page(EmpresaOfertasPage) },
        { path: '/empresa/configurar-oferta', element: page(EmpresaConfigurarOfertaPage) },
        { path: '/empresa/tecnicos',       element: page(EmpresaTecnicosPage) },
        { path: '/empresa/precintos',      element: page(EmpresaPrecintosPage) },
      ]),

      roleRoutes(ROLES.BROKER, BrokerProvider, [
        { path: '/broker',              element: <Navigate to="/broker/dashboard" replace /> },
        { path: '/broker/dashboard',    element: page(BrokerDashboardPage) },
        { path: '/broker/contenedores', element: page(BrokerContenedoresPage) },
        { path: '/broker/ofertas',      element: page(BrokerOfertasPage) },
        { path: '/broker/preofertas',   element: page(BrokerPreofertasPage) },
        { path: '/broker/muestras',     element: page(BrokerMuestrasPage) },
        { path: '/broker/ventas',       element: page(BrokerTrazabilidadPage) },
        { path: '/broker/trazabilidad', element: <Navigate to="/broker/ventas" replace /> },
        { path: '/broker/compradores',  element: page(BrokerCompradoresPage) },
        { path: '/broker/eventos',      element: page(BrokerEventosPage) },
      ]),

      roleRoutes(ROLES.CAFICULTOR, CaficultorProvider, [
        { path: '/caficultor',             element: <Navigate to="/caficultor/dashboard" replace /> },
        { path: '/caficultor/dashboard',   element: page(CaficultorDashboardPage) },
        { path: '/caficultor/fincas',      element: page(CaficultorFincasPage) },
        { path: '/caficultor/lotes',       element: page(CaficultorLotesPage) },
        { path: '/caficultor/lots',        element: <Navigate to="/caficultor/lotes" replace /> },
        { path: '/caficultor/pre-ofertas', element: page(CaficultorPreOfertasPage) },
        { path: '/caficultor/ofertas',     element: page(CaficultorOfertasPage) },
      ]),

      roleRoutes(ROLES.COMPRADOR, CompradorProvider, [
        { path: '/comprador',                      element: <Navigate to="/comprador/dashboard" replace /> },
        { path: '/comprador/dashboard',            element: page(CompradorDashboardPage) },
        { path: '/comprador/ofertas', element: <OfertasPublicasProvider>{page(OfertasPublicasPage)}</OfertasPublicasProvider> },
        { path: '/comprador/contenedores',         element: page(CompradorContenedoresPage) },
        { path: '/comprador/catalogo/:variedadId', element: page(DetalleVariedadPage) },
      ]),

      roleRoutes(ROLES.LABORATORIO, LaboratorioProvider, [
        { path: '/laboratorio',                    element: <Navigate to="/laboratorio/dashboard" replace /> },
        { path: '/laboratorio/dashboard',          element: page(LaboratorioDashboardPage) },
        { path: '/laboratorio/catadores',          element: page(LaboratorioCatadoresPage) },
        { path: '/laboratorio/analisis-fisico',    element: page(LaboratorioAnalisisFisicoPage) },
        { path: '/laboratorio/analisis-sensorial', element: page(LaboratorioAnalisisSensorialPage) },
        { path: '/laboratorio/resultados',         element: page(LaboratorioResultadosPage) },
        { path: '/laboratorio/hojas-catacion',     element: page(LaboratorioHojasCatacionPage) },
        { path: '/laboratorio/muestras',           element: page(LaboratorioMuestrasPage) },
      ]),

      roleRoutes(ROLES.TECNICO, TecnicoProvider, [
        { path: '/tecnico',           element: <Navigate to="/tecnico/dashboard" replace /> },
        { path: '/tecnico/dashboard', element: page(TecnicoDashboardPage) },
        { path: '/tecnico/precintos', element: page(TecnicoPrecintosPage) },
      ]),

      roleRoutes(ROLES.CATADOR, CatadorProvider, [
        { path: '/catador',            element: <Navigate to="/catador/dashboard" replace /> },
        { path: '/catador/dashboard',  element: page(CatadorDashboardPage) },
        { path: '/catador/evaluacion', element: page(EvaluacionPage) },
      ]),


      // Rutas compartidas (cualquier rol autenticado)
      {
        element: <DashboardLayout />,
        children: [
          { path: '/profile', element: page(ProfilePage) },
          {
            path: '/payments',
            element: (
              <Suspense fallback={<Spinner size="lg" />}>
                <PaymentContainer amount={0} onPaymentToken={() => {}} onError={() => {}} />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },

  // ============================================
  // PÁGINAS DE UTILIDAD
  // ============================================
  { path: '/unauthorized', element: page(UnauthorizedPage), errorElement: <RouteError /> },
  { path: '*', element: page(NotFoundPage), errorElement: <RouteError /> },
]);

export default router;
