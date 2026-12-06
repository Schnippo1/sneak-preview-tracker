"use client";

import { useActionState, useMemo, useState } from "react";
import { formatRating } from "@/lib/labels";
import { rateScreening, type RatingFormState } from "./actions";

function clamp(value: number) {
  return Math.min(10, Math.max(0, Math.round(value * 10) / 10));
}

export function RatingForm({
  screeningId,
  initialRating,
}: {
  screeningId: string;
  /** Bereits abgegebene Note (0-10) oder null. */
  initialRating: number | null;
}) {
  const action = useMemo(
    () => rateScreening.bind(null, screeningId),
    [screeningId],
  );
  const [state, formAction, pending] = useActionState<
    RatingFormState,
    FormData
  >(action, {});
  const [rating, setRating] = useState(initialRating ?? 5);
  const [text, setText] = useState(formatRating(initialRating ?? 5));

  function update(value: number) {
    const next = clamp(value);
    setRating(next);
    setText(formatRating(next));
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="rating" value={rating} />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => update(rating - 0.1)}
          aria-label="Note um 0,1 senken"
          className="h-10 w-10 shrink-0 rounded-full border border-zinc-300 text-lg text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          −
        </button>
        <input
          type="text"
          inputMode="decimal"
          aria-label="Note"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const parsed = Number(e.target.value.replace(",", "."));
            if (e.target.value.trim() !== "" && Number.isFinite(parsed))
              setRating(clamp(parsed));
          }}
          onBlur={() => setText(formatRating(rating))}
          className="w-24 rounded-md border border-zinc-300 bg-white px-3 py-2 text-center text-2xl font-semibold text-zinc-950 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <button
          type="button"
          onClick={() => update(rating + 0.1)}
          aria-label="Note um 0,1 erhöhen"
          className="h-10 w-10 shrink-0 rounded-full border border-zinc-300 text-lg text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          +
        </button>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">von 10</span>
      </div>

      <input
        type="range"
        min={0}
        max={10}
        step={0.1}
        value={rating}
        onChange={(e) => update(Number(e.target.value))}
        aria-label="Note per Schieberegler"
        className="w-full accent-zinc-950 dark:accent-zinc-50"
      />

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
          : initialRating === null
            ? "Note abgeben"
            : "Note ändern"}
      </button>
    </form>
  );
}
