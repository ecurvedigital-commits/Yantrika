import { useState } from "react";
import { MapPin, Package, Phone, Printer } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";
import { cleanUnit, formatInr } from "../utils/sound.js";

function formatFullAddress(addr) {
  if (!addr) return "";
  if (addr.line1 || addr.city || addr.state || addr.pincode) {
    return [
      addr.line1,
      addr.city,
      addr.state && addr.pincode ? `${addr.state} - ${addr.pincode}` : addr.state || addr.pincode,
      addr.country,
    ]
      .filter(Boolean)
      .join(", ");
  }
  return addr.address || "";
}

export function ShippingLabelModal({ customer, order = null, onClose }) {
  const addressList =
    Array.isArray(customer?.addresses) && customer.addresses.length > 0
      ? customer.addresses
      : customer?.address
        ? [{ label: "Primary", address: customer.address }]
        : [{ label: "Primary", address: "No address saved" }];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeAddr = addressList[selectedIdx] || addressList[0];
  const formattedAddr = formatFullAddress(activeAddr);

  const printCard = () => {
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Shipping Label - ${customer?.name || "Customer"}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 16px; background: #fff; color: #0f172a; }
    .card { width: 100mm; max-width: 100%; border: 2px solid #0f172a; border-radius: 8px; overflow: hidden; }
    .head { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; padding: 10px 14px; }
    .brand { font-weight: 900; letter-spacing: 0.12em; font-size: 16px; }
    .tag { font-size: 11px; font-weight: 700; border: 1px solid #fff; padding: 2px 6px; border-radius: 4px; }
    .sec { padding: 10px 14px; border-bottom: 1px dashed #94a3b8; font-size: 12px; }
    .sec:last-child { border-bottom: 0; }
    .lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; margin-bottom: 4px; }
    .name { font-size: 15px; font-weight: 800; margin-bottom: 3px; }
    .addr { font-size: 12.5px; line-height: 1.45; }
    .pin { display: inline-block; margin-top: 6px; font-size: 13px; font-weight: 900; background: #f1f5f9; padding: 2px 8px; border-radius: 4px; border: 1px solid #cbd5e1; }
    .row { display: flex; justify-content: space-between; font-size: 11.5px; margin: 3px 0; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <span class="brand">YANTRIKA</span>
      <span class="tag">${order ? order.orderNo : "DISPATCH"}</span>
    </div>
    <div class="sec">
      <div class="lbl">Deliver To (${activeAddr?.label || "Primary"})</div>
      <div class="name">${customer?.name || "Customer"}</div>
      <div class="addr">${formattedAddr}</div>
      ${activeAddr?.pincode ? `<div class="pin">PIN: ${activeAddr.pincode}</div>` : ""}
      ${customer?.phone ? `<div style="margin-top:6px;font-weight:700;">Phone: ${customer.phone}</div>` : ""}
    </div>
    ${
      order
        ? `<div class="sec">
            <div class="lbl">Order Summary</div>
            ${(order.items || [])
              .map(
                (it) =>
                  `<div class="row"><span>${it.name}</span><strong>${it.orderedQty} ${cleanUnit(it.unit)}</strong></div>`,
              )
              .join("")}
            <div class="row" style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:4px;">
              <span>Order Total</span><strong>${formatInr(order.totalAmount)}</strong>
            </div>
          </div>`
        : ""
    }
    <div class="sec">
      <div class="lbl">Shipped From</div>
      <div style="font-size:11px;color:#334155;">Yantrika Workshop · Main Godown A</div>
    </div>
  </div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 60_000);
  };

  return (
    <Modal
      title="Shipping & Delivery Label"
      description="Flipkart / Amazon / Zomato style dispatch card ready for thermal or A4 printing."
      onClose={onClose}
      size="max-w-lg"
    >
      {addressList.length > 1 ? (
        <label className="mb-4 block">
          <span className="form-label">Select Delivery Address</span>
          <select
            className="form-field text-xs"
            value={selectedIdx}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
          >
            {addressList.map((a, idx) => (
              <option key={idx} value={idx}>
                {a.label || "Address"} — {formatFullAddress(a)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="overflow-hidden rounded-2xl border-2 border-slate-900 bg-white text-slate-900 shadow-md dark:border-slate-700">
        <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
          <span className="text-sm font-black tracking-[0.16em]">YANTRIKA</span>
          <span className="rounded-md border border-white/40 px-2 py-0.5 font-mono text-xs font-bold">
            {order ? order.orderNo : "DISPATCH CARD"}
          </span>
        </div>

        <div className="space-y-2 border-b border-dashed border-slate-300 p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Deliver To · {activeAddr?.label || "Primary"}
          </p>
          <p className="text-lg font-extrabold text-slate-900">{customer?.name}</p>
          <p className="flex items-start gap-1.5 text-sm leading-relaxed text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <span>{formattedAddr}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold text-slate-800">
            {activeAddr?.pincode ? (
              <span className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1">
                PIN: {activeAddr.pincode}
              </span>
            ) : null}
            {customer?.phone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-emerald-600" />
                {customer.phone}
              </span>
            ) : null}
          </div>
        </div>

        {order ? (
          <div className="space-y-1.5 border-b border-dashed border-slate-300 p-4 text-xs">
            <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <Package className="h-3.5 w-3.5" />
              Package Contents
            </p>
            {(order.items || []).map((it) => (
              <div key={it.id} className="flex justify-between">
                <span className="font-semibold text-slate-700">{it.name}</span>
                <span className="font-bold">
                  {it.orderedQty} {cleanUnit(it.unit)}
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-extrabold text-slate-900">
              <span>Order Value</span>
              <span>{formatInr(order.totalAmount)}</span>
            </div>
          </div>
        ) : null}

        <div className="bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
          From: <strong>Yantrika Workshop</strong> · Main Godown A
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Close</SecondaryButton>
        <PrimaryButton onClick={printCard}>
          <Printer className="h-4 w-4" />
          Print Shipping Label
        </PrimaryButton>
      </div>
    </Modal>
  );
}
