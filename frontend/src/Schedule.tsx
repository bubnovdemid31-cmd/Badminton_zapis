import { useEffect, useState } from "react";
import { api } from "./api";
import { WeeklySchedule } from "./ClubInformation";
import { Empty, Loading, Notice, PageTitle, SessionCard } from "./components";
import {
  formats,
  type PublicData,
  type Session,
  type WaitlistEntry,
} from "./types";

const levelOptions = [
  ["Б3", "Б3"],
  ["Б2", "Б2"],
  ["Б1", "Б1"],
  ["Б1,Б2", "Б1 и Б2"],
] satisfies [string, string][];
const formatOptions = Object.entries(formats).filter(([id]) => id !== "KIDS");
const addDays = (date: Date, count: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + count);
  return next;
};
const calendarLabel = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "UTC" }).format(
    date,
  );
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

export function Schedule({
  data,
  book,
  signedIn,
  query,
  bookingId,
  preview = false,
}: {
  data: PublicData;
  book: (s: Session) => void;
  signedIn: boolean;
  query?: URLSearchParams;
  bookingId?: string;
  preview?: boolean;
}) {
  const { timezone } = data.club;
  const clubDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [today] = useState(
    () => new Date(clubDate.format(new Date()) + "T12:00:00Z"),
  );
  const [filters, setFilters] = useState(() => ({
    venue: query?.get("venue") ?? "",
    format: query?.get("customFormat")
      ? "custom:" + query.get("customFormat")
      : (formatOptions.find(([id]) => id === query?.get("format"))?.[0] ?? ""),
    trainer: query?.get("trainer") ?? "",
    playerLevel:
      levelOptions.find(([id]) => id === query?.get("playerLevel"))?.[0] ?? "",
  }));
  const [day, setDay] = useState("");
  const [week, setWeek] = useState(0);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [retry, setRetry] = useState(0);

  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [waitlistError, setWaitlistError] = useState("");
  const [waitlistPending, setWaitlistPending] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    api<WaitlistEntry[]>("/account/waitlist")
      .then((rows) => {
        if (current) setWaitlist(rows);
      })
      .catch((e: Error) => {
        if (current) setWaitlistError(e.message);
      });
    return () => {
      current = false;
    };
  }, [signedIn]);

  async function changeWaitlist(session: Session) {
    if (!signedIn) {
      window.location.hash = "/login?return=schedule";
      return;
    }
    const waiting = waitlist.some((item) => item.sessionId === session.id);
    const path = "/account/waitlist/" + encodeURIComponent(session.id);
    setWaitlistPending(true);
    setWaitlistError("");
    try {
      if (waiting) {
        await api(path, "DELETE");
        setWaitlist((items) =>
          items.filter((item) => item.sessionId !== session.id),
        );
      } else {
        const updated = await api<WaitlistEntry[]>(path, "POST", {}).then(() =>
          api<WaitlistEntry[]>("/account/waitlist"),
        );
        setWaitlist(updated);
      }
    } catch (e) {
      setWaitlistError((e as Error).message);
    } finally {
      setWaitlistPending(false);
    }
  }

  useEffect(() => {
    let current = true;
    setSessions(null);
    setError("");
    const params = new URLSearchParams(
      Object.entries(filters).filter(([, value]) => value),
    );
    if (filters.format.startsWith("custom:")) {
      params.delete("format");
      params.set("customFormat", filters.format.slice(7));
    }
    api<Session[]>("/sessions?" + params)
      .then((result) => {
        if (current)
          setSessions(result.filter((session) => session.format !== "KIDS"));
      })
      .catch((e: Error) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [filters, retry]);

  const [openedBooking, setOpenedBooking] = useState(false);
  useEffect(() => {
    if (!bookingId || !sessions || openedBooking) return;
    setOpenedBooking(true);
    const session = sessions.find((item) => item.id === bookingId);
    if (session) book(session);
    else
      setBookingError("Выбранное занятие больше недоступно. Выберите другое.");
  }, [book, bookingId, openedBooking, sessions]);

  const lastDay = addDays(today, 5);
  const firstDay = addDays(today, -((today.getUTCDay() + 6) % 7) + week * 7);
  const days = Array.from({ length: 7 }, (_, index) =>
    addDays(firstDay, index),
  );
  const monthStart = firstDay < today ? today : firstDay;
  const monthEnd = days[6] > lastDay ? lastDay : days[6];
  const startLabel = calendarLabel(monthStart, { month: "long" });
  const endLabel = calendarLabel(monthEnd, { month: "long" });
  const visible = sessions?.filter(
    (s) => !day || clubDate.format(new Date(s.startsAt)) === day,
  );
  const filterOptions: [keyof typeof filters, string, [string, string][]][] = [
    [
      "format",
      "Формат",
      [
        ...formatOptions,
        ...data.trainingFormats.map((item): [string, string] => [
          "custom:" + item.id,
          item.name,
        ]),
      ],
    ],
    [
      "trainer",
      "Тренер",
      data.trainers.map((trainer) => {
        const name = trainer.name;
        const duplicate = data.trainers.some(
          (other) => other.id !== trainer.id && other.name === name,
        );
        const role =
          trainer.id === "club-polina-t" || trainer.id === "club-darya-t"
            ? "главный тренер"
            : "тренер";
        return [trainer.id, duplicate ? `${name} · ${role}` : name];
      }),
    ],
    ["playerLevel", "Уровень", levelOptions],
  ];

  function changeWeek(next: number) {
    setWeek(next);
    const monday = addDays(firstDay, (next - week) * 7);
    setDay(dateKey(monday < today ? today : monday));
  }

  return (
    <section
      className={
        preview
          ? "container schedule-preview"
          : "container section schedule-page"
      }
    >
      {preview ? (
        <h2>Расписание</h2>
      ) : (
        <PageTitle title="Расписание тренировок" />
      )}
      <div className="booking-board" aria-label="Запись на тренировку">
        {preview ? (
          <div className="venue-pills" role="group" aria-label="Площадка">
            {[{ id: "", name: "Все залы" }, ...data.venues].map(
              ({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filters.venue === id}
                  onClick={() => setFilters({ ...filters, venue: id })}
                >
                  {name}
                </button>
              ),
            )}
          </div>
        ) : (
          <div className="schedule-filters">
            <label className="schedule-venue">
              <span className="visually-hidden">Площадка</span>
              <select
                value={filters.venue}
                onChange={(e) =>
                  setFilters({ ...filters, venue: e.target.value })
                }
              >
                <option value="">Все залы</option>
                {data.venues.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="schedule-filter-row">
              {filterOptions.map(([key, label, options]) => (
                <label key={key}>
                  {label}
                  <select
                    aria-label={label}
                    value={filters[key]}
                    onChange={(e) =>
                      setFilters({ ...filters, [key]: e.target.value })
                    }
                  >
                    <option value="">Все</option>
                    {options.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="calendar-heading">
          <strong>
            {startLabel === endLabel
              ? startLabel
              : startLabel + " – " + endLabel}
          </strong>
          <div className="calendar-actions">
            <button
              type="button"
              className="calendar-all"
              aria-pressed={!day}
              onClick={() => {
                setDay("");
                setWeek(0);
              }}
            >
              Все дни
            </button>
            <button
              type="button"
              aria-label="Предыдущая неделя"
              disabled={week === 0}
              onClick={() => changeWeek(week - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Следующая неделя"
              disabled={days[6] >= lastDay}
              onClick={() => changeWeek(week + 1)}
            >
              ›
            </button>
          </div>
        </div>
        <div
          className="calendar-days"
          role="group"
          aria-label="Дата тренировки"
        >
          {days.map((date) => {
            const id = dateKey(date);
            const hasSessions = sessions?.some(
              (s) => clubDate.format(new Date(s.startsAt)) === id,
            );
            return (
              <button
                key={id}
                type="button"
                disabled={date < today || date > lastDay}
                aria-label={calendarLabel(date, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                aria-pressed={id === day}
                onClick={() => setDay(id)}
              >
                <span>{calendarLabel(date, { weekday: "short" })}</span>
                <strong>{date.getUTCDate()}</strong>
                <i
                  className={hasSessions ? "has-sessions" : undefined}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
        {!preview && (
          <p className="schedule-note">
            Время клуба: {timezone} · Запись открывается за 5 дней
          </p>
        )}
        {bookingError && <Notice error>{bookingError}</Notice>}
        {waitlistError && <Notice error>{waitlistError}</Notice>}
        <div className="schedule-results" aria-live="polite">
          {error ? (
            <>
              <Notice error>{error}</Notice>
              <button className="button" onClick={() => setRetry(retry + 1)}>
                Повторить
              </button>
            </>
          ) : sessions === null ? (
            <Loading />
          ) : visible?.length ? (
            <div className="schedule-card-list">
              {(preview ? visible.slice(0, 3) : visible).map((session) => (
                <SessionCard
                  key={session.id}
                  s={session}
                  club={data.club}
                  onBook={book}
                  onWaitlist={(item) => void changeWaitlist(item)}
                  waiting={
                    signedIn &&
                    waitlist.some((item) => item.sessionId === session.id)
                  }
                  waitlistPending={waitlistPending}
                  showDate={!day}
                />
              ))}
            </div>
          ) : (
            <Empty>На выбранные даты по этим фильтрам занятий нет.</Empty>
          )}
        </div>
        {preview && (
          <a
            className="schedule-more"
            href={
              "#/schedule" +
              (filters.venue
                ? "?" + new URLSearchParams({ venue: filters.venue })
                : "")
            }
          >
            Всё расписание ↗
          </a>
        )}
      </div>
      {!preview && <WeeklySchedule data={data} />}
    </section>
  );
}
