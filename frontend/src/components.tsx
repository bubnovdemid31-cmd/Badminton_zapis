import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  formats,
  levels,
  sessionPrice,
  time,
  type Session,
  type Club,
  type Venue,
} from "./types";
const venueMapUrls: Readonly<Record<string, string>> = {
  "club-youth": "https://2gis.ru/vladivostok/geo/3518965490049488",
  "club-dynamo-sporta": "https://2gis.ru/vladivostok/geo/70000001029152640",
};

export function VenueAddress({
  venue,
}: {
  venue: Pick<Venue, "id" | "name" | "address">;
}) {
  const href = venueMapUrls[venue.id];
  if (!href) return venue.address;
  const label =
    venue.address && venue.address !== "Адрес уточняется"
      ? venue.address + " · 2ГИС"
      : "Адрес в 2ГИС";
  return (
    <a
      className="venue-map-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label + " — " + venue.name}
    >
      {label} <span aria-hidden="true">↗</span>
    </a>
  );
}

export function PageTitle({ title, text }: { title: string; text?: string }) {
  return (
    <div className="page-title site-page-title">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
    </div>
  );
}

export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={"notice " + (error ? "error" : "")}
    >
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span />
      Загружаем данные…
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <span>↗</span>
      <p>{children}</p>
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const root = ref.current;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab" && root) {
        const fields = [
          ...root.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],input,select,textarea,[tabindex="0"]',
          ),
        ];
        const first = fields[0],
          last = fields[fields.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <section
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button
            autoFocus
            aria-label="Закрыть"
            className="icon-btn"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Form({
  children,
  submit,
  label = "Сохранить",
  onSuccess,
}: {
  children: ReactNode;
  submit: (data: FormData) => Promise<void>;
  label?: string;
  onSuccess?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await submit(new FormData(e.currentTarget));
      setDone(true);
      onSuccess?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={send}>
      {children}
      {error && <Notice error>{error}</Notice>}
      {done && <Notice>Сохранено успешно</Notice>}
      <button className="button" disabled={busy}>
        {busy ? "Сохраняем…" : label}
      </button>
    </form>
  );
}
export function Field({
  label,
  name,
  type = "text",
  value,
  required = true,
  min,
  max,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  min?: number | string;
  max?: number | string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        min={min}
        max={max}
      />
    </label>
  );
}
export function SessionCard({
  s,
  club,
  onBook,
  showDate,
}: {
  s: Session;
  club: Club;
  onBook: (s: Session) => void;
  showDate: boolean;
}) {
  const left = s.capacity - s._count.bookings;
  const level = s.allowedLevels?.length
    ? s.allowedLevels.map(({ level }) => level.name).join(", ")
    : s.format === "GROUP"
      ? "Все уровни"
      : levels[s.level];
  const title = s.format === "GROUP" ? "Игровая тренировка" : formats[s.format];
  return (
    <article className="booking-card">
      <div className="booking-card-time">
        {showDate && (
          <span>
            {new Intl.DateTimeFormat("ru-RU", {
              timeZone: club.timezone,
              day: "numeric",
              month: "short",
            }).format(new Date(s.startsAt))}
          </span>
        )}
        <time dateTime={s.startsAt}>{time(s.startsAt, club.timezone)}</time>
        <span>
          до <time dateTime={s.endsAt}>{time(s.endsAt, club.timezone)}</time>
        </span>
      </div>
      <div className="booking-card-details">
        <h3>{title}</h3>
        <p>{level}</p>
        <p>{s.trainer.name}</p>
        <p className="booking-card-venue">
          {s.court.venue.name} · {s.court.name}
        </p>
        <p>
          <VenueAddress venue={s.court.venue} />
        </p>
      </div>
      <div className="booking-card-action">
        <strong>{sessionPrice(s)}</strong>
        <span className="booking-card-seats" data-few={left <= 2}>
          {left > 0 ? `${left} из ${s.capacity} мест` : "Мест нет"}
        </span>
        <button
          className="button"
          disabled={!s.open || left <= 0}
          onClick={() => onBook(s)}
        >
          {!s.open
            ? "Запись закрыта"
            : left <= 0
              ? "Группа набрана"
              : "Записаться ↗"}
        </button>
      </div>
    </article>
  );
}
