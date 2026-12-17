"use client";

import { useEffect, useRef } from "react";

import type { ModeId } from "@/lib/trip/places";

/** 1인칭에서 차량 안쪽 프레임(버스·택시·기차)과 지하철 터널, 자전거 핸들을 화면 가장자리에 겹쳐 보여 준다. */
export function VehicleOverlay({ mode, progress }: { mode: ModeId | null; progress: number }) {
  if (!mode || mode === "walk") return null;
  if (mode === "metro") return <Tunnel progress={progress} />;
  if (mode === "bike") {
    return (
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 w-full" viewBox="0 0 100 25" preserveAspectRatio="none" aria-hidden>
        <path d="M34 25 L40 8 L60 8 L66 25" fill="none" stroke="#1c1917" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute inset-x-0 top-0 h-[7%] bg-stone-900/90" />
      <div className="absolute inset-x-0 bottom-0 h-[10%] bg-stone-900/90" />
      <div className="absolute inset-y-0 left-0 w-[3%] bg-stone-900/90" />
      <div className="absolute inset-y-0 right-0 w-[3%] bg-stone-900/90" />
      {mode !== "taxi" && (
        <>
          <div className="absolute inset-y-0 left-[33%] w-[1.2%] bg-stone-900/90" />
          <div className="absolute inset-y-0 left-[66%] w-[1.2%] bg-stone-900/90" />
        </>
      )}
      {mode === "taxi" && <div className="absolute bottom-[10%] left-[45%] h-3 w-[10%] rounded-sm bg-amber-400" />}
    </div>
  );
}

function Tunnel({ progress }: { progress: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  });

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      const w = (cv.width = cv.clientWidth);
      const h = (cv.height = cv.clientHeight);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#15161a");
      g.addColorStop(1, "#2a2c33");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const F = w / 2;
      const offset = (progressRef.current * 400) % 2;
      for (let z = 60; z > 1; z -= 2) {
        const zz = Math.max(0.5, z - offset);
        const sc = F / zz;
        ctx.strokeStyle = `rgba(190,190,200,${Math.min(0.55, 0.9 / (zz / 6 + 1))})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(w / 2 - 2.1 * sc, h / 2 - 2.6 * sc, 4.2 * sc, 4 * sc);
        if (Math.round(z / 2) % 3 === 0) {
          ctx.fillStyle = "rgba(255,250,200,.9)";
          ctx.fillRect(w / 2 - 0.3 * sc, h / 2 - 2.6 * sc, 0.6 * sc, Math.min(10, 0.05 * sc));
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 size-full" aria-label="지하철 터널" />;
}
