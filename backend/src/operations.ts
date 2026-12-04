import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { fromZonedTime } from "date-fns-tz";
import { db, atomic, audit, AppError, settings } from "./db.js";
import { bookFromWaitlist, joinWaitlist } from "./booking.js";
import siteDefaults from "../site-content.json" with { type: "json" };

export const assetUrl = z
  .string()
  .trim()
  .max(800)
  .refine(
    (value) =>
      !value ||
      /^\/(?![/\\])[^\\\s]*$/.test(value) ||
      (/^https:\/\//i.test(value) && z.url().safeParse(value).success),
    "Укажите локальный путь или HTTPS-ссылку на изображение",
  );

const siteInput = z.object({
  homeTitle: z.string().trim().min(2).max(100),
  description: z.string().trim().min(1).max(4000),
  aboutTagline: z.string().trim().max(200),
  benefits: z.array(z.string().trim().min(1).max(300)).max(30),
  achievements: z.string().trim().max(4000),
  trainingKit: z.array(z.string().trim().min(1).max(200)).max(25),
  trainingKitNote: z.string().trim().max(2000),
  contactNote: z.string().trim().max(2000),
  teamPhotoUrl: assetUrl,
  entrancePhotoUrl: assetUrl,
  trainingPhotoUrl: assetUrl,
  logoUrl: assetUrl,
});
const text = z.string().trim().min(1).max(200);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const format = z.enum(["GROUP", "MINIGROUP", "SPLIT", "PERSONAL"]);
const capacity = z.coerce.number().int().min(1).max(100);
const price = z.coerce.number().int().min(0).max(100000000);
const publicInfoInput = z
  .object({
    version: z.number().int().min(3),
    venues: z
      .array(z.object({ id: text, name: text, address: z.string().max(300) }))
      .max(50),
    pricing: z
      .array(
        z.object({
          id: text,
          title: text,
          venue: text.nullable(),
          format,
          price,
          priceFrom: z.boolean(),
          capacity: capacity.nullable(),
        }),
      )
      .max(60),
    week: z
      .array(
        z.object({
          day: z.enum([
            "Понедельник",
            "Вторник",
            "Среда",
            "Четверг",
            "Пятница",
            "Суббота",
            "Воскресенье",
          ]),
          slots: z
            .array(
              z.object({
                venueId: text,
                startsAt: time,
                endsAt: time,
                trainer: text.nullable(),
                format,
                levelLabel: text.nullable(),
                capacity,
                price: price.optional(),
              }),
            )
            .max(40),
        }),
      )
      .max(7),
  })
  .superRefine((value, ctx) => {
    for (const [collection, values] of Object.entries({
      venues: value.venues.map((item) => item.id),
      pricing: value.pricing.map((item) => item.id),
      week: value.week.map((item) => item.day),
    })) {
      if (new Set(values).size !== values.length)
        ctx.addIssue({
          code: "custom",
          path: [collection],
          message: "Строки должны иметь уникальные идентификаторы",
        });
    }
    const venues = new Set(value.venues.map((venue) => venue.id));
    for (const day of value.week) {
      for (const slot of day.slots) {
        if (!venues.has(slot.venueId) || slot.startsAt >= slot.endsAt)
          ctx.addIssue({
            code: "custom",
            path: ["week"],
            message: "Проверьте площадку и время в недельном расписании",
          });
      }
    }
  });
const formatInput = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(1500),
  preparation: z.string().trim().max(150),
  duration: z.coerce.number().int().min(15).max(480),
  price,
  capacity,
  archived: z.boolean().default(false),
});

export function getSiteContent(value: unknown) {
  const validated = siteInput.safeParse(value);
  return validated.success ? validated.data : siteDefaults;
}

export function registerOperations(app: Express) {
  app.post("/api/account/waitlist/:sessionId", async (req, res) => {
    res
      .status(201)
      .json(await joinWaitlist(req.actor!, String(req.params.sessionId)));
  });
  app.delete("/api/account/waitlist/:sessionId", async (req, res) => {
    await db.waitlistEntry.deleteMany({
      where: { userId: req.actor!.id, sessionId: String(req.params.sessionId) },
    });
    res.json({ ok: true });
  });
  app.get("/api/account/waitlist", async (req, res) => {
    res.json(
      await db.waitlistEntry.findMany({
        where: {
          userId: req.actor!.id,
          session: { cancelled: false, startsAt: { gt: new Date() } },
        },
        include: {
          session: {
            include: {
              customFormat: true,
              court: { include: { venue: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    );
  });
  app.get("/api/admin/waitlist", async (_req, res) => {
    res.json(
      await db.waitlistEntry.findMany({
        where: { session: { cancelled: false, startsAt: { gt: new Date() } } },
        include: {
          session: {
            include: {
              customFormat: true,
              court: { include: { venue: true } },
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              phone: true,
              email: true,
              blocked: true,
            },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 500,
      }),
    );
  });
  app.post("/api/admin/waitlist/:id/book", async (req, res) =>
    res
      .status(201)
      .json(await bookFromWaitlist(req.actor!, String(req.params.id))),
  );
  app.get("/api/admin/email-status", async (_req, res) => {
    const [queued, failed] = await Promise.all([
      db.emailJob.count({ where: { sentAt: null, attempts: { lt: 8 } } }),
      db.emailJob.count({ where: { sentAt: null, attempts: { gte: 8 } } }),
    ]);
    res.json({
      configured: !!(process.env.SMTP_HOST && process.env.SMTP_FROM),
      queued,
      failed,
    });
  });
  app.delete("/api/admin/waitlist/:id", async (req, res) => {
    await atomic(async (tx) => {
      const id = String(req.params.id);
      if ((await tx.waitlistEntry.deleteMany({ where: { id } })).count)
        await audit(tx, req.actor!.id, "WAITLIST_REMOVED", id);
    });
    res.json({ ok: true });
  });
  app.patch("/api/admin/clients/:id/access", async (req, res) => {
    const { blocked } = z.object({ blocked: z.boolean() }).parse(req.body);
    const id = String(req.params.id);
    await atomic(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id },
        select: { role: true, blocked: true },
      });
      if (!user || user.role !== "CLIENT")
        throw new AppError("Доступ меняется только для клиентов", 400);
      if (user.blocked === blocked) return;
      await tx.user.update({
        where: { id },
        data: { blocked, authVersion: { increment: 1 } },
      });
      if (blocked) await tx.waitlistEntry.deleteMany({ where: { userId: id } });
      await audit(
        tx,
        req.actor!.id,
        blocked ? "CLIENT_BLOCKED" : "CLIENT_UNBLOCKED",
        id,
      );
    });
    res.json({ ok: true });
  });
  app.put("/api/admin/site-content", async (req, res) => {
    const { siteContent, publicInfo } = z
      .object({
        siteContent: siteInput,
        publicInfo: publicInfoInput.nullable(),
      })
      .parse(req.body);
    await atomic(async (tx) => {
      await settings(tx);
      await tx.settings.update({
        where: { id: "club" },
        data: { siteContent, ...(publicInfo ? { publicInfo } : {}) },
      });
      await audit(tx, req.actor!.id, "SITE_CONTENT_UPDATED", "club");
    });
    res.json({ ok: true });
  });
  app.get("/api/admin/formats", async (_req, res) => {
    res.json(await db.trainingFormat.findMany({ orderBy: { name: "asc" } }));
  });
  const saveFormat: RequestHandler = async (req, res) => {
    const data = formatInput.parse(req.body);
    const id = req.params.id ? String(req.params.id) : null;
    const saved = await atomic(async (tx) => {
      const result = id
        ? await tx.trainingFormat.update({ where: { id }, data })
        : await tx.trainingFormat.create({ data });
      await audit(tx, req.actor!.id, "FORMAT_SAVED", result.id);
      return result;
    });
    res.json(saved);
  };
  app.post("/api/admin/formats", saveFormat);
  app.patch("/api/admin/formats/:id", saveFormat);
  app.get("/api/admin/finance-report", async (req, res) => {
    const { from, to } = z
      .object({ from: z.iso.date(), to: z.iso.date() })
      .parse(req.query);
    const days = (+new Date(to) - +new Date(from)) / 86400000;
    if (days < 0 || days >= 366)
      throw new AppError("Выберите период не более 366 дней");
    const club = await settings();
    const nextDay = new Date(+new Date(to) + 86400000)
      .toISOString()
      .slice(0, 10);
    const entries = await db.ledgerEntry.findMany({
      where: {
        createdAt: {
          gte: fromZonedTime(from + "T00:00:00", club.timezone),
          lt: fromZonedTime(nextDay + "T00:00:00", club.timezone),
        },
      },
      select: {
        createdAt: true,
        amount: true,
        balanceAfter: true,
        kind: true,
        reason: true,
        method: true,
        user: { select: { name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    res.json(entries);
  });
}
