import { useState } from "react";
import toast from "react-hot-toast";
import { Printer, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { Modal } from "./Modal.jsx";
import { PrimaryButton, SecondaryButton } from "./PageHeader.jsx";

export function QrLabelModal({ entityType, id, code, name, subtitle, onClose }) {
  const { isAdmin } = useAuth();
  const [version, setVersion] = useState(0);
  const [regenerating, setRegenerating] = useState(false);

  const src = `${api.qrImageUrl(entityType, id, "png")}&v=${version}`;

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await api.qr.regenerateEntity(entityType, id);
      setVersion((v) => v + 1);
      toast.success("QR token rotated. Previous printed labels are now invalid.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <Modal title="Printable QR Label" description="Encodes only a secure 128-bit scan URL." onClose={onClose} size="max-w-sm">
      <div className="print-card flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
          Yantrika · {entityType}
        </span>
        <img
          src={src}
          alt={`QR code for ${name}`}
          className="my-4 h-48 w-48 rounded-xl border border-slate-100 bg-white p-2"
        />
        <p className="text-base font-extrabold text-slate-900 dark:text-white">{name}</p>
        <p className="mt-0.5 font-mono text-xs font-semibold text-slate-500">{code}</p>
        {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
      </div>

      <div className="no-print mt-5 flex flex-wrap items-center justify-end gap-2">
        {isAdmin ? (
          <SecondaryButton onClick={handleRegenerate} disabled={regenerating}>
            <RefreshCw className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} />
            Rotate QR
          </SecondaryButton>
        ) : null}
        <PrimaryButton onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print label
        </PrimaryButton>
      </div>
    </Modal>
  );
}
