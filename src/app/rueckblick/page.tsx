import Link from "next/link";
import Image from "next/image";
import { auth } from "@/auth";
import { loadScreeningStats } from "@/lib/load-screening-stats";
import {
  formatDateTime,
  formatRating,
  formatScore,
  formatTip,
  toDateInputValue,
} from "@/lib/labels";
import {
  availableReviewYears,
  computeYearReview,
  type ReviewMovie,
} from "@/lib/year-review";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Berlin",
});

function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-zinc-50">
        {value}
      </p>
      {hint && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      )}
    </div>
  );
}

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
      <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
        {children}
      </div>
    </div>
  );
}

function MovieHighlight({
  title,
  emoji,
  movie,
  valueLabel,
}: {
  title: string;
  emoji: string;
  movie: ReviewMovie;
  valueLabel: string;
}) {
  return (
    <Link
      href={`/screenings/${movie.screeningId}`}
      className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
    >
      {movie.posterPath ? (
        <Image
          src={`https://image.tmdb.org/t/p/w154${movie.posterPath}`}
          alt={movie.title}
          width={56}
          height={84}
          className="shrink-0 rounded"
        />
      ) : (
        <span className="flex h-[84px] w-14 shrink-0 items-center justify-center rounded bg-zinc-100 text-2xl dark:bg-zinc-900">
          {emoji}
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {emoji} {title}
        </p>
        <p className="font-semibold text-zinc-950 dark:text-zinc-50">
          {movie.title}
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {formatDateTime(movie.date)} · {valueLabel}
        </p>
      </div>
    </Link>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
      {children}
    </h2>
  );
}

export default async function YearReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: yearParam } = await searchParams;
  const session = await auth();
  const viewerId = session?.user.id ?? "";
  const now = new Date();

  const screenings = await loadScreeningStats(now);
  const years = availableReviewYears(screenings);
  if (years.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
          Jahresrückblick
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Noch keine vergangenen Vorstellungen.
        </p>
      </main>
    );
  }

  const currentYear = Number(toDateInputValue(now).slice(0, 4));
  const requested = Number(yearParam);
  const year = years.includes(requested)
    ? requested
    : years.includes(currentYear)
      ? currentYear
      : years[0];
  const review = computeYearReview(screenings, year, viewerId);
  const scoreDelta =
    review.averageScore !== null && review.previousAverageScore !== null
      ? review.averageScore - review.previousAverageScore
      : null;
  const hours = Math.round(review.minutes / 60);
  const topCinemaVsGroup = review.group?.cinemaVsGroup[0];
  const bottomCinemaVsGroup =
    review.group && review.group.cinemaVsGroup.length > 1
      ? review.group.cinemaVsGroup[review.group.cinemaVsGroup.length - 1]
      : undefined;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Jahresrückblick
        </p>
        <h1 className="mt-1 text-3xl font-bold text-zinc-950 dark:text-zinc-50">
          Euer Sneak-Jahr {year}
        </h1>
        {year === currentYear && (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Das Jahr läuft noch – Stand heute.
          </p>
        )}
      </div>

      {years.length > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {years.map((y) => (
            <Link
              key={y}
              href={`/rueckblick?year=${y}`}
              className={
                y === year
                  ? "rounded-full border border-zinc-950 bg-zinc-950 px-3 py-1 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950"
                  : "rounded-full border border-zinc-200 px-3 py-1 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700"
              }
            >
              {y}
            </Link>
          ))}
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile
          label="Vorstellungen"
          value={review.screeningCount}
          hint={`${review.byType.SNEAK_PREVIEW} Sneak · ${review.byType.BLOODY_FRIDAY} Bloody`}
        />
        <Tile
          label="Im Kino gesessen"
          value={`${hours} h`}
          hint="Filmlaufzeit laut TMDB"
        />
        <Tile
          label="Ø Kino-Score"
          value={formatScore(review.averageScore)}
          hint={
            scoreDelta !== null
              ? `${formatScore(scoreDelta)} zu ${year - 1}`
              : `${review.ratedCount} Kino-Wertungen`
          }
        />
        <Tile
          label="Kino-Wertungen"
          value={review.ratedCount}
          hint={`von ${review.screeningCount} Vorstellungen`}
        />
      </section>

      {(review.best || review.worst || review.mostDivisive) && (
        <section className="flex flex-col gap-3">
          <Heading>Laut Kino</Heading>
          {review.best && (
            <MovieHighlight
              title="Film des Jahres"
              emoji="🥇"
              movie={review.best}
              valueLabel={`Kino ${formatScore(review.best.value)}`}
            />
          )}
          {review.worst && (
            <MovieHighlight
              title="Flop des Jahres"
              emoji="🍅"
              movie={review.worst}
              valueLabel={`Kino ${formatScore(review.worst.value)}`}
            />
          )}
          {review.mostDivisive && (
            <MovieHighlight
              title="Streitfilm des Jahres"
              emoji="⚔️"
              movie={{
                screeningId: review.mostDivisive.screeningId,
                title: review.mostDivisive.title,
                posterPath: review.mostDivisive.posterPath,
                date: review.mostDivisive.date,
                value: review.mostDivisive.score,
              }}
              valueLabel={`${Math.round(review.mostDivisive.gutPercent)} % gut, ${Math.round(review.mostDivisive.hundsmiserabelPercent)} % hundsmiserabel`}
            />
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {review.bestGenre && (
          <Card title="Bestes Genre">
            <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {review.bestGenre.label}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ø {formatScore(review.bestGenre.value)} aus{" "}
              {review.bestGenre.count} Filmen
            </p>
          </Card>
        )}
        {review.mostFrequentGenre && (
          <Card title="Häufigstes Genre">
            <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {review.mostFrequentGenre.label}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {review.mostFrequentGenre.count}× gelaufen
            </p>
          </Card>
        )}
        {review.bestMonth && (
          <Card title="Bester Monat">
            <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {review.bestMonth.label}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ø {formatScore(review.bestMonth.value)} aus{" "}
              {review.bestMonth.count} Filmen
            </p>
          </Card>
        )}
        {review.goodStreak && review.goodStreak.length > 1 && (
          <Card title="Längste Glückssträhne">
            <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {review.goodStreak.length} gute Filme am Stück
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {dateFormat.format(review.goodStreak.startDate)} –{" "}
              {dateFormat.format(review.goodStreak.endDate)}, alle ab +50
            </p>
          </Card>
        )}
        {review.repeatDirectors.length > 0 && (
          <Card title="Wiederholungstäter">
            <ul className="flex flex-col gap-1">
              {review.repeatDirectors.slice(0, 3).map((d) => (
                <li key={d.label} className="flex justify-between gap-3">
                  <span>{d.label}</span>
                  <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                    {d.count} Filme
                    {d.averageScore !== null &&
                      ` · Ø ${formatScore(d.averageScore)}`}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {review.group && (
        <section className="flex flex-col gap-3">
          <Heading>Laut Gruppe</Heading>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {review.group.ratingCount} Noten abgegeben. Lieblings- und
            Flopfilm zählen nur Filme, die du selbst bewertet hast.
          </p>
          {review.group.favorite && (
            <MovieHighlight
              title="Gruppenliebling"
              emoji="❤️"
              movie={review.group.favorite}
              valueLabel={`Gruppe ${formatRating(review.group.favorite.value)}`}
            />
          )}
          {review.group.flop && (
            <MovieHighlight
              title="Gruppenflop"
              emoji="💤"
              movie={review.group.flop}
              valueLabel={`Gruppe ${formatRating(review.group.flop.value)}`}
            />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {topCinemaVsGroup && topCinemaVsGroup.difference > 0 && (
              <Card title="Wir mochten ihn mehr als das Kino">
                <Link
                  href={`/screenings/${topCinemaVsGroup.screeningId}`}
                  className="font-semibold text-zinc-950 underline dark:text-zinc-50"
                >
                  {topCinemaVsGroup.title}
                </Link>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Gruppe besser als {Math.round(topCinemaVsGroup.groupPercentile)}{" "}
                  %, Kino besser als{" "}
                  {Math.round(topCinemaVsGroup.cinemaPercentile)} % der Filme
                </p>
              </Card>
            )}
            {bottomCinemaVsGroup && bottomCinemaVsGroup.difference < 0 && (
              <Card title="Das Kino mochte ihn mehr als wir">
                <Link
                  href={`/screenings/${bottomCinemaVsGroup.screeningId}`}
                  className="font-semibold text-zinc-950 underline dark:text-zinc-50"
                >
                  {bottomCinemaVsGroup.title}
                </Link>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Kino besser als{" "}
                  {Math.round(bottomCinemaVsGroup.cinemaPercentile)} %, Gruppe
                  besser als {Math.round(bottomCinemaVsGroup.groupPercentile)} %
                  der Filme
                </p>
              </Card>
            )}
            {review.group.deviators.length > 0 && (
              <Card title="Querdenker:in des Jahres">
                <ul className="flex flex-col gap-1">
                  {review.group.deviators.map((d, index) => (
                    <li key={d.userId} className="flex justify-between gap-3">
                      <span
                        className={
                          index === 0
                            ? "font-medium text-zinc-950 dark:text-zinc-50"
                            : ""
                        }
                      >
                        {index === 0 && "🦄 "}
                        {d.userId === viewerId ? "Du" : d.userName}
                      </span>
                      <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                        Ø {formatRating(d.meanAbsDiff)} vom Rest
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {review.group.mostActive.length > 0 && (
              <Card title="Fleißigste Bewerter:innen">
                <ul className="flex flex-col gap-1">
                  {review.group.mostActive.map((m, index) => (
                    <li key={m.userName} className="flex justify-between gap-3">
                      <span>
                        {index === 0 && "📝 "}
                        {m.userName}
                      </span>
                      <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                        {m.count} Noten
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </section>
      )}

      {review.predictions.entries.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading>Tippspiel</Heading>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card title="Tippkönig:in">
              <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                👑{" "}
                {review.predictions.entries
                  .filter((e) => e.rank === 1)
                  .map((e) => e.userName)
                  .join(" & ")}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {review.predictions.entries[0].wins}{" "}
                {review.predictions.entries[0].wins === 1 ? "Sieg" : "Siege"}{" "}
                aus {review.predictions.entries[0].tips}{" "}
                {review.predictions.entries[0].tips === 1 ? "Tipp" : "Tipps"}, Ø{" "}
                {formatRating(review.predictions.entries[0].averageDeviation)}{" "}
                daneben
              </p>
            </Card>
            {review.predictions.bestTip && (
              <Card title="Volltreffer des Jahres">
                <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  🎯 {review.predictions.bestTip.userName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {formatTip(review.predictions.bestTip.tip)}{" "}
                  getippt bei{" "}
                  <Link
                    href={`/screenings/${review.predictions.bestTip.screeningId}`}
                    className="underline"
                  >
                    {review.predictions.bestTip.title}
                  </Link>{" "}
                  (Kino: {formatScore(review.predictions.bestTip.actual)})
                </p>
              </Card>
            )}
          </div>
        </section>
      )}

      {review.personal.ratedCount > 0 && (
        <section className="flex flex-col gap-3">
          <Heading>Dein Jahr</Heading>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card title="Deine Noten">
              <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                {review.personal.ratedCount} Filme, Ø{" "}
                {formatRating(review.personal.average)}
              </p>
            </Card>
            {review.personal.top[0] && (
              <Card title="Dein Lieblingsfilm">
                <Link
                  href={`/screenings/${review.personal.top[0].screeningId}`}
                  className="text-lg font-semibold text-zinc-950 underline dark:text-zinc-50"
                >
                  {review.personal.top[0].title}
                </Link>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Deine Note: {formatRating(review.personal.top[0].rating)}
                </p>
              </Card>
            )}
            {review.personal.twins[0] && (
              <Card title="Dein Geschmackszwilling">
                <p className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  👯 {review.personal.twins[0].userName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Ø {formatRating(review.personal.twins[0].meanAbsDiff)}{" "}
                  Notenpunkte auseinander ({review.personal.twins[0].commonCount}{" "}
                  gemeinsame Filme)
                </p>
              </Card>
            )}
          </div>
        </section>
      )}

      {year < 2027 && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Gruppennoten und Tippspiel gibt es ab 2027. Ab dann kommen hier
          Gruppenliebling, Querdenker:in, Tippkönig:in und dein persönliches
          Jahr dazu.
        </p>
      )}
    </main>
  );
}
