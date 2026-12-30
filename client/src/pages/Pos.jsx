import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Barcode, Camera, CheckCircle2, Minus, Plus, Printer, ShoppingCart, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CameraBarcodeModal } from "../components/CameraBarcodeModal.jsx";
import { LottieBadge } from "../components/LottieBadge.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { api, createIdempotencyKey } from "../services/api.js";
import { beepError, beepSuccess, formatInr } from "../utils/sound.js";

export default function Pos() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const scanRef = useRef(null);
  const qtyRefs = useRef({});
  const focusKeyRef = useRef(null);

  const [scanInput, setScanInput] = useState("");
  const [showCamera, setShowCamera] = useState(false);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState("flat");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey("sale"));
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptMode, setReceiptMode] = useState("80mm");
  const [selectedProductBarcode, setSelectedProductBarcode] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  const productsQuery = useQuery({
    queryKey: ["yantras", "pos-products"],
    queryFn: () => api.yantras.list({ limit: 100 }),
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "pos-customers"],
    queryFn: () => api.customers.list({ limit: 100 }),
    retry: false,
  });

  const recentSales = useQuery({
    queryKey: ["sales", "pos-recent"],
    queryFn: () => api.sales.list({ limit: 6 }),
  });

  const handleBarcode = useCallback(async (raw) => {
    const code = raw.trim();
    if (!code) return;
    setScanInput("");
    setCompletedSale(null);

    try {
      const res = await api.barcode.resolve(code);
      if (res.type === "order") {
        const ord = res.item;
        if (ord.status !== "Completed") {
          beepError();
          toast.error(`Order ${ord.orderNumber} is ${ord.status}. Complete production before dispatching in POS.`);
          return;
        }
        const yRes = await api.yantras.get(ord.yantraId);
        const yItem = yRes?.yantra;
        if (!yItem || (yItem.stock ?? 0) < ord.quantity) {
          beepError();
          toast.error(`Not enough finished stock to dispatch ${ord.orderNumber} (${ord.quantity} pcs needed).`);
          return;
        }
        beepSuccess();
        const linkedCustomer = ord.customerOrder?.customer;
        if (linkedCustomer) {
          setSelectedCustomerId(linkedCustomer.id);
          setCustomerName(linkedCustomer.name);
          setCustomerPhone(linkedCustomer.phone || "");
        } else if (ord.customer) {
          // Older orders carry the customer only as text: "Name (phone)".
          const [, name, phone] = ord.customer.match(/^(.*?)\s*\((\+?[\d\s-]{7,})\)/) || [null, ord.customer, ""];
          setSelectedCustomerId("");
          setCustomerName(name);
          setCustomerPhone(phone);
        }
        // Replaces any loose line of the same product: a bill holds each product once.
        setCart((prev) => [
          ...prev.filter((c) => c.itemId !== yItem.id),
          {
            itemType: "Yantra",
            itemId: yItem.id,
            barcode: yItem.barcode,
            name: `${yItem.name} (${ord.orderNumber})`,
            unit: "pcs",
            stock: yItem.stock,
            unitPrice: yItem.sellingPrice ?? 0,
            taxPercent: yItem.taxPercent ?? 0,
            image: yItem.image,
            qty: ord.quantity,
            productionOrderId: ord.id,
          },
        ]);
        toast.success(`Loaded ${ord.orderNumber} for dispatch billing`);
        return;
      }
      if (res.type === "material") {
        beepError();
        toast.error(`${res.item.name} is a raw material (buy-only). Scan a finished product (PRD-...) barcode to sell.`);
        return;
      }
      const { item, itemType } = res;
      if ((item.stock ?? 0) <= 0) {
        beepError();
        toast.error(`${item.name} is out of stock.`);
        return;
      }

      const key = `${itemType}-${item.id}`;
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.itemId === item.id && c.itemType === itemType);
        if (idx >= 0) {
          if (prev[idx].qty + 1 > item.stock) {
            beepError();
            toast.error(`Only ${item.stock} ${item.unit || "pcs"} of ${item.name} in stock.`);
            return prev;
          }
          beepSuccess();
          const next = [...prev];
          next[idx] = { ...next[idx], qty: next[idx].qty + 1, stock: item.stock };
          return next;
        }
        beepSuccess();
        return [
          ...prev,
          {
            itemType,
            itemId: item.id,
            barcode: item.barcode,
            name: item.name,
            unit: item.unit || "pcs",
            stock: item.stock,
            unitPrice: item.sellingPrice ?? 0,
            taxPercent: item.taxPercent ?? 0,
            image: item.image,
            qty: 1,
          },
        ];
      });
      focusKeyRef.current = key;
    } catch (err) {
      beepError();
      toast.error(err.message);
    }
  }, []);

  useBarcodeScanner({ onScan: handleBarcode, enabled: !showCamera });

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const line of cart) {
      const lineSub = line.unitPrice * line.qty;
      const lineTax = (lineSub * line.taxPercent) / 100;
      subtotal += lineSub;
      taxTotal += lineTax;
    }
    const gross = subtotal + taxTotal;
    const rawDisc = Math.max(0, Number(discount) || 0);
    const disc =
      discountType === "percent"
        ? Math.min(gross, (gross * Math.min(rawDisc, 100)) / 100)
        : Math.min(rawDisc, gross);
    return {
      subtotal,
      taxTotal,
      discount: disc,
      grandTotal: Math.max(0, gross - disc),
    };
  }, [cart, discount, discountType]);

  const saleMutation = useMutation({
    mutationFn: (payload) => api.sales.create(payload),
    onSuccess: (res) => {
      beepSuccess();
      setCompletedSale(res.sale);
      setCart([]);
      setDiscount("0");
      setCustomerName("");
      setCustomerPhone("");
      setSelectedCustomerId("");
      setIdemKey(createIdempotencyKey("sale"));
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["yantras"] });
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["customer-detail"] });
      queryClient.invalidateQueries({ queryKey: ["customer-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["movements"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`Invoice ${res.sale.invoiceNumber} completed`);
    },
    onError: (err) => {
      beepError();
      toast.error(err.message);
    },
  });

  const checkout = useCallback(() => {
    if (cart.length === 0 || saleMutation.isPending) return;
    saleMutation.mutate({
      ...(selectedCustomerId ? { customerId: selectedCustomerId } : {}),
      customerName: customerName.trim() || "Walk-in Customer",
      customerPhone: customerPhone.trim(),
      discount: Number(totals.discount.toFixed(2)),
      idempotencyKey: idemKey,
      lines: cart.map((c) => ({
        itemType: c.itemType,
        itemId: c.itemId,
        qty: Number(c.qty),
        ...(c.productionOrderId ? { productionOrderId: c.productionOrderId } : {}),
      })),
    });
  }, [cart, selectedCustomerId, customerName, customerPhone, totals.discount, idemKey, saleMutation]);

  useEffect(() => {
    const orderCode = searchParams.get("order");
    if (!orderCode) return;
    const timer = setTimeout(() => {
      setSearchParams({}, { replace: true });
      handleBarcode(orderCode);
    }, 0);
    return () => clearTimeout(timer);
  }, [searchParams, setSearchParams, handleBarcode]);

  useEffect(() => {
    const key = focusKeyRef.current;
    if (!key) return;
    focusKeyRef.current = null;
    const el = qtyRefs.current[key];
    if (el) {
      el.focus();
      el.select();
    }
  }, [cart]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "F2") {
        e.preventDefault();
        scanRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        checkout();
      } else if (e.key === "Escape" && !showCamera) {
        setCart([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [checkout, showCamera]);

  const updateQty = (idx, nextQty) => {
    setCart((prev) => {
      const item = prev[idx];
      if (!item) return prev;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      if (nextQty > item.stock) {
        beepError();
        toast.error(`Only ${item.stock} ${item.unit} available`);
        return prev;
      }
      const next = [...prev];
      next[idx] = { ...item, qty: nextQty };
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <div className="no-print">
        <PageHeader
          eyebrow="Billing & Stock OUT"
          title="Point of Sale (POS)"
          description="Shortcuts: F2 focus scan · F9 checkout · Esc clear cart · +/- adjust quantity."
          action={
            <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Scanner ready
            </div>
          }
        />
      </div>

      {completedSale ? (
        <Panel className="space-y-5 p-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/70 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <LottieBadge type="success" className="h-14 w-14" fallback={<CheckCircle2 className="h-8 w-8 text-emerald-500" />} />
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Invoice {completedSale.invoiceNumber} Saved
                </h2>
                <p className="text-xs text-slate-500">Grand Total: {formatInr(completedSale.grandTotal)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                className="form-field w-auto min-w-[155px]"
                value={receiptMode}
                onChange={(e) => setReceiptMode(e.target.value)}
                aria-label="Receipt layout"
              >
                <option value="80mm">Thermal 80 mm</option>
                <option value="a4">A4 Invoice</option>
              </select>
              <SecondaryButton onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print receipt
              </SecondaryButton>
              <PrimaryButton onClick={() => { setCompletedSale(null); scanRef.current?.focus(); }}>
                New sale
              </PrimaryButton>
            </div>
          </div>

          <div
            className={`mx-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 ${
              receiptMode === "80mm" ? "max-w-[80mm] text-xs" : "max-w-2xl text-sm"
            }`}
          >
            <div className="text-center">
              <h3 className="text-base font-extrabold tracking-widest">YANTRIKA</h3>
              <p className="text-[11px] text-slate-500">Tax Invoice · {completedSale.invoiceNumber}</p>
              <p className="text-[11px] text-slate-500">{new Date(completedSale.createdAt).toLocaleString("en-IN")}</p>
              <p className="mt-1 text-xs font-semibold">Customer: {completedSale.customerName}</p>
            </div>
            <div className="my-3 border-y border-dashed border-slate-300 py-2 space-y-1.5">
              {completedSale.lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span>
                    {l.name} × {l.qty}
                  </span>
                  <span className="font-semibold">{formatInr(l.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-right">
              <p>Subtotal: {formatInr(completedSale.subtotal)}</p>
              <p>GST: {formatInr(completedSale.taxTotal)}</p>
              {completedSale.discount > 0 ? <p>Discount: -{formatInr(completedSale.discount)}</p> : null}
              <p className="text-base font-extrabold">Total: {formatInr(completedSale.grandTotal)}</p>
            </div>
            <div className="mt-4 flex flex-col items-center">
              <img
                src={api.barcode.imageUrl("sale", completedSale.id, "svg")}
                alt=""
                className="hidden"
              />
              <p className="font-mono text-xs font-bold tracking-widest">{completedSale.invoiceNumber}</p>
            </div>
          </div>
        </Panel>
      ) : (
        <div className="no-print grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <Panel className="space-y-3 p-4">
              <form
                className="flex flex-col gap-2.5 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleBarcode(scanInput);
                }}
              >
                <div className="relative flex flex-1 items-center">
                  <Barcode className="pointer-events-none absolute left-3.5 h-5 w-5 text-indigo-500" />
                  <input
                    ref={scanRef}
                    autoFocus
                    data-barcode-input="true"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Scan product or order barcode (F2) or type + Enter..."
                    aria-label="Scan product barcode"
                    className="form-field pl-11 text-base font-semibold"
                  />
                </div>
                <PrimaryButton type="submit">Add</PrimaryButton>
                <SecondaryButton onClick={() => setShowCamera(true)}>
                  <Camera className="h-4 w-4" />
                </SecondaryButton>
              </form>

              {(productsQuery.data?.items || []).length > 0 ? (
                <div className="flex flex-col gap-2 border-t border-slate-200/70 pt-3 sm:flex-row sm:items-center dark:border-slate-800">
                  <select
                    className="form-field flex-1 text-xs"
                    value={selectedProductBarcode}
                    onChange={(e) => setSelectedProductBarcode(e.target.value)}
                    aria-label="Select product to add"
                  >
                    <option value="">-- Or pick any product to add to bill --</option>
                    {(productsQuery.data?.items || []).map((p) => (
                      <option key={p.id} value={p.barcode} disabled={(p.stock ?? 0) <= 0}>
                        {p.name} ({p.barcode}) — {formatInr(p.sellingPrice ?? 0)} · Stock: {p.stock ?? 0} pcs
                      </option>
                    ))}
                  </select>
                  <SecondaryButton
                    disabled={!selectedProductBarcode}
                    onClick={() => {
                      if (!selectedProductBarcode) return;
                      handleBarcode(selectedProductBarcode);
                      setSelectedProductBarcode("");
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add product
                  </SecondaryButton>
                </div>
              ) : null}
            </Panel>

            <Panel className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <ShoppingCart className="h-4 w-4 text-indigo-500" />
                  Cart ({cart.length})
                </h2>
                {cart.length ? (
                  <button type="button" onClick={() => setCart([])} className="text-xs font-semibold text-rose-600 hover:underline">
                    Clear (Esc)
                  </button>
                ) : null}
              </div>

              {cart.length ? (
                <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                  {cart.map((line, idx) => (
                    <div key={`${line.itemType}-${line.itemId}`} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{line.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatInr(line.unitPrice)} + {line.taxPercent}% GST · Stock: {line.stock} {line.unit}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateQty(idx, line.qty - 1)}
                          className="rounded-xl border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          ref={(el) => {
                            qtyRefs.current[`${line.itemType}-${line.itemId}`] = el;
                          }}
                          type="number"
                          min="1"
                          max={line.stock}
                          value={line.qty}
                          aria-label={`Quantity for ${line.name}`}
                          onChange={(e) => updateQty(idx, Number(e.target.value) || 0)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              scanRef.current?.focus();
                            }
                          }}
                          className="form-field w-20 text-center font-extrabold"
                        />
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          onClick={() => updateQty(idx, line.qty + 1)}
                          className="rounded-xl border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="w-24 text-right font-extrabold text-slate-900 dark:text-white">
                        {formatInr(line.unitPrice * line.qty * (1 + line.taxPercent / 100))}
                      </div>

                      <button
                        type="button"
                        aria-label={`Remove ${line.name}`}
                        onClick={() => updateQty(idx, 0)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <LottieBadge type="barcodeScan" className="h-16 w-16" />
                  <p className="mt-2 text-sm text-slate-500">Scan an item barcode to start billing.</p>
                </div>
              )}
            </Panel>
          </div>

          <Panel className="h-fit space-y-4 p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Bill summary</h2>
            {(customersQuery.data?.items || []).length > 0 ? (
              <label className="block">
                <span className="form-label">Select Customer (optional)</span>
                <select
                  className="form-field text-xs"
                  value={selectedCustomerId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedCustomerId(cid);
                    const found = (customersQuery.data?.items || []).find((c) => c.id === cid);
                    setCustomerName(found?.name || "");
                    setCustomerPhone(found?.phone || "");
                  }}
                >
                  <option value="">-- Walk-in / New customer --</option>
                  {selectedCustomerId && !(customersQuery.data?.items || []).some((c) => c.id === selectedCustomerId) ? (
                    <option value={selectedCustomerId}>{customerName}</option>
                  ) : null}
                  {(customersQuery.data?.items || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="block">
              <span className="form-label">Customer / Dealer name</span>
              <input className="form-field" value={customerName} onChange={(e) => { setCustomerName(e.target.value); setSelectedCustomerId(""); }} placeholder="Walk-in Customer" />
            </label>
            <label className="block">
              <span className="form-label">Phone (optional)</span>
              <input className="form-field" value={customerPhone} onChange={(e) => { setCustomerPhone(e.target.value); setSelectedCustomerId(""); }} placeholder="+91 ..." />
            </label>
            <p className="text-xs text-slate-500">
              {selectedCustomerId
                ? "This bill will be added to the selected customer's orders."
                : "New customers are saved to Customers at checkout. A known phone number adds the bill to that customer."}
            </p>
            <div className="block">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="form-label mb-0">
                  Discount {discountType === "percent" ? "(%)" : "(INR)"}
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 text-xs dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setDiscountType("flat")}
                    className={`rounded-lg px-2.5 py-1 font-bold transition ${
                      discountType === "flat"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    ₹ Flat
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountType("percent")}
                    className={`rounded-lg px-2.5 py-1 font-bold transition ${
                      discountType === "percent"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    % Percent
                  </button>
                </div>
              </div>
              <input
                type="number"
                min="0"
                max={discountType === "percent" ? "100" : undefined}
                step="any"
                className="form-field"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 border-t border-slate-200/70 pt-3 text-sm dark:border-slate-800">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatInr(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>GST</span>
                <span>{formatInr(totals.taxTotal)}</span>
              </div>
              {totals.discount > 0 ? (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount {discountType === "percent" ? `(${discount}%)` : ""}</span>
                  <span>-{formatInr(totals.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                <span>Grand Total</span>
                <span>{formatInr(totals.grandTotal)}</span>
              </div>
            </div>

            <PrimaryButton
              className="w-full py-3.5 text-base"
              disabled={cart.length === 0 || saleMutation.isPending}
              onClick={checkout}
            >
              {saleMutation.isPending ? "Processing..." : "Checkout (F9)"}
            </PrimaryButton>
          </Panel>
        </div>
      )}

      {showCamera ? <CameraBarcodeModal onDetected={handleBarcode} onClose={() => setShowCamera(false)} /> : null}

      <Panel className="no-print overflow-hidden">
        <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent POS Invoices &amp; Order Dispatches</h2>
        </div>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {(recentSales.data?.items || []).map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{s.invoiceNumber}</span>
                <span className="ml-2 font-semibold">{s.customerName}</span>
                <span className="ml-2 text-slate-400">· {new Date(s.createdAt).toLocaleString("en-IN")}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(s.lines || []).map((l, i) => (
                  <span key={i} className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold dark:bg-slate-800">
                    {l.name} × {l.qty}
                  </span>
                ))}
                <span className="font-extrabold text-slate-900 dark:text-white">{formatInr(s.grandTotal)}</span>
              </div>
            </div>
          ))}
          {(recentSales.data?.items || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No previous POS bills yet.</p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
