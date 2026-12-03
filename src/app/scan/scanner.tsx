"use client";

import jsQR from "jsqr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clubPathFromQr } from "@/lib/scan-url";

type Status = "starting" | "scanning" | "denied" | "unsupported" | "wrong" | "found";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Camera QR scanner. Uses the browser's own barcode reader where there is one, otherwise jsQR. */
export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState<Status>("starting");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector })
      .BarcodeDetector;
    const detector = BD ? new BD({ formats: ["qr_code"] }) : null;

    const handle = (text: string) => {
      const path = clubPathFromQr(text, window.location.origin);
      if (path) {
        stopped = true;
        setStatus("found");
        router.push(path);
      } else {
        setStatus("wrong");
      }
    };

    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        try {
          if (detector) {
            const codes = await detector.detect(v);
            if (codes[0]) handle(codes[0].rawValue);
          } else if (ctx) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            if (code?.data) handle(code.data);
          }
        } catch {
          // A frame that can't be read is skipped.
        }
      }
      if (!stopped) frame = window.setTimeout(() => requestAnimationFrame(tick), 150);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unsupported");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped) return;
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => {});
        }
        setStatus("scanning");
        tick();
      } catch {
        setStatus("denied");
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [router]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="panel relative aspect-square w-full overflow-hidden rounded-3xl">
        <video ref={video} muted playsInline className="h-full w-full object-cover" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-10 rounded-2xl border-4 border-brand-400/90"
        />
        {status !== "scanning" && status !== "wrong" && (
          <div className="absolute inset-0 grid place-items-center bg-ink-950/85 p-6 text-center">
            <p role="status">
              {status === "starting" && "Starting your camera…"}
              {status === "found" && "Got it! Opening the club…"}
              {status === "denied" &&
                "We couldn't use your camera. Allow camera access for this site in your browser settings, or use your phone's camera app to scan the stand."}
              {status === "unsupported" &&
                "This browser can't use the camera here. Open your phone's camera app and point it at the stand instead."}
            </p>
          </div>
        )}
      </div>
      {status === "wrong" && (
        <p role="alert" className="text-center text-brand-200">
          That isn&apos;t a PadelHunt club code. Look for the orange PadelHunt stand at reception.
        </p>
      )}
      <p className="text-center text-sm text-cream/60">
        No stand in sight? Find partner clubs on the{" "}
        <Link href="/map" className="text-brand-300 underline">
          map
        </Link>
        .
      </p>
    </div>
  );
}
