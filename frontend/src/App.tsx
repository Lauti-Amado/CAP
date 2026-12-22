//frontend/src/App.tsx
import AppRoutes from './AppRoutes';
import BarraVentana from './components/ventana/BarraVentana';

export default function App() {
  return (
    <div className="d-flex flex-column vh-100">
      <BarraVentana />
      <div className="flex-grow-1 overflow-auto" style={{ minHeight: 0 }}>
        <AppRoutes />
      </div>
    </div>
  );
}