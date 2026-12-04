import "dotenv/config";
import { before, after, beforeEach } from "node:test";
import { hash } from "bcryptjs";
import { db, type Actor } from "../src/db.js";
import { app } from "../src/app.js";
import type { Server } from "node:http";
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL ||
  !process.env.TEST_DATABASE_URL.endsWith("club-test.db")
)
  throw new Error("Tests require an isolated temporary SQLite file");
export const a: Actor = { id: "a", role: "CLIENT" },
  b: Actor = { id: "b", role: "CLIENT" },
  root: Actor = { id: "admin", role: "ADMIN" };
let server: Server, base: string, passwordHash: string;
export const future = (h: number) => new Date(Date.now() + h * 3600000);
export async function fixtureSession(
  id: string,
  h = 48,
  capacity = 1,
  trainerId = "t1",
  courtId = "c1",
  format: "GROUP" | "PERSONAL" | "KIDS" = "GROUP",
) {
  return db.session.create({
    data: {
      id,
      startsAt: future(h),
      endsAt: future(h + 1),
      trainerId,
      courtId,
      format,
      level: "BEGINNER",
      price: 90000,
      capacity,
    },
  });
}
before(async () => {
  passwordHash = await hash("test-password-123", 12);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + (server.address() as { port: number }).port;
});
beforeEach(async () => {
  for (const table of [
    "WaitlistEntry",
    "EmailJob",
    "SessionLevel",
    "LedgerEntry",
    "Audit",
    "Booking",
    "Session",
    "Series",
    "TrainingFormat",
    "Court",
    "Venue",
    "Trainer",
    "User",
    "PlayerLevel",
    "Settings",
    "RateLimit",
    "WebSession",
  ])
    await db.$executeRawUnsafe('DELETE FROM "' + table + '"');
  await db.settings.create({ data: { id: "club" } });
  for (const actor of [a, b, root])
    await db.user.create({
      data: {
        id: actor.id,
        name: actor.id,
        email: actor.id + "@test.ru",
        passwordHash,
        role: actor.role,
      },
    });
  await db.venue.create({
    data: { id: "v1", name: "Тестовый зал", address: "Тестовый адрес" },
  });
  for (const id of ["t1", "t2"])
    await db.trainer.create({ data: { id, name: id, bio: "Тестовый тренер" } });
  for (const id of ["c1", "c2"])
    await db.court.create({ data: { id, name: id, venueId: "v1" } });
});
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((e) => (e ? reject(e) : resolve())),
  );
  await db.$disconnect();
});
export class BrowserClient {
  cookie = "";
  csrf = "";
  async request(path: string, method = "GET", body?: object, csrf = true) {
    const r = await fetch(base + "/api" + path, {
      method,
      headers: {
        origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
        ...(csrf ? { "x-csrf-token": this.csrf } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const set = r.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const data = await r.json();
    if (data.csrf) this.csrf = data.csrf;
    return { status: r.status, data };
  }
  async login(email = "a@test.ru") {
    await this.request("/auth/session");
    return this.request("/auth/login", "POST", {
      email,
      password: "test-password-123",
    });
  }
}
