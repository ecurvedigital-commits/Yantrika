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
const Customers = lazy(() => import("./pages/Customers.jsx"));
const CustomerDetail = lazy(() => import("./pages/CustomerDetail.jsx"));
const CustomerOrders = lazy(() => import("./pages/CustomerOrders.jsx"));
const CustomerAnalytics = lazy(() => import("./pages/CustomerAnalytics.jsx"));
const AccessDenied = lazy(() => import("./pages/AccessDenied.jsx"));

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
                <Route path="/dashboard" element={<ProtectedRoute tab="dashboard"><Dashboard /></ProtectedRoute>} />
                <Route path="/pos" element={<ProtectedRoute tab="pos"><Pos /></ProtectedRoute>} />
                <Route path="/receive" element={<ProtectedRoute tab="receive"><Receive /></ProtectedRoute>} />
                <Route path="/lookup" element={<ProtectedRoute tab="lookup"><Lookup /></ProtectedRoute>} />
                <Route path="/materials" element={<ProtectedRoute tab="materials"><Materials /></ProtectedRoute>} />
                <Route path="/products" element={<ProtectedRoute tab="products"><Products /></ProtectedRoute>} />
                <Route path="/yantras" element={<ProtectedRoute tab="yantras"><Yantras /></ProtectedRoute>} />
                <Route path="/orders" element={<ProtectedRoute tab="orders"><Orders /></ProtectedRoute>} />
                <Route path="/customers" element={<ProtectedRoute tab="customers"><Customers /></ProtectedRoute>} />
                <Route path="/customers/:id" element={<ProtectedRoute tab="customers"><CustomerDetail /></ProtectedRoute>} />
                <Route path="/customer-orders" element={<ProtectedRoute tab="orders"><CustomerOrders /></ProtectedRoute>} />
                <Route path="/analytics/customers" element={<ProtectedRoute tab="customer_analytics"><CustomerAnalytics /></ProtectedRoute>} />
                <Route path="/alerts" element={<ProtectedRoute tab="alerts"><Alerts /></ProtectedRoute>} />
                <Route path="/sales" element={<ProtectedRoute tab="sales"><SalesHistory /></ProtectedRoute>} />
                <Route path="/receipts" element={<ProtectedRoute tab="receipts"><ReceiptsHistory /></ProtectedRoute>} />
                <Route path="/movements" element={<ProtectedRoute tab="movements"><Movements /></ProtectedRoute>} />
                <Route path="/settings/scanner-test" element={<ProtectedRoute tab="scanner_test"><ScannerTest /></ProtectedRoute>} />
                <Route
                  path="/stocktake"
                  element={
                    <ProtectedRoute tab="stocktake">
                      <Stocktake />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/labels"
                  element={
                    <ProtectedRoute tab="labels">
                      <Labels />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <ProtectedRoute roles={["admin"]} tab="users">
                      <Users />
                    </ProtectedRoute>
                  }
                />
                <Route path="/access-denied" element={<AccessDenied />} />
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
