"use client";

import { useState } from "react";

import { InputScreen } from "@/components/trip/input-screen";
import { PlanScreen } from "@/components/trip/plan-screen";
import { SimScreen } from "@/components/trip/sim-screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DEFAULT_INPUT, buildPlan, type TripInput, type TripPlan } from "@/lib/trip/plan";

type Step = "input" | "plan" | "sim";
const STEPS: { id: Step; label: string }[] = [
  { id: "input", label: "1 입력" },
  { id: "plan", label: "2 계획" },
  { id: "sim", label: "3 시뮬레이션" },
];

export function TripApp() {
  const [step, setStep] = useState<Step>("input");
  const [input, setInput] = useState<TripInput>(DEFAULT_INPUT);
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [busy, setBusy] = useState(false);

  const create = () => {
    setBusy(true);
    // 계획은 즉시 만들어지지만, 만드는 중 상태를 잠깐 보여 준다.
    window.setTimeout(() => {
      setPlan(buildPlan(input));
      setBusy(false);
      setStep("plan");
    }, 600);
  };

  if (step === "sim" && plan) {
    return <SimScreen key={plan.days[0].date + plan.totalEur} plan={plan} onExit={() => setStep("plan")} />;
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-heading text-lg font-bold">Sim <span className="text-primary">Tour</span></span>
        <nav aria-label="단계" className="flex gap-1">
          {STEPS.map((s) => (
            <Button
              key={s.id}
              size="sm"
              variant={step === s.id ? "secondary" : "ghost"}
              aria-current={step === s.id ? "step" : undefined}
              disabled={s.id !== "input" && !plan}
              onClick={() => setStep(s.id)}
            >
              {s.label}
            </Button>
          ))}
        </nav>
      </header>

      {step === "input" && <InputScreen value={input} onChange={setInput} onSubmit={create} busy={busy} />}
      {step === "plan" && !plan && (
        <Card><CardContent className="grid justify-items-center gap-3 py-8 text-center">
          <h1 className="text-lg font-semibold">아직 만든 계획이 없습니다</h1>
          <p className="text-muted-foreground">여행 정보를 입력하면 일정이 여기에 나타납니다.</p>
          <Button onClick={() => setStep("input")}>여행 입력하기</Button>
        </CardContent></Card>
      )}
      {step === "plan" && plan && <PlanScreen plan={plan} input={input} onPlay={() => setStep("sim")} onEdit={() => setStep("input")} />}
    </div>
  );
}
