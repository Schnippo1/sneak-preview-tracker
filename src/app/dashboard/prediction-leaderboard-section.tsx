import Link from "next/link";
import { formatRating, formatScore, formatTip } from "@/lib/labels";
import type {
  BestPrediction,
  PredictionLeaderboardEntry,
} from "@/lib/stats";

export function PredictionLeaderboardSection({
  entries,
  bestTip,
  viewerId,
}: {
  entries: PredictionLeaderboardEntry[];
  bestTip: BestPrediction | null;
  viewerId: string;
}) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Das Tippspiel startet mit den Vorstellungen ab 2027: Nach jeder
        Vorstellung kann jede:r tippen, welchen Kino-Score der Film bekommt.
        Sobald die Kino-Wertung eingetragen ist, wird hier abgerechnet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 text-right font-medium">Siege</th>
              <th className="px-3 py-2 text-right font-medium">Tipps</th>
              <th className="px-3 py-2 text-right font-medium">Ø daneben</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr
                key={e.userId}
                className="border-t border-zinc-100 dark:border-zinc-900"
              >
                <td className="px-3 py-2 text-zinc-500 dark:text-zinc-400">
                  {e.rank === 1 ? "🏆" : e.rank}
                </td>
                <td
                  className={
                    e.userId === viewerId
                      ? "px-3 py-2 font-medium text-zinc-950 dark:text-zinc-50"
                      : "px-3 py-2 text-zinc-700 dark:text-zinc-300"
                  }
                >
                  {e.userName}
                </td>
                <td className="px-3 py-2 text-right font-medium text-zinc-950 dark:text-zinc-50">
                  {e.wins}
                </td>
                <td className="px-3 py-2 text-right text-zinc-600 dark:text-zinc-400">
                  {e.tips}
                </td>
                <td className="px-3 py-2 text-right text-zinc-600 dark:text-zinc-400">
                  {formatRating(e.averageDeviation)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Sieg = am nächsten am echten Kino-Score dran (bei Gleichstand bekommen
        alle den Sieg). &quot;Ø daneben&quot; = durchschnittlicher Abstand in
        Score-Punkten.
      </p>
      {bestTip && (
        <p className="rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
          🎯 Bester Tipp: {bestTip.userName} mit {formatTip(bestTip.tip)} bei{" "}
          <Link
            href={`/screenings/${bestTip.screeningId}`}
            className="underline hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            {bestTip.title}
          </Link>{" "}
          (Kino: {formatScore(bestTip.actual)})
        </p>
      )}
    </div>
  );
}
