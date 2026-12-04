import { formatInTimeZone } from "date-fns-tz";
import nodemailer from "nodemailer";
import { db, atomic, settings, type Tx } from "./db.js";

function sessionDetails(startsAt: Date, timezone: string, venue: string) {
  return `${formatInTimeZone(startsAt, timezone, "dd.MM.yyyy HH:mm (XXX)")} · ${venue}`;
}

export async function queueSessionEmail(
  tx: Tx,
  session: { id: string; startsAt: Date; updated?: boolean },
  timezone: string,
) {
  const attendees = await tx.booking.findMany({
    where: { sessionId: session.id, status: "BOOKED", userId: { not: null } },
    include: {
      user: true,
      session: { include: { court: { include: { venue: true } } } },
    },
  });
  const title = session.updated
    ? "Изменение тренировки"
    : "Тренировка отменена";
  for (const { id, user, session: details } of attendees) {
    if (!user || user.blocked) continue;
    const when = sessionDetails(
      session.startsAt,
      timezone,
      details.court.venue.name,
    );
    await tx.emailJob.create({
      data: {
        id: `session:${id}:${crypto.randomUUID()}`,
        email: user.email,
        subject: `VladSmashClub · ${title}`,
        body: `${title}. ${session.updated ? "Актуальное время и площадка" : "Время и площадка отменённой тренировки"}: ${when}. Подробности есть в личном кабинете.`,
      },
    });
  }
}

async function queueReminders() {
  const now = new Date();
  const upcoming = await db.booking.findMany({
    where: {
      status: "BOOKED",
      user: { blocked: false, emailNotifications: true },
      session: {
        cancelled: false,
        startsAt: { gt: now, lte: new Date(+now + 86400000) },
      },
    },
    include: {
      user: true,
      session: { include: { court: { include: { venue: true } } } },
    },
  });
  if (!upcoming.length) return;
  const club = await settings();
  const today = formatInTimeZone(now, club.timezone, "yyyy-MM-dd");
  for (const { id, user, session } of upcoming) {
    if (
      !user ||
      formatInTimeZone(session.startsAt, club.timezone, "yyyy-MM-dd") === today
    )
      continue;
    const key = `reminder:${id}:${+session.startsAt}`;
    await db.emailJob.upsert({
      where: { id: key },
      update: {},
      create: {
        id: key,
        email: user.email,
        subject: "VladSmashClub · Напоминание о тренировке",
        body: `Вы записаны на тренировку. ${sessionDetails(session.startsAt, club.timezone, session.court.venue.name)}.`,
      },
    });
  }
}

export function startEmailWorker() {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from || process.env.NODE_ENV === "test") return () => {};
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 10000,
    socketTimeout: 15000,
    ...(process.env.SMTP_USER
      ? {
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD ?? "",
          },
        }
      : {}),
  });
  let working = false;
  const run = async () => {
    if (working) return;
    working = true;
    try {
      await queueReminders();
      const jobs = await db.emailJob.findMany({
        where: {
          sentAt: null,
          runAt: { lte: new Date() },
          attempts: { lt: 8 },
        },
        orderBy: { runAt: "asc" },
        take: 30,
      });
      for (const job of jobs) {
        const claimed = await atomic((tx) =>
          tx.emailJob.updateMany({
            where: { id: job.id, sentAt: null, attempts: job.attempts },
            data: {
              attempts: { increment: 1 },
              runAt: new Date(
                Date.now() + Math.min(60, 2 ** (job.attempts + 1)) * 60000,
              ),
            },
          }),
        );
        if (!claimed.count) continue;
        try {
          let deliver = true;
          if (job.id.startsWith("reminder:")) {
            const [, bookingId, startsAt] = job.id.split(":");
            deliver = !!(await db.booking.findFirst({
              where: {
                id: bookingId,
                status: "BOOKED",
                user: { blocked: false, emailNotifications: true },
                session: {
                  startsAt: {
                    equals: new Date(Number(startsAt)),
                    gt: new Date(),
                  },
                  cancelled: false,
                },
              },
              select: { id: true },
            }));
          }
          if (deliver)
            await transport.sendMail({
              from,
              to: job.email,
              subject: job.subject,
              text: job.body,
            });
          await db.emailJob.update({
            where: { id: job.id },
            data: { sentAt: new Date() },
          });
        } catch {
          console.error("Ошибка отправки уведомления по email", job.id);
        }
      }
      await db.emailJob.deleteMany({
        where: { sentAt: { lt: new Date(Date.now() - 30 * 86400000) } },
      });
    } catch (error) {
      console.error(
        "Ошибка обработки очереди email",
        error instanceof Error ? error.name : "",
      );
    } finally {
      working = false;
    }
  };
  const timer = setInterval(() => void run(), 60000);
  timer.unref();
  void run();
  return () => clearInterval(timer);
}
