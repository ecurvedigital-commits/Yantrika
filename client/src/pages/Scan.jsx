import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Scanner } from "@yudiel/react-qr-scanner";
import toast from "react-hot-toast";
import { ArrowDownLeft, ArrowUpRight, Camera, CheckCircle2, Flashlight, PackageCheck, RotateCcw, ScanLine } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { LottieBadge } from "../components/LottieBadge.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { hasTabAccess } from "../config/permissions.js";
import { useAuth } from "../context/AuthContext.jsx";
import { api, createIdempotencyKey } from "../services/api.js";

function extractToken(raw) {
  const value = (raw || "").trim();
  const match = value.match(/([A-Za-z0-9_-]{22})(?:[/?#]|$)/);
  return match ? match[1] : value;
}

export default function Scan() {
  const { token: routeToken } = useParams();
  return <ScanInner key={routeToken || "camera"} routeToken={routeToken} />;
}

function ScanInner({ routeToken }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [manualInput, setManualInput] = useState("");
  const [torch, setTorch] = useState(false);
  const [cameraActive, setCameraActive] = useState(!routeToken);

  // Material scan state
  const [mode, setMode] = useState("INBOUND");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [orderId, setOrderId] = useState("");
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey("scan"));
  const [successInfo, setSuccessInfo] = useState(null);

  // Yantra quick order state
  const [orderQty, setOrderQty] = useState("25");
  const [customer, setCustomer] = useState("");

  const resolved = useQuery({
    queryKey: ["qr-resolve", routeToken],
    queryFn: () => api.qr.resolve(routeToken),
    enabled: Boolean(routeToken),
    retry: false,
  });

  const openOrders = useQuery({
    queryKey: ["orders", "open"],
    queryFn: () => api.orders.list({ status: "Open", limit: 50 }),
    enabled: resolved.data?.type === "material",
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["qr-resolve", routeToken] });
    queryClient.invalidateQueries({ queryKey: ["materials"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["movements"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
  };

  const movementMutation = useMutation({
    mutationFn: (payload) => api.movements.create(payload),
    onSuccess: (res) => {
      setSuccessInfo({
        title: res.replayed ? "Already recorded (idempotent)" : `${mode} confirmed`,
        detail: `${res.material.name} balance is now ${res.material.stock} ${res.material.unit}`,
      });
      toast.success(`Updated ${res.material.name}`);
      setIdemKey(createIdempotencyKey("scan"));
      invalidateAll();
    },
    onError: (err) => {
      // Keep the same idempotencyKey on network/transient errors so retries are safe
      if (err.status && err.status < 500) {
        setIdemKey(createIdempotencyKey("scan"));
      }
      toast.error(err.message);
    },
  });

  const issueOrderMutation = useMutation({
    mutationFn: ({ id, payload }) => api.orders.issueMaterials(id, payload),
    onSuccess: (res) => {
      setSuccessInfo({
        title: res.replayed ? "Already issued" : "BOM materials issued",
        detail: `${res.order.orderNumber} is now ${res.order.status}`,
      });
      toast.success(`Issued materials for ${res.order.orderNumber}`);
      setIdemKey(createIdempotencyKey("order"));
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const createOrderMutation = useMutation({
    mutationFn: (payload) => api.orders.create(payload),
    onSuccess: (res) => {
      toast.success(`Created ${res.order.orderNumber}`);
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleScanValue = (raw) => {
    const token = extractToken(raw);
    if (!token) return;
    navigate(`/scan/${token}`);
  };

  const resetScanner = () => {
    setSuccessInfo(null);
    navigate("/scan");
  };

  const entity = resolved.data;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Mobile QR terminal"
        title="QR Scanner"
        description="Scan any material, yantra, or order QR label for instant inbound, outbound, or BOM checks."
        action={
          routeToken ? (
            <SecondaryButton onClick={resetScanner}>
              <RotateCcw className="h-4 w-4" />
              Scan next
            </SecondaryButton>
          ) : null
        }
      />

      {!routeToken ? (
        <Panel className="space-y-5 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BubbleIcon icon={ScanLine} tone="sky" size="md" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Camera scanner</h2>
                <p className="text-xs text-slate-500">Point your camera at a Yantrika QR label.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SecondaryButton className="min-h-[36px] px-3 text-xs" onClick={() => setTorch((t) => !t)}>
                <Flashlight className="h-4 w-4" />
                {torch ? "Torch on" : "Torch"}
              </SecondaryButton>
              <SecondaryButton className="min-h-[36px] px-3 text-xs" onClick={() => setCameraActive((c) => !c)}>
                <Camera className="h-4 w-4" />
                {cameraActive ? "Pause" : "Start"}
              </SecondaryButton>
            </div>
          </div>

          {cameraActive ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
              <Scanner
                onScan={(codes) => {
                  const first = codes?.[0]?.rawValue;
                  if (first) handleScanValue(first);
                }}
                onError={() => {}}
                components={{ torch }}
                constraints={{ facingMode: "environment" }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center py-8 text-center">
              <LottieBadge type="qrScan" className="h-20 w-20" />
              <p className="mt-2 text-xs text-slate-500">Camera paused. Tap Start or enter a token manually below.</p>
            </div>
          )}

          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              handleScanValue(manualInput);
            }}
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Paste QR URL or 22-char token..."
              aria-label="Manual QR token"
              className="form-field flex-1"
            />
            <PrimaryButton type="submit">Resolve QR</PrimaryButton>
          </form>
        </Panel>
      ) : resolved.isLoading ? (
        <Panel className="flex flex-col items-center py-12">
          <LottieBadge type="spinner" className="h-16 w-16" />
          <p className="mt-3 text-sm font-semibold text-slate-500">Resolving QR token...</p>
        </Panel>
      ) : resolved.isError ? (
        <Panel className="space-y-4 p-6 text-center">
          <div className="form-error">{resolved.error.message}</div>
          <PrimaryButton onClick={resetScanner}>Back to scanner</PrimaryButton>
        </Panel>
      ) : successInfo ? (
        <Panel className="flex flex-col items-center space-y-4 p-8 text-center">
          <LottieBadge type="success" className="h-20 w-20" fallback={<CheckCircle2 className="h-12 w-12 text-emerald-500" />} />
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{successInfo.title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{successInfo.detail}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <SecondaryButton onClick={() => setSuccessInfo(null)}>Back to item</SecondaryButton>
            <PrimaryButton onClick={resetScanner}>Scan next QR</PrimaryButton>
          </div>
        </Panel>
      ) : entity?.type === "material" ? (
        <Panel className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Material · {entity.material.code}
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{entity.material.name}</h2>
              <p className="text-xs text-slate-500">
                {entity.material.specification} · {entity.material.warehouse}
              </p>
            </div>
            <div className="rounded-2xl bg-indigo-500/10 px-4 py-2 text-right">
              <span className="block text-[11px] font-semibold text-slate-500">Current stock</span>
              <span className="text-xl font-extrabold text-indigo-600 dark:text-indigo-300">
                {entity.material.stock} {entity.material.unit}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode("INBOUND")}
              className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-4 text-sm font-extrabold transition ${
                mode === "INBOUND"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400"
              }`}
            >
              <ArrowDownLeft className="h-5 w-5" />
              INBOUND
            </button>
            <button
              type="button"
              onClick={() => setMode("OUTBOUND")}
              className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-4 text-sm font-extrabold transition ${
                mode === "OUTBOUND"
                  ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400"
              }`}
            >
              <ArrowUpRight className="h-5 w-5" />
              OUTBOUND
            </button>
          </div>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const amount = Number(qty);
              if (!(amount > 0)) {
                toast.error("Enter a quantity greater than zero");
                return;
              }
              if (mode === "OUTBOUND" && amount > entity.material.stock) {
                toast.error(
                  `Cannot issue ${amount} ${entity.material.unit}. Only ${entity.material.stock} ${entity.material.unit} in stock.`,
                );
                return;
              }
              movementMutation.mutate({
                materialId: entity.material.id,
                type: mode,
                quantity: amount,
                orderId: orderId || null,
                note: note.trim(),
                idempotencyKey: idemKey,
              });
            }}
          >
            <label className="block">
              <span className="form-label">Quantity ({entity.material.unit})</span>
              <input
                type="number"
                step="any"
                min="0.0001"
                className="form-field text-lg font-bold"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="0"
                required
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="form-label">Order reference (optional)</span>
                <select className="form-field" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">None</option>
                  {(openOrders.data?.items || []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} · {o.yantra?.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="form-label">Note (optional)</span>
                <input
                  className="form-field"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Rack / batch / dealer note"
                />
              </label>
            </div>

            <PrimaryButton type="submit" disabled={movementMutation.isPending} className="w-full py-3 text-base">
              {movementMutation.isPending ? "Recording..." : `Confirm ${mode}`}
            </PrimaryButton>
          </form>

          {entity.material.recentMovements?.length ? (
            <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Recent movements</h3>
              <ul className="space-y-1.5 text-xs">
                {entity.material.recentMovements.slice(0, 5).map((m) => (
                  <li key={m.id} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>
                      {m.type} · {m.performedBy?.name}
                    </span>
                    <span className="font-bold">
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity} → {m.balanceAfter} {entity.material.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      ) : entity?.type === "yantra" ? (
        <Panel className="space-y-5 p-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Yantra · {entity.yantra.code}
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{entity.yantra.name}</h2>
            <p className="text-xs text-slate-500">{entity.yantra.size}</p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Bill of materials</h3>
            {entity.yantra.materials.map((m) => (
              <div
                key={m.materialId}
                className="flex items-center justify-between rounded-xl border border-slate-200/70 px-3 py-2 text-sm dark:border-slate-800"
              >
                <span className="font-semibold">{m.name}</span>
                <span className="text-xs text-slate-500">
                  {m.quantity} {m.unit}/unit · Stock: <strong>{m.stock}</strong>
                </span>
              </div>
            ))}
          </div>

          {hasTabAccess(user, "orders_create") ? (
            <form
              className="grid gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800 sm:grid-cols-[7rem_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                createOrderMutation.mutate({
                  yantraId: entity.yantra.id,
                  quantity: Number(orderQty),
                  customer: customer.trim() || "Walk-in customer",
                });
              }}
            >
              <input
                type="number"
                min="1"
                className="form-field"
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                aria-label="Order quantity"
                required
              />
              <input
                className="form-field"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Customer / batch reference"
                aria-label="Customer reference"
              />
              <PrimaryButton type="submit" disabled={createOrderMutation.isPending}>
                Create order
              </PrimaryButton>
            </form>
          ) : null}
        </Panel>
      ) : entity?.type === "order" ? (
        <Panel className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Order · {entity.order.orderNumber}
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                {entity.order.yantra?.name} × {entity.order.quantity}
              </h2>
              <p className="text-xs text-slate-500">
                Customer: {entity.order.customer} · Status: <strong>{entity.order.status}</strong>
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Material requirements</h3>
            {entity.order.requirements.map((req) => (
              <div
                key={req.materialId}
                className="flex items-center justify-between rounded-xl border border-slate-200/70 px-3 py-2 text-sm dark:border-slate-800"
              >
                <span className="font-semibold">{req.name}</span>
                <span className={req.shortage > 0 ? "font-bold text-rose-600" : "text-emerald-600"}>
                  Need {req.required} {req.unit} (In stock: {req.available})
                </span>
              </div>
            ))}
          </div>

          {!entity.order.materialsIssuedAt && ["Open", "In Production"].includes(entity.order.status) ? (
            <PrimaryButton
              className="w-full"
              disabled={issueOrderMutation.isPending}
              onClick={() =>
                issueOrderMutation.mutate({
                  id: entity.order.id,
                  payload: { idempotencyKey: idemKey, note: `Issued via QR for ${entity.order.orderNumber}` },
                })
              }
            >
              <PackageCheck className="h-4 w-4" />
              {issueOrderMutation.isPending ? "Issuing..." : "Bulk Outbound All BOM Materials"}
            </PrimaryButton>
          ) : (
            <p className="rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {entity.order.materialsIssuedAt ? "Materials already issued for this order." : `Order is ${entity.order.status}.`}
            </p>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
