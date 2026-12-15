import { useState } from "react";
import toast from "react-hot-toast";
import { Barcode, Download, Printer, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { formatInr } from "../utils/sound.js";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";

export function BarcodeLabelModal({ itemType, id, code, barcode, name, spec, price, onClose, onUpdated }) {
  const { isStaff } = useAuth();
  const [size, setSize] = useState("50x25");
  const [copies, setCopies] = useState(1);
  const [currentBarcode, setCurrentBarcode] = useState(barcode);
  const [version, setVersion] = useState(0);
  const [generating, setGenerating] = useState(false);

  const normalizedType = itemType.toLowerCase();
  const isOrder = normalizedType === "order";
  const src = `${api.barcode.imageUrl(normalizedType, id, "svg")}&v=${version}`;
  const pngDownloadUrl = `${api.barcode.imageUrl(normalizedType, id, "png")}&v=${version}`;

  const handleGenerate = async (format) => {
    setGenerating(true);
    try {
      const res = await api.barcode.generate({ itemType, itemId: id, format });
      setCurrentBarcode(res.item.barcode);
      setVersion((v) => v + 1);
      toast.success(`Generated ${format} barcode: ${res.item.barcode}`);
      onUpdated?.(res.item);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const sizeClass =
    size === "38x25"
      ? "w-full max-w-[190px] print:w-[38mm] print:min-h-[25mm] p-2 print:p-1.5 text-[10px] print:text-[9px]"
      : size === "50x25"
        ? "w-full max-w-[230px] print:w-[50mm] print:min-h-[25mm] p-2.5 print:p-2 text-[11px] print:text-[10px]"
        : "w-full p-4 text-xs";

  return (
    <Modal title="Printable Barcode Label" description="Ready for thermal label printers (50x25mm, 38x25mm) or A4 sheets." onClose={onClose} size="max-w-3xl">
      <div className="no-print mb-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="form-label">Label size</span>
          <select className="form-field" value={size} onChange={(e) => setSize(e.target.value)}>
            <option value="50x25">50 × 25 mm (Thermal)</option>
            <option value="38x25">38 × 25 mm (Thermal)</option>
            <option value="a4">Standard A4 Card</option>
          </select>
        </label>
        <label className="block">
          <span className="form-label">Copies</span>
          <input
            type="number"
            min="1"
            max="60"
            className="form-field"
            value={copies}
            onChange={(e) => setCopies(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
          />
        </label>
      </div>

      <div className="print-grid grid max-h-[46vh] grid-cols-1 justify-items-center gap-3 overflow-y-auto rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:grid-cols-2 md:grid-cols-3 print:max-h-none print:overflow-visible print:border-0 print:bg-white print:p-0">
        {Array.from({ length: copies }).map((_, idx) => (
          <div
            key={idx}
            className={`print-card flex flex-col items-center justify-between rounded-xl border border-slate-300 bg-white text-center text-slate-900 ${sizeClass}`}
          >
            <p className="line-clamp-1 font-extrabold">{name}</p>
            {spec ? <p className="line-clamp-1 text-[0.85em] text-slate-500">{spec}</p> : null}
            <img src={src} alt={`Barcode ${currentBarcode}`} className="my-1 max-h-14 w-full max-w-full object-contain px-1" />
            <div className="flex w-full items-center justify-between gap-2 font-mono text-[0.85em] font-bold">
              <span>{code}</span>
              {price > 0 ? <span>{formatInr(price)}</span> : null}
            </div>
          </div>
        ))}
      </div>

      <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2">
        {isStaff && !isOrder ? (
          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={() => handleGenerate("CODE128")} disabled={generating}>
              <RefreshCw className={`h-3.5 w-3.5 ${generating ? "animate-spin" : ""}`} />
              New Code128
            </SecondaryButton>
            <SecondaryButton onClick={() => handleGenerate("EAN13")} disabled={generating}>
              <Barcode className="h-3.5 w-3.5" />
              New EAN-13
            </SecondaryButton>
          </div>
        ) : (
          <div />
        )}
        <div className="flex flex-wrap gap-2">
          <a href={pngDownloadUrl} download={`${currentBarcode || code}.png`}>
            <SecondaryButton>
              <Download className="h-4 w-4" />
              Save PNG
            </SecondaryButton>
          </a>
          <PrimaryButton onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print ({copies})
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}
