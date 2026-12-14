import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { InventoryLayout } from "./components/InventoryLayout.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { PageSkeleton } from "./components/Skeleton.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";

const Login = lazy(() => import("./pages/Login.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const Pos = lazy(() => import("./pages/Pos.jsx"));
const Receive = lazy(() => import("./pages/Receive.jsx"));
const Lookup = lazy(() => import("./pages/Lookup.jsx"));
const Materials = lazy(() => import("./pages/Materials.jsx"));
const Products = lazy(() => import("./pages/Products.jsx"));
const Yantras = lazy(() => import("./pages/Yantras.jsx"));
const Orders = lazy(() => import("./pages/Orders.jsx"));
const Alerts = lazy(() => import("./pages/Alerts.jsx"));
const SalesHistory = lazy(() => import("./pages/SalesHistory.jsx"));
const ReceiptsHistory = lazy(() => import("./pages/ReceiptsHistory.jsx"));
const Stocktake = lazy(() => import("./pages/Stocktake.jsx"));
const Labels = lazy(() => import("./pages/Labels.jsx"));
const ScannerTest = lazy(() => import("./pages/ScannerTest.jsx"));
const Movements = lazy(() => import("./pages/Movements.jsx"));
const Users = lazy(() => import("./pages/Users.jsx"));

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/login" element={<Login />} />

              <Route
                element={
                  <ProtectedRoute>
                    <InventoryLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/pos" element={<Pos />} />
                <Route path="/receive" element={<Receive />} />
                <Route path="/lookup" element={<Lookup />} />
                <Route path="/materials" element={<Materials />} />
                <Route path="/products" element={<Products />} />
                <Route path="/yantras" element={<Yantras />} />
                <Route path="/orders" element={<Orders />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/sales" element={<SalesHistory />} />
                <Route path="/receipts" element={<ReceiptsHistory />} />
                <Route path="/movements" element={<Movements />} />
                <Route path="/settings/scanner-test" element={<ScannerTest />} />
                <Route
                  path="/stocktake"
                  element={
                    <ProtectedRoute roles={["admin", "manager"]}>
                      <Stocktake />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/labels"
                  element={
                    <ProtectedRoute roles={["admin", "manager"]}>
                      <Labels />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <ProtectedRoute roles={["admin"]}>
                      <Users />
                    </ProtectedRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
          <Toaster position="top-right" />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
