"use client";

import { useActionState, useMemo, useState } from "react";
import { formatTip as format } from "@/lib/labels";
import { predictScreening, type PredictionFormState } from "./actions";

function clamp(value: number) {
  return Math.min(100, Math.max(-100, Math.round(value)));
}

export function PredictionForm({
  screeningId,
  initialPrediction,
}: {
  screeningId: string;
  /** Bereits abgegebener Tipp (-100..+100) oder null. */
  initialPrediction: number | null;
}) {
  const action = useMemo(
    () => predictScreening.bind(null, screeningId),
    [screeningId],
  );
  const [state, formAction, pending] = useActionState<
    PredictionFormState,
    FormData
  >(action, {});
  const [prediction, setPrediction] = useState(initialPrediction ?? 0);
  const [text, setText] = useState(format(initialPrediction ?? 0));

  function update(value: number) {
    const next = clamp(value);
    setPrediction(next);
    setText(format(next));
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="prediction" value={prediction} />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => update(prediction - 1)}
          aria-label="Tipp um 1 senken"
          className="h-10 w-10 shrink-0 rounded-full border border-zinc-300 text-lg text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          −
        </button>
        <input
          type="text"
          // Kein inputMode="numeric": Die iPhone-Zifferntastatur hat kein Minus.
          aria-label="Getippter Kino-Score"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const parsed = Number(
              e.target.value.replace("+", "").replace("−", "-"),
            );
            if (e.target.value.trim() !== "" && Number.isFinite(parsed))
              setPrediction(clamp(parsed));
          }}
          onBlur={() => setText(format(prediction))}
          className="w-24 rounded-md border border-zinc-300 bg-white px-3 py-2 text-center text-2xl font-semibold text-zinc-950 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <button
          type="button"
          onClick={() => update(prediction + 1)}
          aria-label="Tipp um 1 erhöhen"
          className="h-10 w-10 shrink-0 rounded-full border border-zinc-300 text-lg text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          +
        </button>
      </div>

      <input
        type="range"
        min={-100}
        max={100}
        step={1}
        value={prediction}
        onChange={(e) => update(Number(e.target.value))}
        aria-label="Tipp per Schieberegler"
        className="w-full accent-zinc-950 dark:accent-zinc-50"
      />
      <div className="-mt-2 flex justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span>−100</span>
        <span>0</span>
        <span>+100</span>
      </div>

      {state.error && (
        <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-fit rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
      >
        {pending
          ? "Wird gespeichert…"
          : initialPrediction === null
            ? "Tipp abgeben"
            : "Tipp ändern"}
      </button>
    </form>
  );
}
