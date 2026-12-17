import { ClubPrices } from "./ClubInformation";
import { Schedule } from "./Schedule";
import { useEffect, useState, useCallback } from "react";
import { api } from "./api";
import {
  sessionFormat,
  levels,
  sessionPrice,
  dateTime,
  type PublicData,
  type User,
  type Session,
} from "./types";
import {
  Loading,
  Notice,
  Modal,
  Form,
  Field,
  Empty,
  PageTitle,
  VenueAddress,
} from "./components";
import { Account } from "./Account";
import { Admin } from "./Admin";
export function navigate(path: string) {
  window.location.hash = path;
}
function route() {
  const [path, query] = (window.location.hash.slice(1) || "/").split("?");
  return { path, query: new URLSearchParams(query) };
}
function BrandLogo({ src = "/logo.jpg" }: { src?: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="brand-logo-slot" role="img" aria-label="VladSmashClub">
      <img
        className="brand-logo-image"
        src={src}
        alt=""
        width={1280}
        height={853}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(false)}
        style={{ visibility: loaded ? "visible" : "hidden" }}
        decoding="async"
      />
    </span>
  );
}

export function App() {
  const [location, setLocation] = useState(route),
    [data, setData] = useState<PublicData | null>(null),
    [user, setUser] = useState<User | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [selected, setSelected] = useState<Session | null>(null),
    [success, setSuccess] = useState(""),
    [menu, setMenu] = useState(false);
  const reload = useCallback(async () => {
    const p = await api<PublicData>("/public");
    setData(p);
  }, []);
  async function boot() {
    setBusy(true);
    setError("");
    try {
      const [p, a] = await Promise.all([
        api<PublicData>("/public"),
        api<{ user: User | null }>("/auth/session"),
      ]);
      setData(p);
      setUser(a.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void boot();
    const change = () => {
      setLocation(route());
      setMenu(false);
      setSuccess("");
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const book = useCallback(
    (s: Session) => {
      if (!user) {
        navigate("/login?book=" + s.id);
        return;
      }
      setSelected(s);
      setSuccess("");
    },
    [user],
  );
  if (busy)
    return (
      <div className="boot">
        <div className="brand">
          <BrandLogo />
        </div>
        <Loading />
      </div>
    );
  if (error || !data)
    return (
      <main className="container section">
        <Notice error>{error || "Данные недоступны"}</Notice>
        <button className="button" onClick={() => void boot()}>
          Повторить
        </button>
      </main>
    );
  const { club } = data,
    content = club.siteContent,
    p = location.path;
  return (
    <>
      <header>
        <div className="container header-inner">
          <a className="brand" href="#/">
            <BrandLogo
              key={content.logoUrl}
              src={content.logoUrl || "/logo.jpg"}
            />
          </a>
          <button
            className="mobile-toggle icon-btn"
            aria-label="Меню"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            ☰
          </button>
          <nav className={menu ? "opened" : ""} aria-label="Основная навигация">
            {[
              ["/trainings", "Тренировки"],
              ["/coaches", "Тренеры"],
              ["/schedule", "Расписание"],
              ["/about", "О клубе"],
              ["/contacts", "Контакты"],
            ].map(([path, label]) => (
              <a
                key={path}
                href={"#" + path}
                className={p === path ? "active" : ""}
              >
                {label}
              </a>
            ))}
          </nav>
          <a className="account-link" href={user ? "#/account" : "#/login"}>
            {user ? "Личный кабинет" : "Войти"}
          </a>
        </div>
      </header>
      <main>
        {success && (
          <div className="container top-notice">
            <Notice>{success}</Notice>
          </div>
        )}
        {p === "/" && <Home data={data} book={book} signedIn={!!user} />}
        {p === "/trainings" && (
          <section className="container section training-page">
            <PageTitle title="Тренировки" />
            <ClubPrices data={data} />
            <section
              className={
                "training-kit" +
                (content.trainingPhotoUrl ? "" : " training-kit-text")
              }
            >
              {content.trainingPhotoUrl && (
                <img
                  src={content.trainingPhotoUrl}
                  alt=""
                  width={900}
                  height={600}
                  loading="lazy"
                />
              )}
              <div className="training-kit-copy">
                <h2>Что взять на тренировку</h2>
                <ul>
                  {content.trainingKit.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
                {content.trainingKitNote && <p>{content.trainingKitNote}</p>}
                <a className="button" href="#/schedule">
                  Выбрать занятие ↗
                </a>
              </div>
            </section>
          </section>
        )}
        {p === "/coaches" && (
          <section className="container section coaches-page">
            <PageTitle title="Тренеры" />
            <Coaches data={data} />
          </section>
        )}
        {p === "/schedule" && (
          <Schedule
            key={location.query.toString()}
            data={data}
            book={book}
            signedIn={!!user}
            query={location.query}
            bookingId={location.query.get("book") ?? ""}
          />
        )}
        {p === "/about" && (
          <section className="container section about-page">
            <PageTitle title="О клубе" />
            <div className="about-banner">
              <div className="about-copy">
                <h2>{club.name}</h2>
                <p className="multiline">{content.description}</p>
                {content.aboutTagline && (
                  <p>
                    <strong>{content.aboutTagline}</strong>
                  </p>
                )}
                {!!content.benefits.length && (
                  <section>
                    <h3>Преимущества</h3>
                    <ul>
                      {content.benefits.map((benefit, index) => (
                        <li key={index}>{benefit}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
              <PhotoPlaceholder
                label="Фото команды VladSmashClub"
                src={content.teamPhotoUrl}
              />
            </div>
            {content.achievements && (
              <section className="club-achievement">
                <h2>Достижения</h2>
                <p className="multiline">{content.achievements}</p>
              </section>
            )}
            <h2 className="space-top">Наши площадки</h2>
            <Venues data={data} />
            {!!club.faq?.length && (
              <section className="space-top club-faq">
                <h2>Частые вопросы</h2>
                {club.faq.map(({ question, answer }, index) => (
                  <details className="panel" key={index}>
                    <summary>{question}</summary>
                    <p className="multiline">{answer}</p>
                  </details>
                ))}
              </section>
            )}
          </section>
        )}
        {p === "/contacts" && (
          <section className="container section contacts-page">
            <PageTitle title="Контакты клуба" />
            <div className="contact-grid">
              <div className="contact-card">
                <h2>Администратор</h2>
                {club.contactName && (
                  <p className="contact-person">{club.contactName}</p>
                )}
                <p className="contact-phone">
                  {/^\+?[\d ()-]{7,}$/.test(club.phone) ? (
                    <a href={"tel:" + club.phone.replace(/[^+\d]/g, "")}>
                      {club.phone}
                    </a>
                  ) : (
                    club.phone
                  )}
                </p>
                {club.email && (
                  <a href={"mailto:" + club.email}>{club.email}</a>
                )}
                <p>{club.address}</p>
                <p className="muted small">Время клуба: {club.timezone}</p>
                {content.contactNote && <p>{content.contactNote}</p>}
                <a className="text-link" href="#/coaches">
                  Телефоны и Telegram тренеров ↗
                </a>
              </div>
              <PhotoPlaceholder
                label="Фото входа в клуб"
                src={content.entrancePhotoUrl}
              />
            </div>
            <h2 className="space-top">Площадки</h2>
            <Venues data={data} />
          </section>
        )}
        {(p === "/login" || p === "/register") && (
          <Auth
            register={p === "/register"}
            bookingId={location.query.get("book") ?? ""}
            returnToSchedule={location.query.get("return") === "schedule"}
            onAuth={setUser}
          />
        )}
        {p === "/account" &&
          (user ? (
            <Account
              user={user}
              data={data}
              setUser={setUser}
              logout={async () => {
                await api("/auth/logout", "POST", {});
                await api("/auth/session");
                setUser(null);
                navigate("/");
              }}
            />
          ) : (
            <section className="container section">
              <Empty>Войдите, чтобы увидеть свои записи.</Empty>
              <a className="button" href="#/login">
                Войти
              </a>
            </section>
          ))}
        {p.startsWith("/admin") &&
          (user?.role === "ADMIN" ? (
            <Admin data={data} reloadPublic={reload} />
          ) : (
            <section className="container section">
              <Notice error>
                Доступ к панели есть только у администратора.
              </Notice>
            </section>
          ))}
        {![
          "/",
          "/trainings",
          "/coaches",
          "/schedule",
          "/about",
          "/contacts",
          "/login",
          "/register",
          "/account",
          "/admin",
        ].includes(p) &&
          !p.startsWith("/admin") && (
            <section className="container section">
              <PageTitle title="Страница не найдена" />
              <a href="#/">На главную</a>
            </section>
          )}
      </main>
      <footer>
        <div className="container footer-inner">
          <a className="brand" href="#/">
            <BrandLogo
              key={content.logoUrl}
              src={content.logoUrl || "/logo.jpg"}
            />
          </a>
          <div>
            <a href="#/schedule">Расписание</a>
            <a href="#/contacts">Контакты</a>
            {user?.role === "ADMIN" && <a href="#/admin">Администратор</a>}
          </div>
          <small>© {new Date().getFullYear()} · VladSmashClub</small>
        </div>
      </footer>
      {selected && (
        <Modal title="Подтверждение записи" onClose={() => setSelected(null)}>
          <span className="tag">{sessionFormat(selected)}</span>
          <h3>{dateTime(selected.startsAt, club.timezone)}</h3>
          <p>
            {selected.trainer.name} · {selected.court.venue.name},{" "}
            {selected.court.name}
          </p>
          <p>
            <VenueAddress venue={selected.court.venue} />
          </p>
          <p>
            {selected.allowedLevels?.length
              ? selected.allowedLevels.map(({ level }) => level.name).join(", ")
              : selected.format === "GROUP"
                ? "Все уровни"
                : levels[selected.level]}{" "}
            ·{" "}
            {Math.round(
              (+new Date(selected.endsAt) - +new Date(selected.startsAt)) /
                60000,
            )}{" "}
            мин · {sessionPrice(selected)}
          </p>
          {selected.priceFrom && (
            <Notice>
              Указана начальная стоимость. Итоговую цену согласуйте с тренером
              до занятия.
            </Notice>
          )}
          <Notice>
            Отмена бесплатна в первые 30 минут после записи. Позже, если до
            начала меньше {club.cancelHours} ч, стоимость удерживается. Если
            место займёт другой участник, деньги вернутся на депозит.
          </Notice>
          <Form
            label="Подтвердить запись"
            submit={async (f) => {
              await api("/account/bookings", "POST", {
                sessionId: selected.id,
                ...(selected.format === "KIDS"
                  ? {
                      childName: String(f.get("childName")),
                      childAge: Number(f.get("childAge")),
                    }
                  : {}),
              });
              setSelected(null);
              navigate("/account");
              setSuccess(
                "Вы записаны! Тренировка появилась в личном кабинете.",
              );
            }}
          >
            {selected.format === "KIDS" && (
              <>
                <Field label="Имя ребёнка" name="childName" />
                <Field
                  label="Возраст ребёнка"
                  name="childAge"
                  type="number"
                  min={3}
                  max={17}
                />
              </>
            )}
          </Form>
        </Modal>
      )}
    </>
  );
}
function PhotoPlaceholder({ label, src }: { label: string; src?: string }) {
  if (src)
    return <img className="club-photo" src={src} alt={label} loading="lazy" />;
  return (
    <div className="photo-placeholder">
      <span>{label}</span>
    </div>
  );
}

const coachOrder = new Map([
  ["club-darya-t", "Главный тренер"],
  ["club-polina-t", "Главный тренер"],
  ["club-georgy-b", ""],
  ["club-polina-d", ""],
]);

function Coaches({ data }: { data: PublicData }) {
  const trainersById = new Map(
    data.trainers.map((trainer) => [trainer.id, trainer]),
  );
  const trainers = [
    ...[...coachOrder.keys()].flatMap((id) => {
      const trainer = trainersById.get(id);
      return trainer ? [trainer] : [];
    }),
    ...data.trainers.filter((trainer) => !coachOrder.has(trainer.id)),
  ];
  return trainers.length ? (
    <div className="coaches-grid">
      {trainers.map((t) => (
        <article className="coach" key={t.id} aria-labelledby={"coach-" + t.id}>
          <div className="coach-portrait">
            <PhotoPlaceholder
              label={`Фото тренера — ${t.name}`}
              src={t.photoUrl}
            />
          </div>
          <div className="coach-content">
            <div className="coach-heading">
              <h3 id={"coach-" + t.id}>{t.name}</h3>
              {coachOrder.get(t.id) && (
                <span className="coach-role">{coachOrder.get(t.id)}</span>
              )}
            </div>
            <p className="coach-bio multiline">{t.bio}</p>
            <a
              className="button outline coach-schedule"
              href={"#/schedule?trainer=" + t.id}
            >
              Тренировки тренера <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="coach-links">
            {t.phone && (
              <a href={"tel:" + t.phone.replace(/[^+\d]/g, "")}>{t.phone}</a>
            )}
            {t.telegram && <a href={"https://t.me/" + t.telegram}>Telegram</a>}
          </div>
        </article>
      ))}
    </div>
  ) : (
    <Empty>Тренеры скоро появятся.</Empty>
  );
}
function Venues({ data }: { data: PublicData }) {
  return (
    <div className="venues-grid">
      {data.venues.map((v) => (
        <article className="panel venue" key={v.id}>
          <PhotoPlaceholder label={`Фото зала — ${v.name}`} src={v.photoUrl} />
          <div className="venue-content">
            <h3>{v.name}</h3>
            <p>
              <VenueAddress venue={v} />
            </p>
            {!!v.courts.length && (
              <p className="muted">{v.courts.map((c) => c.name).join(" · ")}</p>
            )}
            {v.entrance && (
              <p>
                <strong>Вход</strong> {v.entrance}
              </p>
            )}
            {v.parking && (
              <p>
                <strong>Парковка</strong> {v.parking}
              </p>
            )}
            <a href={"#/schedule?venue=" + v.id}>Расписание площадки ↗</a>
          </div>
        </article>
      ))}
    </div>
  );
}
function Home({
  data,
  book,
  signedIn,
}: {
  data: PublicData;
  signedIn: boolean;
  book: (s: Session) => void;
}) {
  return (
    <>
      <section className="container court-hero">
        <div>
          <h1>{data.club.siteContent.homeTitle}</h1>
          <a href="#/schedule" className="button">
            Записаться на тренировку <span aria-hidden="true">→</span>
          </a>
        </div>
        <nav className="court-links" aria-label="Расписание по уровню">
          <a href="#/schedule?playerLevel=Б3">
            Новичкам <span aria-hidden="true">→</span>
          </a>
          <a href="#/schedule?playerLevel=Б1,Б2">
            Опытным <span aria-hidden="true">→</span>
          </a>
        </nav>
      </section>
      <Schedule data={data} book={book} signedIn={signedIn} preview />
      <section className="container section">
        <div className="section-head">
          <h2>Тарифы</h2>
          <a className="text-link" href="#/trainings">
            Все тренировки ↗
          </a>
        </div>
        <ClubPrices data={data} />
      </section>
      <section className="container section">
        <div className="section-head">
          <h2>Тренеры</h2>
          <a className="text-link" href="#/coaches">
            Все тренеры ↗
          </a>
        </div>
        <Coaches data={data} />
      </section>
      <section className="container section home-venues">
        <div className="section-head">
          <h2>Площадки</h2>
          <a className="text-link" href="#/contacts">
            Контакты ↗
          </a>
        </div>
        <Venues data={data} />
      </section>
    </>
  );
}
function Auth({
  register,
  bookingId,
  onAuth,
  returnToSchedule,
}: {
  register: boolean;
  bookingId: string;
  onAuth: (user: User) => void;
  returnToSchedule: boolean;
}) {
  return (
    <section className="container section auth-layout">
      <div className="auth-form panel" key={register ? "register" : "login"}>
        <PageTitle title={register ? "Регистрация" : "Вход"} />
        {bookingId && !register && (
          <p className="muted">Войдите, чтобы продолжить запись.</p>
        )}
        <Form
          label={register ? "Зарегистрироваться" : "Войти"}
          submit={async (f) => {
            const result = await api<{ user: User }>(
              register ? "/auth/register" : "/auth/login",
              "POST",
              {
                email: String(f.get("email")),
                password: String(f.get("password")),
                ...(register
                  ? {
                      name: String(f.get("name")),
                      phone: String(f.get("phone") ?? ""),
                    }
                  : {}),
              },
            );
            onAuth(result.user);
            navigate(
              bookingId
                ? "/schedule?book=" + bookingId
                : returnToSchedule
                  ? "/schedule"
                  : "/account",
            );
          }}
        >
          {register && <Field label="Ваше имя" name="name" />}
          <Field label="Email" name="email" type="email" />
          {register && (
            <label>
              Телефон
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={30}
              />
            </label>
          )}
          <label>
            Пароль
            <input
              name="password"
              type="password"
              required
              minLength={register ? 10 : 1}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register && (
            <p className="small muted">
              Минимум 10 символов. Не используйте пароль от других сайтов. Имя,
              email, телефон и записи сохраняются в профиле. Указанный телефон
              виден администратору клуба.
            </p>
          )}
        </Form>
        <p className="small">
          {register ? "Уже есть аккаунт?" : "Нет аккаунта?"}{" "}
          <a
            href={
              "#" +
              (register ? "/login" : "/register") +
              (bookingId
                ? "?book=" + bookingId
                : returnToSchedule
                  ? "?return=schedule"
                  : "")
            }
          >
            {register ? "Войти" : "Зарегистрироваться"}
          </a>
        </p>
      </div>
    </section>
  );
}
