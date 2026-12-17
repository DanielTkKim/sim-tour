"use client";

import { getCity } from "@/lib/trip/cities";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatClock, formatDate, formatDuration, formatEur } from "@/lib/trip/format";
import { MODES } from "@/lib/trip/places";
import type { TripInput, TripPlan } from "@/lib/trip/plan";

interface Props {
  plan: TripPlan;
  input: TripInput;
  onPlay: () => void;
  onEdit: () => void;
}

export function PlanScreen({ plan, input, onPlay, onEdit }: Props) {
  const stops = plan.days.reduce((n, d) => n + d.items.length, 0);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{getCity(plan.city).name} {plan.nights}박 {plan.nights + 1}일</h1>
        <p className="text-muted-foreground">
          {formatDate(plan.days[0].date)} – {formatDate(plan.days.at(-1)!.date)} · 성인 {input.adults}명
          {input.children > 0 && ` · 어린이 ${input.children}명`}
        </p>
      </div>

      <Alert><AlertDescription>이동 수단, 요금, 소요 시간은 예시 데이터이고, 3D 장면은 거리와 건물 크기를 단순화한 게임풍 모델입니다. 실제 여행 판단에 쓰지 마세요.</AlertDescription></Alert>

      <Card>
        <CardContent className="grid grid-cols-3 gap-4">
          <Stat label="예상 총비용" value={formatEur(plan.totalEur)} />
          <Stat label="방문 장소" value={`${stops}곳`} />
          <Stat label="인원" value={`${input.adults + input.children}명`} />
        </CardContent>
      </Card>

      {plan.days.map((d) => (
        <Card key={d.day}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Day {d.day} <Badge variant="secondary">{formatDate(d.date)}</Badge>
              {d.items.length > 0 && <span className="ml-auto text-sm font-normal text-muted-foreground">{formatEur(d.costEur)}</span>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.items.length === 0 ? (
              <p className="text-muted-foreground">자유 일정 — 계획된 장소가 없는 날입니다.</p>
            ) : (
              <ol className="grid divide-y">
                {d.items.flatMap((it) => [
                  it.move && (
                    <li key={`${it.place.id}-move`} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-3 py-2 text-sm text-muted-foreground">
                      <span className="tabular-nums">{formatClock(it.move.startMin)}</span>
                      <span>{MODES[it.move.mode].icon} {MODES[it.move.mode].name} {formatDuration(it.move.mins)} · {it.move.from.name} → {it.move.to.name}</span>
                      <span className="tabular-nums">{it.move.fareEur ? formatEur(it.move.fareEur) : "무료"}</span>
                    </li>
                  ),
                  <li key={it.place.id} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-3 py-2">
                    <span className="tabular-nums text-muted-foreground">{formatClock(it.startMin)}</span>
                    <span><b>{it.place.name}</b> <span className="text-muted-foreground">· {formatDuration(it.stayMin)}</span></span>
                    <span className="text-sm tabular-nums text-muted-foreground">{it.priceEur ? formatEur(it.priceEur) : "무료"}</span>
                  </li>,
                ])}
              </ol>
            )}
          </CardContent>
        </Card>
      ))}

      <div className="flex gap-3">
        <Button size="lg" onClick={onPlay}>▶ 3D로 재생하기</Button>
        <Button size="lg" variant="outline" onClick={onEdit}>입력 수정</Button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <strong className="text-lg">{value}</strong>
    </div>
  );
}
