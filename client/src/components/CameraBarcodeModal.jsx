import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { Modal } from "./Modal.jsx";

export function CameraBarcodeModal({ onDetected, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    let controls;
    let active = true;

    reader
      .decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (result && active) {
          onDetected(result.getText());
          onClose();
        }
      })
      .then((ctrl) => {
        if (!active) ctrl?.stop();
        else controls = ctrl;
      })
      .catch((err) => {
        if (active) setError(err?.message || "Camera unavailable. Use a USB/Bluetooth scanner or type the barcode.");
      });

    return () => {
      active = false;
      controls?.stop();
    };
  }, [onDetected, onClose]);

  return (
    <Modal title="Camera Barcode Fallback" description="Supports EAN-13, EAN-8, Code128, Code39, and UPC-A." onClose={onClose} size="max-w-md">
      {error ? (
        <div className="form-error">{error}</div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-slate-950">
          <video ref={videoRef} className="h-64 w-full object-cover" muted playsInline />
        </div>
      )}
    </Modal>
  );
}
