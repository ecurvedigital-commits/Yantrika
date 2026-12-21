import { api } from "../services/api.js";

export async function handleCustomerReceiptPdf({ customerId, customerName = "customer", orderId, orderNo, mode = "download" }) {
  const url = api.customers.receiptUrl(customerId, orderId ? { orderId } : undefined);
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    throw new Error("Unable to generate receipt PDF");
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  if (mode === "print") {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.src = blobUrl;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(blobUrl, "_blank", "noopener");
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60_000);
    };
    document.body.appendChild(iframe);
    return;
  }

  const safeName = customerName.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "customer";
  const prefix = orderNo ? `receipt-${orderNo}` : `receipt-${safeName}`;
  const filename = `${prefix}-${new Date().toISOString().slice(0, 10)}.pdf`;
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(blobUrl);
}
