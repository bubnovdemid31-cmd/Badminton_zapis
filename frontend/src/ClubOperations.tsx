import { useEffect, useState } from "react";
import { api } from "./api";
import { Empty, Field, Form, Loading, Modal, Notice } from "./components";
import {
  dateTime,
  money,
  sessionFormat,
  type ClubInfo,
  type PublicData,
  type SiteContent,
  type TrainingFormat,
  type WaitlistEntry,
} from "./types";

export function Waitlist({
  timezone,
  admin = false,
}: {
  timezone: string;
  admin?: boolean;
}) {
  const [rows, setRows] = useState<WaitlistEntry[] | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const path = admin ? "/admin/waitlist" : "/account/waitlist";
  useEffect(() => {
    let current = true;
    api<WaitlistEntry[]>(path)
      .then((list) => {
        if (current) setRows(list);
      })
      .catch((e: Error) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [path]);
  async function change(row: WaitlistEntry, approve: boolean) {
    setActive(row.id);
    setError("");
    try {
      if (approve)
        await api(
          path + "/" + encodeURIComponent(row.id) + "/book",
          "POST",
          {},
        );
      else
        await api(
          path + "/" + encodeURIComponent(admin ? row.id : row.sessionId),
          "DELETE",
        );
      setRows((current) => current?.filter(({ id }) => id !== row.id) ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActive("");
    }
  }
  return (
    <section>
      {admin && (
        <p className="muted">
          Участники показаны в порядке добавления. Запись подтверждает
          администратор, когда освободится место.
        </p>
      )}
      {error && <Notice error>{error}</Notice>}
      {rows ? (
        rows.length ? (
          <div className="booking-list">
            {rows.map((row) => (
              <article key={row.id} className="booking-row">
                <div>
                  <h3>{sessionFormat(row.session)}</h3>
                  <p>
                    {dateTime(row.session.startsAt, timezone)} ·{" "}
                    {row.session.court.venue.name}
                  </p>
                  {row.user && (
                    <p>
                      {row.user.name} · {row.user.phone || row.user.email}
                    </p>
                  )}
                </div>
                <div className="actions">
                  {admin && (
                    <button
                      className="button"
                      disabled={!!active || row.user?.blocked}
                      onClick={() => void change(row, true)}
                    >
                      Записать
                    </button>
                  )}
                  <button
                    className="button outline"
                    disabled={!!active}
                    onClick={() => void change(row, false)}
                  >
                    {admin ? "Удалить из очереди" : "Выйти из листа"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty>Лист ожидания пуст.</Empty>
        )
      ) : (
        !error && <Loading />
      )}
    </section>
  );
}

export function EmailStatus() {
  const [status, setStatus] = useState<{
    configured: boolean;
    queued: number;
    failed: number;
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    api<NonNullable<typeof status>>("/admin/email-status")
      .then(setStatus)
      .catch((e: Error) => setError(e.message));
  }, []);
  return (
    <div className="panel settings-panel">
      <h2>Почтовые уведомления</h2>
      {error ? (
        <Notice error>{error}</Notice>
      ) : status ? (
        <p>
          {status.configured ? "SMTP настроен." : "SMTP пока не настроен."} В
          очереди: {status.queued}. Ошибки отправки: {status.failed}.
        </p>
      ) : (
        <Loading />
      )}
    </div>
  );
}

export function FormatDirectory({ onChange }: { onChange: () => void }) {
  const [formats, setFormats] = useState<TrainingFormat[]>([]);
  const [selected, setSelected] = useState<TrainingFormat | null>();
  const [error, setError] = useState("");
  const refresh = () =>
    api<TrainingFormat[]>("/admin/formats").then(setFormats);
  useEffect(() => {
    void refresh().catch((e: Error) => setError(e.message));
  }, []);
  return (
    <>
      {error && <Notice error>{error}</Notice>}
      <button className="button toolbar" onClick={() => setSelected(null)}>
        + Добавить формат
      </button>
      <div className="resources-grid">
        {formats.map((item) => (
          <article className="panel" key={item.id}>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <p>
              {item.duration} мин · {money(item.price)} · до {item.capacity}{" "}
              участников
            </p>
            {item.archived && <p>В архиве</p>}
            <button
              className="button outline"
              onClick={() => setSelected(item)}
            >
              Редактировать
            </button>
          </article>
        ))}
      </div>
      {selected !== undefined && (
        <Modal title="Формат тренировки" onClose={() => setSelected(undefined)}>
          <Form
            submit={async (form) => {
              await api(
                "/admin/formats" + (selected ? "/" + selected.id : ""),
                selected ? "PATCH" : "POST",
                {
                  name: form.get("name"),
                  description: form.get("description"),
                  preparation: form.get("preparation"),
                  duration: Number(form.get("duration")),
                  capacity: Number(form.get("capacity")),
                  price: Math.round(Number(form.get("price")) * 100),
                  archived: form.has("archived"),
                },
              );
              setSelected(undefined);
              await refresh();
              onChange();
            }}
          >
            <Field label="Название" name="name" value={selected?.name} />
            <label>
              Описание
              <textarea
                name="description"
                maxLength={1500}
                defaultValue={selected?.description}
              />
            </label>
            <Field
              label="Уровень подготовки"
              name="preparation"
              value={selected?.preparation}
              required={false}
            />
            <Field
              label="Продолжительность, мин"
              name="duration"
              type="number"
              value={selected?.duration ?? 90}
              min={15}
              max={480}
            />
            <Field
              label="Стоимость, ₽"
              name="price"
              type="number"
              value={selected ? selected.price / 100 : 650}
              min={0}
            />
            <Field
              label="Максимум участников"
              name="capacity"
              type="number"
              value={selected?.capacity ?? 26}
              min={1}
              max={100}
            />
            <label className="check">
              <input
                type="checkbox"
                name="archived"
                defaultChecked={selected?.archived}
              />
              В архиве
            </label>
          </Form>
        </Modal>
      )}
    </>
  );
}

export function SiteEditor({
  data,
  onChange,
}: {
  data: PublicData;
  onChange: () => void;
}) {
  const content = data.club.siteContent;
  const [catalog, setCatalog] = useState(data.club.publicInfo);
  const lines = (value: FormDataEntryValue | null) =>
    String(value)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  return (
    <div className="panel settings-panel">
      <h2>Публичные страницы</h2>
      <Form
        submit={async (form) => {
          const siteContent = {
            ...Object.fromEntries(form),
            benefits: lines(form.get("benefits")),
            trainingKit: lines(form.get("trainingKit")),
          };
          await api("/admin/site-content", "PUT", {
            siteContent,
            publicInfo: catalog,
          });
          onChange();
        }}
      >
        <Field
          label="Заголовок главной"
          name="homeTitle"
          value={content.homeTitle}
        />
        {(
          [
            ["description", "Описание клуба"],
            ["aboutTagline", "Подпись о клубе"],
            ["benefits", "Преимущества (по одному на строку)"],
            ["achievements", "Достижения"],
            ["trainingKit", "Что взять на тренировку (по одному на строку)"],
            ["trainingKitNote", "Условия проката"],
            ["contactNote", "Текст на странице контактов"],
          ] as const
        ).map(([field, label]) => (
          <label key={field}>
            {label}
            <textarea
              aria-label={label}
              name={field}
              defaultValue={
                Array.isArray(content[field])
                  ? (content[field] as string[]).join("\n")
                  : String(content[field])
              }
            />
          </label>
        ))}
        {(
          [
            ["logoUrl", "Ссылка на логотип"],
            ["teamPhotoUrl", "Ссылка на фото команды"],
            ["entrancePhotoUrl", "Ссылка на фото входа"],
            ["trainingPhotoUrl", "Ссылка на фото тренировок"],
          ] satisfies [keyof SiteContent, string][]
        ).map(([field, label]) => (
          <Field
            key={field}
            name={field}
            label={label}
            value={String(content[field])}
            required={false}
          />
        ))}
        {catalog && (
          <CatalogueFields
            catalog={catalog}
            venues={data.venues}
            onChange={setCatalog}
          />
        )}
      </Form>
    </div>
  );
}

const weekdays = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];
const slotPresets = {
  startsAt: "18:00",
  endsAt: "19:30",
  trainer: null,
  levelLabel: null,
  capacity: 26,
  format: "GROUP" as const,
};
function CatalogueFields({
  catalog,
  venues,
  onChange,
}: {
  catalog: ClubInfo;
  venues: PublicData["venues"];
  onChange: (value: ClubInfo) => void;
}) {
  const availableVenues = [
    ...catalog.venues.filter(
      (venue) => !venues.some((current) => current.id === venue.id),
    ),
    ...venues,
  ];
  const replaceOffer = (
    index: number,
    patch: Partial<ClubInfo["pricing"][number]>,
  ) =>
    onChange({
      ...catalog,
      pricing: catalog.pricing.map((offer, i) =>
        i === index ? { ...offer, ...patch } : offer,
      ),
    });
  const chooseDay = (day: string, slots: ClubInfo["week"][number]["slots"]) =>
    onChange({
      ...catalog,
      venues: availableVenues.map(({ id, name, address }) => ({
        id,
        name,
        address,
      })),
      week: weekdays.flatMap((name) => {
        if (name === day) return slots.length ? [{ day, slots }] : [];
        const existing = catalog.week.find((item) => item.day === name);
        return existing ? [existing] : [];
      }),
    });
  const venueOptions = availableVenues.map((venue) => (
    <option key={venue.id} value={venue.id}>
      {venue.name}
    </option>
  ));
  return (
    <>
      <details>
        <summary>Публичные тарифы</summary>
        {catalog.pricing.map((offer, index) => (
          <fieldset key={offer.id}>
            <label>
              Название
              <input
                value={offer.title}
                onChange={(e) => replaceOffer(index, { title: e.target.value })}
                required
              />
            </label>
            <label>
              Площадка
              <select
                value={
                  availableVenues.find((v) => v.name === offer.venue)?.id ?? ""
                }
                onChange={(e) =>
                  replaceOffer(index, {
                    venue:
                      availableVenues.find((v) => v.id === e.target.value)
                        ?.name ?? null,
                  })
                }
              >
                <option value="">По согласованию</option>
                {venueOptions}
              </select>
            </label>
            <label>
              Формат
              <select
                value={offer.format}
                onChange={(e) =>
                  replaceOffer(index, {
                    format: e.target
                      .value as ClubInfo["pricing"][number]["format"],
                  })
                }
              >
                <option value="GROUP">Игровая</option>
                <option value="MINIGROUP">Мини-группа</option>
                <option value="SPLIT">Сплит</option>
                <option value="PERSONAL">Индивидуальная</option>
              </select>
            </label>
            <label>
              Стоимость, ₽
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={offer.price / 100}
                onChange={(e) =>
                  replaceOffer(index, {
                    price: Math.round(Number(e.target.value) * 100),
                  })
                }
              />
            </label>
            <label>
              Максимум участников
              <input
                type="number"
                min={1}
                max={100}
                value={offer.capacity ?? ""}
                onChange={(e) =>
                  replaceOffer(index, {
                    capacity: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={offer.priceFrom}
                onChange={(e) =>
                  replaceOffer(index, { priceFrom: e.target.checked })
                }
              />
              Цена «от»
            </label>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                onChange({
                  ...catalog,
                  pricing: catalog.pricing.filter(
                    (item) => item.id !== offer.id,
                  ),
                })
              }
            >
              Удалить тариф
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          className="button outline"
          onClick={() =>
            onChange({
              ...catalog,
              pricing: [
                ...catalog.pricing,
                {
                  id: crypto.randomUUID(),
                  title: "Игровая тренировка",
                  venue: null,
                  format: "GROUP",
                  price: 65000,
                  priceFrom: false,
                  capacity: 26,
                },
              ],
            })
          }
        >
          Добавить тариф
        </button>
      </details>
      <details>
        <summary>Недельное расписание</summary>
        <p className="muted small">
          Этот шаблон виден на сайте. Занятия с записью публикуются в разделе
          «Расписание».
        </p>
        {weekdays.map((day) => {
          const slots =
            catalog.week.find((item) => item.day === day)?.slots ?? [];
          return (
            <fieldset key={day}>
              <legend>{day}</legend>
              {slots.map((slot, index) => {
                const update = (patch: Partial<typeof slot>) =>
                  chooseDay(
                    day,
                    slots.map((item, i) =>
                      i === index ? { ...item, ...patch } : item,
                    ),
                  );
                return (
                  <div className="editor-slot" key={index}>
                    <label>
                      Начало
                      <input
                        type="time"
                        value={slot.startsAt}
                        required
                        onChange={(e) => update({ startsAt: e.target.value })}
                      />
                    </label>
                    <label>
                      Окончание
                      <input
                        type="time"
                        value={slot.endsAt}
                        required
                        onChange={(e) => update({ endsAt: e.target.value })}
                      />
                    </label>
                    <label>
                      Площадка
                      <select
                        value={slot.venueId}
                        required
                        onChange={(e) => update({ venueId: e.target.value })}
                      >
                        {venueOptions}
                      </select>
                    </label>
                    <label>
                      Тренер
                      <input
                        value={slot.trainer ?? ""}
                        onChange={(e) =>
                          update({ trainer: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      Уровень
                      <input
                        value={slot.levelLabel ?? ""}
                        onChange={(e) =>
                          update({ levelLabel: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      Стоимость, ₽
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={slot.price === undefined ? "" : slot.price / 100}
                        onChange={(e) =>
                          update({
                            price: e.target.value
                              ? Math.round(Number(e.target.value) * 100)
                              : undefined,
                          })
                        }
                      />
                    </label>
                    <label>
                      Максимум участников
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={slot.capacity}
                        onChange={(e) =>
                          update({ capacity: Number(e.target.value) })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        chooseDay(
                          day,
                          slots.filter((_, i) => i !== index),
                        )
                      }
                    >
                      Удалить занятие
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="button outline"
                disabled={!availableVenues.length}
                onClick={() =>
                  chooseDay(day, [
                    ...slots,
                    { ...slotPresets, venueId: availableVenues[0].id },
                  ])
                }
              >
                Добавить время
              </button>
            </fieldset>
          );
        })}
      </details>
    </>
  );
}

type FinanceRow = {
  createdAt: string;
  amount: number;
  balanceAfter: number;
  kind: string;
  reason: string;
  method: string;
  user: { name: string };
};
const csvCell = (value: string) => {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
};
export function FinanceReport({ timezone }: { timezone: string }) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [report, setReport] = useState<{
    rows: FinanceRow[];
    from: string;
    to: string;
  }>();
  const rows = report?.rows ?? [];
  function download() {
    if (!report) return;
    const csv = [
      [
        "Дата",
        "Клиент",
        "Операция",
        "Сумма, ₽",
        "Баланс, ₽",
        "Способ",
        "Причина",
      ]
        .map(csvCell)
        .join(";"),
      ...rows.map((row) =>
        [
          csvCell(dateTime(row.createdAt, timezone)),
          csvCell(row.user.name),
          csvCell(row.kind),
          (row.amount / 100).toFixed(2).replace(".", ","),
          (row.balanceAfter / 100).toFixed(2).replace(".", ","),
          csvCell(row.method),
          csvCell(row.reason),
        ].join(";"),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `vladsmashclub-${report.from}-${report.to}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section>
      <div className="panel settings-panel">
        <h2>Операции по депозитам</h2>
        <Form
          label="Показать отчёт"
          submit={async (form) => {
            const from = String(form.get("from"));
            const to = String(form.get("to"));
            const rows = await api<FinanceRow[]>(
              "/admin/finance-report?" + new URLSearchParams({ from, to }),
            );
            setReport({ rows, from, to });
          }}
        >
          <Field
            label="С даты"
            name="from"
            type="date"
            value={today.slice(0, 7) + "-01"}
          />
          <Field label="По дату" name="to" type="date" value={today} />
        </Form>
      </div>
      {report && (
        <>
          <div className="actions toolbar">
            <strong>
              Зачислено{" "}
              {money(
                rows.reduce((sum, row) => sum + Math.max(row.amount, 0), 0),
              )}
            </strong>
            <strong>
              Списано{" "}
              {money(
                rows.reduce((sum, row) => sum - Math.min(row.amount, 0), 0),
              )}
            </strong>
            <button type="button" className="button outline" onClick={download}>
              Скачать CSV
            </button>
          </div>
          {rows.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Клиент</th>
                    <th>Причина</th>
                    <th>Сумма</th>
                    <th>Баланс</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={index}>
                      <td>{dateTime(row.createdAt, timezone)}</td>
                      <td>{row.user.name}</td>
                      <td>{row.reason}</td>
                      <td>{money(row.amount)}</td>
                      <td>{money(row.balanceAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>За выбранный период операций нет.</Empty>
          )}
        </>
      )}
    </section>
  );
}
