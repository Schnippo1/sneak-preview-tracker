import Link from "next/link";
import { formatRating } from "@/lib/labels";
import type { PersonalMovie, PersonalStats } from "@/lib/stats";

const signedFormat = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
        {title}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function MovieList({ movies }: { movies: PersonalMovie[] }) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {movies.map((m) => (
        <li key={m.screeningId} className="flex justify-between gap-3">
          <Link
            href={`/screenings/${m.screeningId}`}
            className="min-w-0 truncate text-zinc-700 underline hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
          >
            {m.title}
          </Link>
          <span className="shrink-0 font-medium text-zinc-950 dark:text-zinc-50">
            {formatRating(m.rating)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PersonalStatsSection({ stats }: { stats: PersonalStats }) {
  if (stats.ratedCount === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Deine persönliche Statistik startet mit den Vorstellungen ab 2027.
        Sobald du dort Noten abgibst, siehst du hier deinen Schnitt, deine
        Lieblingsgenres und wer in der Gruppe den ähnlichsten Geschmack hat.
      </p>
    );
  }

  const othersDiff = stats.othersDiff;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card title="Dein Schnitt">
          <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            {formatRating(stats.average)}
            <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
              {" "}
              von 10
            </span>
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            aus {stats.ratedCount} {stats.ratedCount === 1 ? "Note" : "Noten"}
          </p>
        </Card>

        <Card title="Im Vergleich zu den anderen">
          {othersDiff === null ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Noch keine Filme, die auch andere bewertet haben.
            </p>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                {signedFormat.format(Math.round(othersDiff.diff * 10) / 10)}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {Math.abs(othersDiff.diff) < 0.05
                  ? "Du bewertest genau wie der Rest"
                  : othersDiff.diff > 0
                    ? "Du bewertest im Schnitt großzügiger als der Rest"
                    : "Du bewertest im Schnitt strenger als der Rest"}{" "}
                ({othersDiff.filmCount}{" "}
                {othersDiff.filmCount === 1 ? "Film" : "Filme"})
              </p>
            </>
          )}
        </Card>

        <Card title="Deine Favoriten">
          <MovieList movies={stats.top} />
        </Card>

        {stats.flop.length > 0 && (
          <Card title="Deine Flops">
            <MovieList movies={stats.flop} />
          </Card>
        )}

        <Card title="Deine Lieblingsgenres">
          <ul className="flex flex-col gap-1 text-sm">
            {stats.genres.slice(0, 5).map((g) => (
              <li key={g.genre} className="flex justify-between gap-3">
                <span className="text-zinc-700 dark:text-zinc-300">
                  {g.genre}{" "}
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    ({g.count})
                  </span>
                </span>
                <span className="font-medium text-zinc-950 dark:text-zinc-50">
                  {formatRating(g.average)}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Geschmackszwilling">
          {stats.twins.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Noch keine gemeinsamen Filme mit anderen.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {stats.twins.map((t, index) => (
                <li key={t.userId} className="flex justify-between gap-3">
                  <span
                    className={
                      index === 0
                        ? "font-medium text-zinc-950 dark:text-zinc-50"
                        : "text-zinc-700 dark:text-zinc-300"
                    }
                  >
                    {index === 0 && "👯 "}
                    {t.userName}{" "}
                    <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                      ({t.commonCount} gemeinsam)
                    </span>
                  </span>
                  <span className="shrink-0 text-zinc-600 dark:text-zinc-400">
                    Ø {formatRating(t.meanAbsDiff)} Abstand
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
