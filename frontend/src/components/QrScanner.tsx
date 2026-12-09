import { useEffect, useId, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

/** Camera QR reader (html5-qrcode). Mount only while scanning; calls onResult once with the decoded text. */
export default function QrScanner({ onResult, onError }: { onResult: (text: string) => void; onError: (message: string) => void }) {
  const rawId = useId();
  const elId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const done = useRef(false);
  const resultRef = useRef(onResult);
  const errorRef = useRef(onError);
  resultRef.current = onResult;
  errorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    done.current = false;
    const scanner = new Html5Qrcode(elId, { verbose: false });
    const started = scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (w: number, h: number) => { const s = Math.floor(Math.min(w, h) * 0.7); return { width: s, height: s }; } },
        (text: string) => {
          if (done.current || cancelled) return;
          done.current = true;
          resultRef.current(text);
        },
        () => {},
      )
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = String(err ?? "");
          errorRef.current(
            /permission|NotAllowed/i.test(msg)
              ? "Akses kamera ditolak. Izinkan kamera atau gunakan kode manual."
              : "Kamera tidak dapat dibuka di perangkat ini. Gunakan kode manual dari panitia.",
          );
        }
      });
    return () => {
      cancelled = true;
      started.finally(() => {
        if (scanner.isScanning) scanner.stop().then(() => scanner.clear()).catch(() => {});
      });
    };
  }, [elId]);

  return <div id={elId} data-testid="qr-camera-view" className="h-full w-full overflow-hidden rounded-2xl [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />;
}
