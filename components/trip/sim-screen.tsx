"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FlightIntro } from "@/components/trip/flight-intro";
import { ModelScene, type SceneHandle, type SceneStatus, type ViewMode } from "@/components/trip/model-scene";
import { VehicleOverlay } from "@/components/trip/vehicle-overlay";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatClock, formatEur } from "@/lib/trip/format";
import { MODES } from "@/lib/trip/places";
import type { TripPlan } from "@/lib/trip/plan";
import { advance, buildTimeline, stateAt } from "@/lib/trip/timeline";

const clockOf = (min: number) => formatClock(min);

const SPEEDS = [1, 2, 4];

interface Hud {
  day: number;
  clock: string;
  text: string;
  progress: number;
  mode: ReturnType<typeof modeOf>;
  ended: boolean;
  seg: number;
  spent: number;
}
const modeOf = (s: ReturnType<typeof stateAt>["segment"]) => (s.kind === "move" ? s.mode! : null);

export function SimScreen({ plan, onExit }: { plan: TripPlan; onExit: () => void }) {
  const timeline = useMemo(() => buildTimeline(plan), [plan]);
  const scene = useRef<SceneHandle>(null);
  const t = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState<ViewMode>("3rd");
  const [status, setStatus] = useState<SceneStatus>({ kind: "loading" });
  const [ended, setEnded] = useState(false);
  const live = useRef({ playing, speed, view });
  useEffect(() => {
    live.current = { playing, speed, view };
  });

  // 구간 i-1까지 쓴 금액의 누적값. 이동은 탈 때 요금을, 체류는 도착할 때 입장료를 낸다
  const spentBefore = useMemo(() => {
    const costs = plan.days.flatMap((d) => d.items.flatMap((it) => [...(it.move ? [it.move.fareEur] : []), it.priceEur]));
    const out = [0];
    costs.forEach((c, i) => out.push(out[i] + c));
    return out;
  }, [plan]);

  const describe = useCallback(
    (isEnded: boolean, at: number): Hud => {
      const st = stateAt(timeline, at);
      const s = st.segment;
      return {
        day: s.day,
        clock: formatClock(st.clockMin),
        text: s.kind === "stay" ? `${s.to.name} 관람 중` : `${MODES[s.mode!].icon} ${MODES[s.mode!].name} 이동 · ${s.from.name} → ${s.to.name}`,
        progress: timeline.totalSec ? at / timeline.totalSec : 0,
        mode: modeOf(s),
        ended: isEnded,
        seg: timeline.segments.indexOf(s),
        spent: spentBefore[timeline.segments.indexOf(s) + 1] ?? plan.totalEur,
      };
    },
    [timeline, spentBefore, plan.totalEur],
  );
  const [hud, setHud] = useState<Hud>(() => describe(false, 0));

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { playing: p, speed: sp, view: vw } = live.current;
      if (p) {
        const r = advance(timeline, t.current, dt, sp);
        t.current = r.t;
        if (r.ended) {
          setPlaying(false);
          setEnded(true);
        }
      }
      const state = stateAt(timeline, t.current);
      scene.current?.update({ state, view: vw, playing: p });
      if (now - lastHud > 100) {
        lastHud = now;
        setHud(describe(t.current >= timeline.totalSec, t.current));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [timeline, describe]);

  const toggle = () => {
    if (ended) {
      t.current = 0;
      setEnded(false);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };
  const restart = () => {
    t.current = 0;
    setEnded(false);
    setPlaying(false);
  };

  const hint = view === "3rd"
    ? "현재 위치를 따라갑니다. 왼쪽 드래그로 보는 위치 이동, 오른쪽 드래그(또는 Shift+드래그)로 회전·기울기, 휠로 확대·축소, 더블클릭으로 기본 시점으로 돌아갑니다."
    : "눈높이 1.6m, 시야각 90°로 보는 장면입니다. 드래그해서 주위를 둘러보고, 더블클릭하면 정면으로 돌아옵니다.";

  // null: 기본값(넓은 화면에서는 펼침, 좁은 화면에서는 접힘)
  const [intro, setIntro] = useState(true);
  const [panel, setPanel] = useState<boolean | null>(null);
  const days = [...new Set(timeline.segments.map((x) => x.day))];

  return (
    <div className="fixed inset-0 z-40 bg-background">
      <div className="absolute inset-0">
        <ModelScene ref={scene} timeline={timeline} adults={plan.adults} kids={plan.children} onStatus={setStatus} />
      </div>
      {intro && <FlightIntro originId={plan.origin} cityId={plan.city} onDone={() => setIntro(false)} />}
      {view === "1st" && status.kind === "ready" && <VehicleOverlay mode={hud.mode} progress={hud.progress} />}

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-2">
          <Button size="sm" variant="secondary" onClick={onExit}>← 계획으로</Button>
          <div className="rounded-xl border bg-card/90 px-3 py-2 text-sm shadow-sm backdrop-blur" aria-live="off">
            <div className="text-xs text-muted-foreground">Day {hud.day}</div>
            <div className="text-base font-semibold tabular-nums">{hud.clock}</div>
            <div>{hud.text}</div>
          </div>
        </div>
        <div className="pointer-events-auto flex max-h-[calc(100dvh-9rem)] w-72 max-w-[70vw] flex-col items-end gap-2">
          <div className="rounded-xl border bg-card/90 px-3 py-2 text-right text-sm shadow-sm backdrop-blur" aria-live="off">
            <div className="text-xs text-muted-foreground">사용 금액</div>
            <div className="text-base font-semibold tabular-nums">{formatEur(hud.spent)}</div>
            <div className="text-xs tabular-nums text-muted-foreground">전체 {formatEur(plan.totalEur)}</div>
          </div>
          <Button
            size="sm" variant="secondary" aria-expanded={panel ?? undefined}
            onClick={() => setPanel(panel === null ? !window.matchMedia("(min-width: 640px)").matches : !panel)}
          >
            {panel === null ? (<><span className="sm:hidden">일정 보기</span><span className="hidden sm:inline">일정 접기</span></>) : panel ? "일정 접기" : "일정 보기"}
          </Button>
          {panel !== false && (
            <ol className={`${panel === null ? "hidden sm:block" : ""} w-full overflow-y-auto rounded-xl border bg-card/90 p-2 text-sm shadow-sm backdrop-blur`} aria-label="전체 일정">
              {days.map((d) => (
                <li key={d}>
                  <div className="px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground">Day {d}</div>
                  <ol>
                    {timeline.segments.map((seg, i) => seg.day !== d ? null : (
                      <li
                        key={i}
                        ref={i === hud.seg ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                        aria-current={i === hud.seg ? "step" : undefined}
                        className={`grid grid-cols-[3rem_1fr] gap-2 rounded-lg px-2 py-1 ${i === hud.seg ? "bg-primary text-primary-foreground" : ""} ${seg.kind === "move" ? "text-xs opacity-90" : "font-medium"}`}
                      >
                        <span className="tabular-nums">{clockOf(seg.clockMin)}</span>
                        <span>{seg.kind === "stay" ? seg.to.name : `${MODES[seg.mode!].icon} ${MODES[seg.mode!].name} ${Math.round(seg.plannedMin)}분`}</span>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {status.kind === "loading" && (
        <div className="absolute inset-x-6 bottom-28 mx-auto grid max-w-md gap-2 rounded-xl border bg-card/90 p-3 text-sm" role="status">
          <span>3D 모델을 불러오는 중…</span>
          <Skeleton className="h-3 w-2/3" />
        </div>
      )}
      {status.kind === "error" && (
        <div className="absolute inset-x-4 top-1/3 mx-auto max-w-lg">
          <Alert variant="destructive" className="bg-card">
            <AlertTitle>3D 장면을 표시하지 못했습니다</AlertTitle>
            <AlertDescription>{status.message}</AlertDescription>
          </Alert>
        </div>
      )}

      <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-3xl flex-col gap-1.5 rounded-2xl border bg-card/90 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={toggle} disabled={status.kind === "error"}>
            {ended ? "▶ 다시 재생" : playing ? "❚❚ 일시정지" : "▶ 재생"}
          </Button>
          <Button size="sm" variant="outline" onClick={restart}>⟲ 처음부터</Button>
          <Button size="sm" variant="outline" onClick={() => { setPlaying(false); setIntro(true); }}>✈ 출발 영상</Button>
          <ToggleGroup
            variant="outline" size="sm" aria-label="재생 속도" value={[String(speed)]}
            onValueChange={(v) => v[0] && setSpeed(Number(v[0]))}
          >
            {SPEEDS.map((s) => <ToggleGroupItem key={s} value={String(s)} className="aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90">{s}×</ToggleGroupItem>)}
          </ToggleGroup>
          <ToggleGroup
            variant="outline" size="sm" aria-label="시점" value={[view]}
            onValueChange={(v) => v[0] && setView(v[0] as ViewMode)}
          >
            <ToggleGroupItem value="3rd">3인칭</ToggleGroupItem>
            <ToggleGroupItem value="1st">1인칭</ToggleGroupItem>
          </ToggleGroup>
          <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="재생 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.progress * 100)}>
            <div className="h-full bg-primary" style={{ width: `${hud.progress * 100}%` }} />
          </div>
        </div>
        <p className="hidden text-xs text-muted-foreground sm:block">
          {ended ? "모든 일정을 재생했습니다. 처음부터 다시 볼 수 있습니다. · " : ""}{hint} · 단순화한 예시 장면 · 🚶 도보 · 🚲 자전거 · 🚌 버스 · 🚇 지하철 · 🚕 택시 · 🚆 기차
        </p>
      </div>
    </div>
  );
}
