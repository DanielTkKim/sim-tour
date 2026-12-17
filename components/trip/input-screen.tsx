"use client";

import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatEur } from "@/lib/trip/format";
import { MAX_PARTY, nightsBetween, recommendPlaceIds, validateTripInput, withDates, type TripInput } from "@/lib/trip/plan";
import { CITIES, getCity } from "@/lib/trip/cities";
import { originsFor } from "@/lib/trip/origins";
import { CATEGORY_LABEL, placesOf, type PlaceCategory } from "@/lib/trip/places";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Props {
  value: TripInput;
  onChange: (next: TripInput) => void;
  onSubmit: () => void;
  busy: boolean;
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <div className="flex h-9 w-fit items-center rounded-2xl border">
        <Button type="button" variant="ghost" size="icon" aria-label={`${label} 줄이기`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</Button>
        <output className="min-w-8 text-center font-semibold tabular-nums" aria-label={`${label} 수`}>{value}</output>
        <Button type="button" variant="ghost" size="icon" aria-label={`${label} 늘리기`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</Button>
      </div>
    </div>
  );
}

const CATEGORIES: PlaceCategory[] = ["landmark", "restaurant", "museum"];

export function InputScreen({ value, onChange, onSubmit, busy }: Props) {
  const [touched, setTouched] = useState(false);
  const validation = validateTripInput(value);
  const nights = nightsBetween(value.startDate, value.endDate);
  const set = (patch: Partial<TripInput>) => onChange({ ...value, ...patch });
  const cityPlaces = placesOf(value.city);
  const origins = originsFor(value.city);
  const chosen = cityPlaces.filter((p) => value.placeIds.includes(p.id));
  const candidates = cityPlaces.filter((p) => !value.placeIds.includes(p.id));
  const changeCity = (id: string) => {
    if (id === value.city) return;
    const origin = originsFor(id).some((o) => o.id === value.origin) ? value.origin : originsFor(id)[0].id;
    const n = nightsBetween(value.startDate, value.endDate);
    set({ city: id, origin, placeIds: recommendPlaceIds(id, Number.isInteger(n) && n >= 1 ? n + 1 : 2) });
  };
  const togglePlace = (id: string, on: boolean) =>
    set({ placeIds: on ? [...value.placeIds, id] : value.placeIds.filter((x) => x !== id) });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{getCity(value.city).name} 여행을 입력하세요</h1>
        <p className="text-muted-foreground">일정, 인원, 가고 싶은 장소를 고르면 계획을 만들어 3D로 미리 보여 드립니다.</p>
      </div>

      <div role="group" aria-label="여행 도시" className="flex flex-wrap gap-2">
        {CITIES.map((c) => (
          <Button
            key={c.id}
            type="button"
            size="sm"
            variant={c.id === value.city ? "default" : "outline"}
            aria-pressed={c.id === value.city}
            onClick={() => changeCity(c.id)}
          >
            {c.name}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>일정과 인원</CardTitle>
          <CardDescription>{Number.isNaN(nights) || nights < 1 ? "기간을 확인해 주세요" : `${nights}박 ${nights + 1}일`} · 1~7박</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-1.5">
            <Label htmlFor="origin">출발지 → {getCity(value.city).name}</Label>
            <Select
              value={value.origin}
              items={origins.map((o) => ({ value: o.id, label: o.name }))}
              onValueChange={(v) => v && set({ origin: v })}
            >
              <SelectTrigger id="origin" className="w-full sm:w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                {origins.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="start">출발일</Label>
              <Input id="start" type="date" value={value.startDate} onChange={(e) => onChange(withDates(value, { startDate: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="end">귀국일</Label>
              <Input id="end" type="date" value={value.endDate} onChange={(e) => onChange(withDates(value, { endDate: e.target.value }))} />
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <Stepper label="성인" value={value.adults} min={1} max={MAX_PARTY - value.children} onChange={(n) => set({ adults: n })} />
            <Stepper label="어린이" value={value.children} min={0} max={MAX_PARTY - value.adults} onChange={(n) => set({ children: n })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>방문 장소</CardTitle>
          <CardDescription>1곳 이상 고르세요. ({value.placeIds.length}곳 선택)</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="선택한 장소">
            {chosen.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 rounded-2xl border border-primary bg-accent p-3">
                <span className="grid gap-0.5">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {p.note} · {p.priceEur ? `입장 ${formatEur(p.priceEur)}` : "무료"}
                  </span>
                </span>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`${p.name} 삭제`} onClick={() => togglePlace(p.id, false)}>✕</Button>
              </li>
            ))}
          </ul>
          {candidates.length > 0 && (
            <div className="mt-4 grid gap-2">
              <span className="text-sm font-medium">장소 추가</span>
              <Tabs defaultValue="landmark">
                <TabsList>
                  {CATEGORIES.map((c) => (
                    <TabsTrigger key={c} value={c}>{CATEGORY_LABEL[c]} {candidates.filter((p) => p.category === c).length}</TabsTrigger>
                  ))}
                </TabsList>
                {CATEGORIES.map((c) => {
                  const list = candidates.filter((p) => p.category === c);
                  return (
                    <TabsContent key={c} value={c} className="pt-2">
                      {list.length === 0 ? (
                        <p className="text-sm text-muted-foreground">추가할 수 있는 {CATEGORY_LABEL[c]}가 더 없습니다.</p>
                      ) : (
                        <ul className="grid gap-2 sm:grid-cols-2" aria-label={`추가할 수 있는 ${CATEGORY_LABEL[c]}`}>
                          {list.map((p) => (
                            <li key={p.id}>
                              <Button type="button" variant="outline" className="h-auto w-full justify-between gap-3 whitespace-normal py-2 text-left" aria-label={`${p.name} 추가`} onClick={() => togglePlace(p.id, true)}>
                                <span className="grid gap-0.5">
                                  <span className="font-semibold">{p.name}</span>
                                  <span className="text-xs font-normal text-muted-foreground">{p.note} · {p.priceEur ? `${p.category === "restaurant" ? "1인 약" : "입장"} ${formatEur(p.priceEur)}` : "무료"}</span>
                                </span>
                                <span aria-hidden>＋</span>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TabsContent>
                  );
                })}
              </Tabs>
              <p className="text-xs text-muted-foreground">음식점과 박물관은 널리 알려진 인기 장소를 예시로 고른 것이며, 평점과 요금은 실시간 정보가 아닙니다.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {touched && !validation.ok && (
        <Alert variant="destructive"><AlertDescription>{validation.reason}</AlertDescription></Alert>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          size="lg"
          disabled={busy}
          onClick={() => {
            setTouched(true);
            if (validation.ok) onSubmit();
          }}
        >
          계획 만들기
        </Button>
        {busy && (
          <div className="grid flex-1 gap-1.5" role="status">
            <span className="text-sm text-muted-foreground">계획을 만드는 중…</span>
            <Skeleton className="h-3 w-2/3" />
          </div>
        )}
        {!busy && !validation.ok && <span className="text-sm text-muted-foreground">{validation.reason}</span>}
      </div>
    </div>
  );
}
