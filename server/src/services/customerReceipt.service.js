import PDFDocument from "pdfkit";
import { Customer } from "../models/Customer.js";
import { CustomerOrder } from "../models/CustomerOrder.js";
import { ApiError } from "../utils/ApiError.js";

function fmtInr(amount) {
  return `Rs. ${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0)}`;
}

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export async function generateCustomerReceiptPdf(customerId, { from, to, orderId } = {}) {
  const customer = await Customer.findById(customerId).lean();
  if (!customer) throw ApiError.notFound("Customer not found");

  const orderFilter = { customer: customer._id, status: { $ne: "cancelled" } };
  if (orderId) orderFilter._id = orderId;
  if (from || to) {
    orderFilter.createdAt = {};
    if (from) orderFilter.createdAt.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      orderFilter.createdAt.$lte = end;
    }
  }

  const orders = await CustomerOrder.find(orderFilter).sort({ createdAt: 1 }).lean();

  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));

  const donePromise = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = 40;
  const right = 555;
  const width = right - left;

  const drawHeader = () => {
    doc.rect(left, 36, width, 54).fill("#1e1b4b");
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(18).text("YANTRIKA", left + 16, 48);
    doc.font("Helvetica").fontSize(9).fillColor("#c7d2fe").text("Customer Statement & Order Receipt", left + 16, 70);
    doc.font("Helvetica").fontSize(9).fillColor("#e0e7ff").text(`Generated: ${fmtDate(new Date())}`, left, 56, { width: width - 16, align: "right" });
    doc.fillColor("#0f172a");
  };

  drawHeader();

  // Customer info box
  let y = 104;
  doc.roundedRect(left, y, width, 66, 6).fillAndStroke("#f8fafc", "#e2e8f0");
  doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(11).text(customer.name, left + 12, y + 10);
  doc.font("Helvetica").fontSize(9).fillColor("#475569");
  const line2 = [customer.phone ? `Phone: ${customer.phone}` : "", customer.email ? `Email: ${customer.email}` : "", customer.gstin ? `GSTIN: ${customer.gstin}` : ""]
    .filter(Boolean)
    .join("   |   ");
  doc.text(line2 || "No contact details on file", left + 12, y + 27);
  doc.text(customer.address ? `Address: ${customer.address}` : "Address: —", left + 12, y + 42, { width: width - 24 });
  y += 80;

  const cols = [
    { label: "Item", x: left + 6, w: 155, align: "left" },
    { label: "Unit", x: left + 164, w: 42, align: "left" },
    { label: "Ordered", x: left + 208, w: 50, align: "right" },
    { label: "Delivered", x: left + 260, w: 54, align: "right" },
    { label: "Pending", x: left + 316, w: 50, align: "right" },
    { label: "Rate", x: left + 368, w: 70, align: "right" },
    { label: "Amount", x: left + 440, w: 70, align: "right" },
  ];

  const drawTableHeader = (currY) => {
    doc.rect(left, currY, width, 20).fill("#e0e7ff");
    doc.fillColor("#1e1b4b").font("Helvetica-Bold").fontSize(8);
    for (const c of cols) {
      doc.text(c.label, c.x, currY + 6, { width: c.w, align: c.align });
    }
    return currY + 22;
  };

  const ensureSpace = (needed, repeatTableHeader = false) => {
    if (y + needed > 775) {
      doc.addPage();
      y = 44;
      if (repeatTableHeader) {
        y = drawTableHeader(y);
      }
    }
  };

  let grandTotal = 0;
  let grandDelivered = 0;
  let grandPending = 0;

  if (orders.length === 0) {
    doc.font("Helvetica").fontSize(10).fillColor("#64748b").text("No active orders found for this customer.", left, y + 10);
    y += 40;
  }

  for (const order of orders) {
    ensureSpace(70, false);

    doc.roundedRect(left, y, width, 24, 4).fill("#f1f5f9");
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(9.5).text(`${order.orderNo}`, left + 10, y + 7);
    doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(`Date: ${fmtDate(order.createdAt)}`, left + 115, y + 7);
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#4338ca").text(`Status: ${String(order.status).toUpperCase()}`, left, y + 7, { width: width - 10, align: "right" });
    y += 28;

    y = drawTableHeader(y);

    let orderPendingVal = 0;
    for (const item of order.items) {
      ensureSpace(24, true);
      const pend = Math.max(0, (item.orderedQty || 0) - (item.deliveredQty || 0));
      const amt = (item.orderedQty || 0) * (item.rate || 0);
      orderPendingVal += pend * (item.rate || 0);

      doc.font("Helvetica").fontSize(8.5).fillColor("#0f172a");
      doc.text(item.name, cols[0].x, y + 4, { width: cols[0].w, align: "left", ellipsis: true });
      doc.text(item.unit || "pcs", cols[1].x, y + 4, { width: cols[1].w, align: "left" });
      doc.text(String(item.orderedQty), cols[2].x, y + 4, { width: cols[2].w, align: "right" });
      doc.text(String(item.deliveredQty), cols[3].x, y + 4, { width: cols[3].w, align: "right" });
      doc.fillColor(pend > 0 ? "#be123c" : "#047857").text(String(pend), cols[4].x, y + 4, { width: cols[4].w, align: "right" });
      doc.fillColor("#0f172a").text(fmtInr(item.rate), cols[5].x, y + 4, { width: cols[5].w, align: "right" });
      doc.font("Helvetica-Bold").text(fmtInr(amt), cols[6].x, y + 4, { width: cols[6].w, align: "right" });

      y += 20;
      doc.moveTo(left, y).lineTo(right, y).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
    }

    ensureSpace(26, false);
    const ordTotal = order.totalAmount || 0;
    const ordDel = order.deliveredAmount || 0;
    grandTotal += ordTotal;
    grandDelivered += ordDel;
    grandPending += orderPendingVal;

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#334155");
    doc.text(
      `Order Total: ${fmtInr(ordTotal)}   |   Delivered: ${fmtInr(ordDel)}   |   Pending: ${fmtInr(orderPendingVal)}`,
      left,
      y + 6,
      { width: width - 6, align: "right" },
    );
    y += 26;
  }

  ensureSpace(76, false);
  y += 6;
  doc.roundedRect(left, y, width, 64, 6).fillAndStroke("#eef2ff", "#c7d2fe");
  doc.fillColor("#1e1b4b").font("Helvetica-Bold").fontSize(10).text("GRAND SUMMARY", left + 14, y + 12);
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#0f172a").text(`Grand Total: ${fmtInr(grandTotal)}`, left, y + 12, { width: width - 14, align: "right" });
  doc.font("Helvetica").fontSize(9.5).fillColor("#047857").text(`Delivered Value: ${fmtInr(grandDelivered)}`, left, y + 30, { width: width - 14, align: "right" });
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#be123c").text(`Pending Value: ${fmtInr(grandPending)}`, left, y + 45, { width: width - 14, align: "right" });

  doc.end();
  const buffer = await donePromise;
  const safeName = customer.name.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "customer";
  const dateStr = new Date().toISOString().slice(0, 10);
  return { buffer, filename: `receipt-${safeName}-${dateStr}.pdf` };
}
