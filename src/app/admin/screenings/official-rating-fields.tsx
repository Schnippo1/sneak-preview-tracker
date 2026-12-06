"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatScore,
  ratingValueLabels,
  ratingValueOrder,
  type RatingValue,
} from "@/lib/labels";
import { getOfficialBreakdown, scoreFromBreakdown } from "@/lib/stats";

export type OfficialMode = "count" | "percent";

export type OfficialDefaults = {
  mode: OfficialMode;
  counts: Record<RatingValue, string>;
  percents: Record<RatingValue, string>;
  /** Kino veröffentlicht für diese Vorstellung keine Wertung. */
  unavailable: boolean;
};

const COUNT_NAMES: Record<RatingValue, string> = {
  GUT: "officialGutCount",
  SO_LALA: "officialSoLalaCount",
  HUNDSMISERABEL: "officialHundsmiserabelCount",
};

const PERCENT_NAMES: Record<RatingValue, string> = {
  GUT: "officialGutPercent",
  SO_LALA: "officialSoLalaPercent",
  HUNDSMISERABEL: "officialHundsmiserabelPercent",
};

export const EMPTY_OFFICIAL_DEFAULTS: OfficialDefaults = {
  mode: "count",
  counts: { GUT: "", SO_LALA: "", HUNDSMISERABEL: "" },
  percents: { GUT: "", SO_LALA: "", HUNDSMISERABEL: "" },
  unavailable: false,
};

function toNumberOrNull(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

const percentFormat = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function OfficialRatingFields({
  defaults,
}: {
  defaults: OfficialDefaults;
}) {
  const [mode, setMode] = useState<OfficialMode>(defaults.mode);
  const [counts, setCounts] = useState(defaults.counts);
  const [percents, setPercents] = useState(defaults.percents);
  const [unavailable, setUnavailable] = useState(defaults.unavailable);

  // React setzt Formulare nach jeder Server-Action zurück - auch wenn sie
  // nur eine Fehlermeldung liefert. Bei kontrollierten Zahlenfeldern landet
  // das DOM dann ggf. auf leer, obwohl der State den Wert noch hat. Nach
  // einem Reset die Felder neu einhängen, damit sichtbar bleibt, was im
  // State steht.
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const [remountKey, setRemountKey] = useState(0);
  useEffect(() => {
    const form = fieldsetRef.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(() => setRemountKey((k) => k + 1));
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const values = mode === "count" ? counts : percents;
  const setValues = mode === "count" ? setCounts : setPercents;
  const names = mode === "count" ? COUNT_NAMES : PERCENT_NAMES;

  const breakdown = getOfficialBreakdown(
    mode === "count"
      ? {
          officialGutCount: toNumberOrNull(counts.GUT),
          officialSoLalaCount: toNumberOrNull(counts.SO_LALA),
          officialHundsmiserabelCount: toNumberOrNull(counts.HUNDSMISERABEL),
          officialGutPercent: null,
          officialSoLalaPercent: null,
          officialHundsmiserabelPercent: null,
        }
      : {
          officialGutCount: null,
          officialSoLalaCount: null,
          officialHundsmiserabelCount: null,
          officialGutPercent: toNumberOrNull(percents.GUT),
          officialSoLalaPercent: toNumberOrNull(percents.SO_LALA),
          officialHundsmiserabelPercent: toNumberOrNull(
            percents.HUNDSMISERABEL,
          ),
        },
  );
  const breakdownPercents: Record<RatingValue, number> | null = breakdown
    ? {
        GUT: breakdown.gut,
        SO_LALA: breakdown.soLala,
        HUNDSMISERABEL: breakdown.hundsmiserabel,
      }
    : null;

  const modeButton = (value: OfficialMode, label: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      className={
        mode === value
          ? "rounded-full bg-zinc-950 px-3 py-1 text-xs font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
          : "rounded-full px-3 py-1 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
      }
    >
      {label}
    </button>
  );

  return (
    <fieldset ref={fieldsetRef} className="flex flex-col gap-2 text-sm">
      <legend className="font-medium text-zinc-700 dark:text-zinc-300">
        Offizielle Kino-Wertung
      </legend>
      <input
        key={`mode-${remountKey}`}
        type="hidden"
        name="officialMode"
        value={mode}
      />

      <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
        <input
          key={`unavailable-${remountKey}`}
          type="checkbox"
          name="officialUnavailable"
          checked={unavailable}
          onChange={(e) => setUnavailable(e.target.checked)}
          className="h-4 w-4 accent-zinc-950 dark:accent-zinc-50"
        />
        Kino veröffentlicht keine Wertung für diese Vorstellung
      </label>

      {unavailable ? (
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          Die Vorstellung wird als &quot;Keine Kino-Wertung&quot; angezeigt
          statt als &quot;Wertung ausstehend&quot;.
        </span>
      ) : (
        <>
          <div className="flex w-fit gap-1 rounded-full border border-zinc-200 p-1 dark:border-zinc-800">
            {modeButton("count", "Anzahl Stimmen")}
            {modeButton("percent", "Prozent")}
          </div>

          <div key={`fields-${remountKey}`} className="grid grid-cols-3 gap-2">
            {ratingValueOrder.map((value) => (
              <label key={value} className="flex flex-col gap-1">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {ratingValueLabels[value]}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  name={names[value]}
                  min={0}
                  max={mode === "percent" ? 100 : undefined}
                  value={values[value]}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [value]: e.target.value }))
                  }
                  placeholder={mode === "count" ? "z. B. 50" : "z. B. 60"}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-950 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                />
                {mode === "count" && breakdownPercents && (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {percentFormat.format(breakdownPercents[value])} %
                  </span>
                )}
              </label>
            ))}
          </div>

          {breakdown ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {breakdown.voters !== null && <>{breakdown.voters} Stimmen · </>}
              Score:{" "}
              <span className="font-semibold">
                {formatScore(scoreFromBreakdown(breakdown))}
              </span>
            </p>
          ) : (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Wird meist erst rund eine Woche später vom Kino veröffentlicht.
              Leer lassen, bis bekannt.
            </span>
          )}
        </>
      )}
    </fieldset>
  );
}
