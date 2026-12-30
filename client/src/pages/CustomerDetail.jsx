import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowLeft, ChevronDown, ChevronUp, Download, MapPin, Plus, Printer, Truck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { CustomerOrderModal } from "../components/CustomerOrderModal.jsx";
import { DeliverOrderModal } from "../components/DeliverOrderModal.jsx";
import { PageHeader, Panel, PrimaryButton, SecondaryButton } from "../components/PageHeader.jsx";
import { ShippingLabelModal } from "../components/ShippingLabelModal.jsx";
import { PageSkeleton } from "../components/Skeleton.jsx";
import { api } from "../services/api.js";
import { handleCustomerReceiptPdf } from "../utils/receiptPdf.js";
import { cleanUnit, formatInr } from "../utils/sound.js";

const BADGE_STYLE = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  partial: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

export default function CustomerDetail() {
  const { id } = useParams();
  const [expandedId, setExpandedId] = useState(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [deliverOrder, setDeliverOrder] = useState(null);
  const [labelOrder, setLabelOrder] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["customer-detail", id],
    queryFn: () => api.customers.get(id),
  });

  const runReceipt = async (orderId, orderNo, mode = "download") => {
    setDownloading(true);
    try {
      await handleCustomerReceiptPdf({
        customerId: id,
        customerName: data?.customer?.name,
        orderId,
        orderNo,
        mode,
      });
      if (mode === "download") toast.success("Receipt PDF downloaded");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6 form-error">{error.message}</div>;

  const { customer, summary, orders } = data;
  const stats = [
    { label: "Total Orders", value: summary.totalOrders },
    { label: "Ordered Qty", value: summary.totalOrderedQty },
    { label: "Delivered Qty", value: summary.deliveredQty },
    { label: "Pending Qty", value: summary.pendingQty },
    { label: "Total Amount", value: formatInr(summary.totalAmount) },
    { label: "Delivered Value", value: formatInr(summary.deliveredValue) },
    { label: "Pending Value", value: formatInr(summary.pendingValue) },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
      <Link to="/customers" className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Customers
      </Link>

      <PageHeader
        eyebrow="Customer Profile"
        title={customer.name}
        description={[customer.phone, customer.email, customer.gstin ? `GSTIN: ${customer.gstin}` : ""].filter(Boolean).join(" · ") || "No contact details"}
        action={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={() => runReceipt(undefined, undefined, "download")} disabled={downloading}>
              <Download className="h-4 w-4" />
              {downloading ? "Generating..." : "Download full receipt"}
            </SecondaryButton>
            <SecondaryButton onClick={() => runReceipt(undefined, undefined, "print")} disabled={downloading}>
              <Printer className="h-4 w-4" />
              Print full receipt
            </SecondaryButton>
            <SecondaryButton onClick={() => setLabelOrder({ customer, order: null })}>
              <MapPin className="h-4 w-4" />
              Shipping Label
            </SecondaryButton>
            <PrimaryButton onClick={() => setShowNewOrder(true)}>
              <Plus className="h-4 w-4" />
              New order for this customer
            </PrimaryButton>
          </div>
        }
      />

      {(customer.addresses?.length || customer.address) ? (
        <div className="flex flex-wrap gap-2">
          {(customer.addresses?.length ? customer.addresses : [{ label: "Primary", address: customer.address }]).map((a, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
            >
              <strong className="text-indigo-600 dark:text-indigo-400">{a.label || "Address"}:</strong>
              <span>{a.address}</span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <Panel key={s.label} className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{s.label}</p>
            <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">{s.value}</p>
          </Panel>
        ))}
      </div>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Orders ({orders.length})</h2>
        </div>

        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {orders.map((ord) => {
            const expanded = expandedId === ord.id;
            const canDeliver =
              (ord.status === "pending" || ord.status === "partial") && ord.items.some((it) => it.availableQty > 0);
            return (
              <div key={ord.id} className="p-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : ord.id)}
                    className="flex items-center gap-3 text-left"
                  >
                    {expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                    <div>
                      <span className="font-mono font-extrabold text-indigo-600 dark:text-indigo-400">{ord.orderNo}</span>
                      {ord.invoiceNumber ? (
                        <span className="ml-1.5 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          POS · {ord.invoiceNumber}
                        </span>
                      ) : null}
                      <span className="ml-2 text-xs text-slate-500">{new Date(ord.createdAt).toLocaleDateString("en-IN")}</span>
                      <p className="text-xs text-slate-500">
                        Total: <strong>{formatInr(ord.totalAmount)}</strong> · Delivered: {formatInr(ord.deliveredAmount)}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${BADGE_STYLE[ord.status] || ""}`}>
                      {ord.status}
                    </span>
                    {ord.status !== "cancelled" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => runReceipt(ord.id, ord.orderNo, "download")}
                          disabled={downloading}
                          title={`Download ${ord.orderNo} receipt PDF`}
                          aria-label={`Download ${ord.orderNo} receipt`}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => runReceipt(ord.id, ord.orderNo, "print")}
                          disabled={downloading}
                          title={`Print ${ord.orderNo} receipt`}
                          aria-label={`Print ${ord.orderNo} receipt`}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setLabelOrder({ customer, order: ord })}
                          title={`Shipping label for ${ord.orderNo}`}
                          aria-label={`Shipping label for ${ord.orderNo}`}
                          className="rounded-xl border border-slate-200 p-2 text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : null}
                    {canDeliver ? (
                      <PrimaryButton
                        className="min-h-[34px] px-3 py-1 text-xs"
                        onClick={() => setDeliverOrder({ ...ord, customer })}
                      >
                        <Truck className="h-3.5 w-3.5" />
                        Deliver
                      </PrimaryButton>
                    ) : null}
                  </div>
                </div>

                {expanded ? (
                  <div className="mt-4 space-y-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                          <tr>
                            <th className="py-2 pr-3 font-semibold">Item</th>
                            <th className="py-2 px-2 text-right font-semibold">Ordered</th>
                            <th className="py-2 px-2 text-right font-semibold">Delivered</th>
                            <th className="py-2 px-2 text-right font-semibold">Pending</th>
                            <th className="py-2 px-2 text-right font-semibold">Rate</th>
                            <th className="py-2 pl-2 text-right font-semibold">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                          {ord.items.map((it) => {
                            const unit = cleanUnit(it.unit);
                            return (
                              <tr key={it.id}>
                                <td className="py-2 pr-3 font-semibold">{it.name}</td>
                                <td className="py-2 px-2 text-right">
                                  {it.orderedQty} {unit}
                                </td>
                                <td className="py-2 px-2 text-right text-emerald-600 font-bold">
                                  {it.deliveredQty} {unit}
                                </td>
                                <td className="py-2 px-2 text-right text-amber-600 font-bold">
                                  {it.pendingQty} {unit}
                                </td>
                                <td className="py-2 px-2 text-right">{formatInr(it.rate)}</td>
                                <td className="py-2 pl-2 text-right font-bold">{formatInr(it.amount)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {ord.items.some((it) => (it.deliveries || []).length > 0) ? (
                      <div className="border-t border-slate-200/70 pt-3 dark:border-slate-800">
                        <p className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">Delivery History</p>
                        <div className="space-y-1">
                          {ord.items.flatMap((it) =>
                            (it.deliveries || []).map((d) => (
                              <div key={d.id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                                <span>
                                  <strong>{it.name}</strong>: +{d.qty} {cleanUnit(it.unit)} {d.note ? `(${d.note})` : ""}
                                </span>
                                <span className="text-slate-400">
                                  {d.deliveredByName || "Staff"} · {new Date(d.date).toLocaleString("en-IN")}
                                </span>
                              </div>
                            )),
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {orders.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No orders yet for this customer.</p>
          ) : null}
        </div>
      </Panel>

      {showNewOrder ? (
        <CustomerOrderModal
          fixedCustomerId={customer.id}
          fixedCustomerName={customer.name}
          onClose={() => setShowNewOrder(false)}
        />
      ) : null}

      {deliverOrder ? <DeliverOrderModal order={deliverOrder} onClose={() => setDeliverOrder(null)} /> : null}
      {labelOrder ? (
        <ShippingLabelModal customer={labelOrder.customer} order={labelOrder.order} onClose={() => setLabelOrder(null)} />
      ) : null}
    </div>
  );
}
