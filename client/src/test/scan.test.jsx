import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import Pos from "../pages/Pos.jsx";

vi.mock("../components/CameraBarcodeModal.jsx", () => ({
  CameraBarcodeModal: () => null,
}));

vi.mock("../components/LottieBadge.jsx", () => ({
  LottieBadge: () => <div data-testid="lottie-badge" />,
}));

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({ user: { id: "u1", role: "cashier", name: "Asha" }, isStaff: false, isAdmin: false }),
}));

const mockResolve = vi.fn();
const mockCreateSale = vi.fn();

vi.mock("../services/api.js", () => ({
  api: {
    barcode: {
      resolve: (...args) => mockResolve(...args),
      imageUrl: () => "/api/v1/barcode/image/order/1",
    },
    sales: { create: (...args) => mockCreateSale(...args) },
  },
  createIdempotencyKey: () => "sale:test-key-1234",
}));

function ScannerHarness({ onScan }) {
  useBarcodeScanner({ onScan, maxDelayMs: 30, minLength: 4 });
  return <input data-testid="normal-input" />;
}

describe("useBarcodeScanner hook", () => {
  it("detects fast hardware wedge keystrokes ending with Enter and ignores slow human typing", () => {
    const onScan = vi.fn();
    render(<ScannerHarness onScan={onScan} />);

    let now = 1000;
    const perfSpy = vi.spyOn(performance, "now").mockImplementation(() => now);

    // Fast wedge scan (< 10ms per char)
    for (const ch of ["2", "0", "0", "1", "2", "3"]) {
      now += 8;
      fireEvent.keyDown(window, { key: ch });
    }
    now += 8;
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith("200123", expect.objectContaining({ keyCount: 6 }));

    // Slow human typing (> 120ms per char) is ignored
    onScan.mockClear();
    for (const ch of ["9", "8", "7", "6"]) {
      now += 150;
      fireEvent.keyDown(window, { key: ch });
    }
    now += 150;
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onScan).not.toHaveBeenCalled();

    perfSpy.mockRestore();
  });
});

describe("POS Cart & Checkout flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("adds scanned product to cart, increments qty, blocks over-stock, and checks out", async () => {
    mockResolve.mockResolvedValue({
      type: "yantra",
      itemType: "Yantra",
      item: {
        id: "ytr-1",
        code: "YTR-001",
        barcode: "YNT-YTR-000001",
        name: "Om Yantra",
        unit: "pcs",
        stock: 2,
        sellingPrice: 1000,
        taxPercent: 12,
      },
    });
    mockCreateSale.mockResolvedValue({
      replayed: false,
      sale: {
        id: "s-1",
        invoiceNumber: "INV-001",
        customerName: "Walk-in Customer",
        createdAt: new Date().toISOString(),
        subtotal: 2000,
        taxTotal: 240,
        discount: 0,
        grandTotal: 2240,
        lines: [{ name: "Om Yantra", qty: 2, lineTotal: 2240 }],
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <Pos />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const input = screen.getByLabelText(/Scan product barcode/i);
    await userEvent.type(input, "YNT-YTR-000001{enter}");
    expect(await screen.findByText("Om Yantra")).toBeInTheDocument();

    // Scan again -> increments qty to 2
    await userEvent.type(input, "YNT-YTR-000001{enter}");
    expect(await screen.findByLabelText(/Quantity for Om Yantra/i)).toHaveValue(2);

    // Scan a 3rd time when stock is 2 -> stays at 2
    await userEvent.type(input, "YNT-YTR-000001{enter}");
    await waitFor(() => expect(screen.getByLabelText(/Quantity for Om Yantra/i)).toHaveValue(2));

    await userEvent.click(screen.getByRole("button", { name: /Checkout/i }));
    await waitFor(() => expect(mockCreateSale).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Invoice INV-001 Saved/i)).toBeInTheDocument();
  });
});
