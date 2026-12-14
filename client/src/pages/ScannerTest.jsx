import { useCallback, useState } from "react";
import { Activity, Barcode, CheckCircle2, XCircle } from "lucide-react";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { PageHeader, Panel } from "../components/PageHeader.jsx";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner.js";
import { beepError, beepSuccess } from "../utils/sound.js";

export default function ScannerTest() {
  const [history, setHistory] = useState([]);

  const handleScan = useCallback((code, meta = { avgIntervalMs: 0, maxIntervalMs: 0, keyCount: code.length }) => {
    const passed = meta.keyCount >= 4 && meta.maxIntervalMs <= 30;
    if (passed) beepSuccess();
    else beepError();
    setHistory((prev) => [
      { id: `${Date.now()}-${Math.random()}`, code, ...meta, passed, at: new Date().toLocaleTimeString("en-IN") },
      ...prev.slice(0, 14),
    ]);
  }, []);

  useBarcodeScanner({ onScan: handleScan, maxDelayMs: 30, minLength: 4 });

  const latest = history[0];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
      <PageHeader
        eyebrow="Settings · Hardware Diagnostics"
        title="Scanner Test"
        description="Scan any barcode with your USB or Bluetooth HID scanner (no input box needs focus). Keystrokes under 30 ms apart pass as hardware scans."
        action={
          <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Listening globally (&lt;30 ms)
          </div>
        }
      />

      <Panel className="p-6">
        {latest ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <BubbleIcon
                icon={latest.passed ? CheckCircle2 : XCircle}
                tone={latest.passed ? "emerald" : "rose"}
                size="lg"
              />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Last Scanned Code</p>
                <p className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">{latest.code}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Avg interval: <strong>{latest.avgIntervalMs} ms</strong> · Max interval:{" "}
                  <strong>{latest.maxIntervalMs} ms</strong> · Keys: <strong>{latest.keyCount}</strong>
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold uppercase ${
                latest.passed
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
              }`}
            >
              {latest.passed ? "PASS (HID Scanner)" : "FAIL (Too slow)"}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center py-10 text-center">
            <BubbleIcon icon={Barcode} tone="indigo" size="lg" />
            <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">
              Waiting for hardware barcode scan...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Point your scanner at any barcode label and pull the trigger.
            </p>
          </div>
        )}
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200/70 px-5 py-3.5 dark:border-slate-800">
          <Activity className="h-4 w-4 text-indigo-500" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Scan Timing Log</h2>
        </div>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {history.map((item) => (
            <div key={item.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <div>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{item.code}</span>
                <span className="ml-3 text-xs text-slate-500">{item.at}</span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-500">
                  avg {item.avgIntervalMs}ms / max {item.maxIntervalMs}ms
                </span>
                <span className={`font-bold ${item.passed ? "text-emerald-600" : "text-rose-600"}`}>
                  {item.passed ? "PASS" : "FAIL"}
                </span>
              </div>
            </div>
          ))}
          {history.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No scans recorded in this session yet.</p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
