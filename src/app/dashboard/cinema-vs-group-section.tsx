import Link from "next/link";
import { formatRating, formatScore } from "@/lib/labels";
import type { CinemaGroupEntry } from "@/lib/stats";

const PREVIEW_COUNT = 5;

function EntryList({
  title,
  description,
  entries,
}: {
  title: string;
  description: string;
  entries: CinemaGroupEntry[];
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
        {title}
      </h3>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{description}</p>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Keine Filme.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {entries.slice(0, PREVIEW_COUNT).map((entry) => (
            <li key={entry.screeningId}>
              <Link
                href={`/screenings/${entry.screeningId}`}
                className="block rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
              >
                <p className="font-medium text-zinc-950 dark:text-zinc-50">
                  {entry.title}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Kino {formatScore(entry.cinemaScore)} (besser als{" "}
                  {Math.round(entry.cinemaPercentile)} %) · Gruppe{" "}
                  {formatRating(entry.groupScore)} (besser als{" "}
                  {Math.round(entry.groupPercentile)} %)
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CinemaVsGroupSection({ data }: { data: CinemaGroupEntry[] }) {
  if (data.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Noch keine Vergleiche. Die Gruppenwertung startet mit den Vorstellungen
        ab 2027. Hier erscheinen dann Filme, die du selbst bewertet hast und für
        die es auch eine Kino-Wertung gibt.
      </p>
    );
  }

  const weLikedMore = data.filter((e) => e.difference > 0);
  const cinemaLikedMore = [...data].reverse().filter((e) => e.difference < 0);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Verglichen wird die Position: &quot;besser als X % aller Filme&quot;,
        einmal nach Kino-Score und einmal nach Gruppennote. So passen beide
        Skalen zusammen. Es tauchen nur Filme auf, die du selbst bewertet hast (
        {data.length}).
      </p>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <EntryList
          title="Wir mochten ihn mehr"
          description="Bei uns deutlich weiter vorne als beim Kinopublikum."
          entries={weLikedMore}
        />
        <EntryList
          title="Das Kino mochte ihn mehr"
          description="Beim Kinopublikum deutlich weiter vorne als bei uns."
          entries={cinemaLikedMore}
        />
      </div>
    </div>
  );
}
