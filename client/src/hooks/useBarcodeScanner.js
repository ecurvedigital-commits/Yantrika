import { useEffect, useRef } from "react";

const IGNORED_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Escape"]);

/**
 * Hardware USB/Bluetooth keyboard-wedge barcode scanner listener.
 * Buffers fast keystrokes (< maxDelayMs apart, default 30 ms) and fires
 * onScan(code, timingMeta) on Enter. Slow human typing is ignored, and normal
 * form inputs are skipped unless marked with data-barcode-input="true".
 */
export function useBarcodeScanner({ onScan, enabled = true, maxDelayMs = 30, minLength = 4 }) {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    let buffer = "";
    let lastTime = 0;
    let intervals = [];

    const reset = () => {
      buffer = "";
      lastTime = 0;
      intervals = [];
    };

    const handleKeyDown = (event) => {
      const target = event.target;
      const tag = target?.tagName;
      const isEditable =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable;
      const isScanField = target?.getAttribute?.("data-barcode-input") === "true";

      if (isEditable && !isScanField) return;
      if (IGNORED_KEYS.has(event.key)) return;

      const now = performance.now();

      if (event.key === "Enter" || event.key === "Tab") {
        if (buffer.length >= minLength) {
          event.preventDefault();
          const scanned = buffer.trim();
          const avgIntervalMs = intervals.length
            ? Math.round((intervals.reduce((a, b) => a + b, 0) / intervals.length) * 10) / 10
            : 0;
          const maxIntervalMs = intervals.length ? Math.round(Math.max(...intervals) * 10) / 10 : 0;
          const keyCount = scanned.length;
          reset();
          if (scanned.length >= minLength) {
            onScanRef.current?.(scanned, { avgIntervalMs, maxIntervalMs, keyCount });
          }
        } else {
          reset();
        }
        return;
      }

      if (event.key.length !== 1) return;

      if (lastTime) {
        const delta = now - lastTime;
        if (delta > maxDelayMs) {
          buffer = event.key;
          intervals = [];
        } else {
          buffer += event.key;
          intervals.push(delta);
        }
      } else {
        buffer = event.key;
      }
      lastTime = now;
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [enabled, maxDelayMs, minLength]);
}
