//frontend/src/AppRoutes.tsx
import { Routes, Route, Navigate } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { CarreraProvider } from './context/CarreraContext';

import MainLayout from './layout/MainLayout';
import { PrivateRoute } from './layout/PrivateRoute';

import Login from './pages/login/login';
import AccesoContingencia from './pages/login/AccesoContingencia';
import SeleccionarCarrera from './pages/seleccionarCarrera/seleccionarCarrera';
import DashboardClasificacion from './pages/clasificacion/DashboardClasificacion';
import GrandPrix from './pages/grandPrix/GrandPrix';
import ConfiguracionGrandPrix from './pages/grandPrix/ConfiguracionGrandPrix';
import Certificates from './pages/certificados/Certificates';
import BuscarCorredor from './pages/entregaKits/BuscarCorredor';
import Carreras from './pages/carreras/Carreras';
import DetalleCarrera from './pages/carreras/DetalleCarrera';
import Resultados from './pages/resultados/Resultados';
import ClasificacionTiempoReal from './pages/clasificacion/clasificacionTiempoReal/ClasificacionTiempoReal';
import DetalleCorredor from './pages/entregaKits/DetalleCorredor';
import Inscripciones from './pages/inscripciones/Inscripciones';
import ModClasifCorredor from './pages/clasificacion/modClasifCorredor/modClasifCorredor';
import DetalleInscripcion from './pages/inscripciones/DetalleInscripcion';
import NuevaInscripcion from './pages/inscripciones/NuevaInscripcion';
import Dashboard from './pages/dashboard/Dashboard';
import Administracion from './pages/administracion/Administracion';
import RolesPermisos from './pages/administracion/RolesPermisos';
import ConfiguracionClasificaciones from './pages/administracion/categorias/ConfiguracionClasificaciones';
import NuevaCategoria from './pages/administracion/categorias/NuevaCategoria';
import PersonasDuplicadas from './pages/administracion/personasDuplicadas/PersonasDuplicadas';
import DetalleDuplicado from './pages/administracion/personasDuplicadas/DetalleDuplicado';
import ClasificacionManualDetalle from './pages/clasificacion/ClasificacionManualDetalle';
import ModificarClasificacionCarrera from './pages/clasificacion/ModificarClasificacionCarrera';
import { CarreraSeleccionProvider } from './context/SeleccionarCarreraContext';
import { SeccionRedirect } from './components/redirect/SeccionRedirect';

export default function AppRoutes() {
  return (
    <AuthProvider>
      <Routes>

        <Route path='/' element={<Login />} />
        <Route path='/contingencia' element={<AccesoContingencia />} />

        <Route element={<PrivateRoute roles={["Administrador", "Clasificador"]} />}>
          <Route element={<CarreraProvider />}>
            <Route element={<CarreraSeleccionProvider><MainLayout /></CarreraSeleccionProvider>}>

              {/*HOME------------------------------------*/}
              <Route path='home' element={<Dashboard />} />

              {/*CLASIFICADOR----------------------------*/}
              <Route path="clasificador">

                {/*Entrega de kits*/}
                <Route path="entrega-kits">
                  <Route index element={<SeccionRedirect seccion="entrega-kits" />} />
                  <Route path='seleccionar-carrera' element={<SeleccionarCarrera />} />
                  <Route path=':nombreCarrera'>
                    <Route index element={<Navigate to="buscar-corredor" replace />} />

                    <Route path="buscar-corredor" element={<BuscarCorredor />} />
                    <Route path=":dni" element={<DetalleCorredor />} />
                    <Route path="inscripciones" element={<Inscripciones />} />
                    <Route path="inscripciones/nueva" element={<NuevaInscripcion />} />
                    <Route path="inscripciones/:id" element={<DetalleInscripcion />} />
                  </Route>
                </Route>

                {/*Clasificaciones*/}
                <Route path="clasificaciones">
                  <Route index element={<SeccionRedirect seccion="clasificaciones" />} />
                  <Route path='seleccionar-carrera' element={<SeleccionarCarrera />} />
                  <Route path=':nombreCarrera'>
                    <Route index element={<Navigate to="dashboard-clasificaciones" replace />} />

                    <Route path="dashboard-clasificaciones" element={<DashboardClasificacion />} />
                    <Route path=":id" element={<ModClasifCorredor />} />
                    <Route path='tiempo-real' element={<ClasificacionTiempoReal />} />
                    <Route path="manual/:dni" element={<ClasificacionManualDetalle />} />
                  </Route>
                </Route>

                {/*Resultados*/}
                <Route path="resultados">
                  <Route index element={<SeccionRedirect seccion="resultados" />} />
                  <Route path='seleccionar-carrera' element={<SeleccionarCarrera />} />
                  <Route path=':nombreCarrera'>
                    <Route index element={<Navigate to="resultado" replace />} />

                    <Route path="resultado" element={<Resultados />} />
                  </Route>
                </Route>

                {/*Grand prix*/}
                <Route path="grand-prix/:temporada?" element={<GrandPrix />} />
              </Route>

              {/*ADMINISTRADOR-----------------------------*/}
              <Route element={<PrivateRoute roles={["Administrador"]} />}>
                <Route path='administrador'>

                  {/*Carreras*/}
                  <Route path="carreras" element={<Carreras />} />
                  <Route path="carreras/:id" element={<DetalleCarrera />} />
                  <Route path="carreras/:id/clasificacion" element={<ModificarClasificacionCarrera />} />
                  <Route path="carreras/:id/clasificacion/completa" element={<ClasificacionTiempoReal />} />
                  <Route path="carreras/:id/clasificacion/:corredorId" element={<ModClasifCorredor />} />

                  {/*Administracion*/}
                  <Route path='configuraciones'>
                    <Route index element={<Administracion />} />
                    <Route path="grand-prix" element={<ConfiguracionGrandPrix />} />
                    <Route path="categorias" element={<ConfiguracionClasificaciones />} />
                    <Route path="categorias/nueva" element={<NuevaCategoria />} />
                    <Route path="categorias/:id" element={<NuevaCategoria />} />
                    <Route path="certificados" element={<Certificates onEditorChange={() => { }} />} />
                    <Route path="personas-duplicadas" element={<PersonasDuplicadas />} />
                    <Route path="personas-duplicadas/:dni" element={<DetalleDuplicado />} />
                    <Route path=":id" element={<RolesPermisos />} />
                  </Route>

                </Route>
              </Route>

            </Route>
          </Route>
        </Route>

      </Routes>
    </AuthProvider>
  );
}