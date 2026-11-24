import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import Alerts from "./Pages/Alerts";
import Login from "./Pages/Login";
import Dashboard from "./Pages/Dashboard";
import Materials from "./Pages/Materials";
import Orders from "./Pages/Orders";
import Yantras from "./Pages/Yantras";
import InventoryLayout from "./components/InventoryLayout";
import { InventoryProvider } from "./context/InventoryContext.jsx";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/dashboard"
          element={
            <InventoryProvider>
              <InventoryLayout />
            </InventoryProvider>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="yantras" element={<Yantras />} />
          <Route path="materials" element={<Materials />} />
          <Route path="orders" element={<Orders />} />
          <Route path="alerts" element={<Alerts />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
