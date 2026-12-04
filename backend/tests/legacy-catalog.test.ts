import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, cpSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";

test("upgrading an existing database retires the old catalogue and preserves bookings", async () => {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (
    !testUrl ||
    testUrl !== process.env.DATABASE_URL ||
    !testUrl.endsWith("/club-test.db")
  )
    throw new Error("Tests require an isolated temporary SQLite file");
  const repository = process.cwd();
  const directory = path.dirname(fileURLToPath(testUrl));
  const historical = path.join(directory, "historical");
  const migrations = path.join(historical, "backend/prisma/migrations");
  mkdirSync(migrations, { recursive: true });
  for (const name of readdirSync(
    path.join(repository, "backend/prisma/migrations"),
  )) {
    if (!/^20261101000[234]_/.test(name)) continue;
    cpSync(
      path.join(repository, "backend/prisma/migrations", name),
      path.join(migrations, name),
      { recursive: true },
    );
    assert.ok(
      readFileSync(path.join(migrations, name, "migration.sql"), "utf8").length,
    );
  }
  const database = pathToFileURL(path.join(directory, "historical.db")).href;
  const env = { ...process.env, DATABASE_URL: database };
  const clientUrl =
    process.platform === "win32"
      ? database.replace(/^file:\/\/\//, "file:")
      : database;
  const cli = path.join(repository, "node_modules/tsx/dist/cli.mjs");
  const run = (script: string, cwd: string) => {
    const result = spawnSync(
      process.execPath,
      [cli, path.join(repository, script)],
      { cwd, env, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  };
  run("backend/scripts/migrate.ts", historical);

  const old = createClient({ url: clientUrl });
  const startsAt = Date.now() + 2 * 86400000;
  try {
    await old.batch(
      [
        {
          sql: 'INSERT INTO "User" (id,name,email,"passwordHash") VALUES (?,?,?,?)',
          args: ["legacy-user", "Игрок", "legacy@example.test", "fixture"],
        },
        {
          sql: 'INSERT INTO "Venue" (id,name,address) VALUES (?,?,?)',
          args: ["legacy-venue", "Старый зал", "Адрес"],
        },
        {
          sql: 'INSERT INTO "Trainer" (id,name,bio) VALUES (?,?,?)',
          args: ["legacy-trainer", "Старый тренер", "Описание"],
        },
        {
          sql: 'INSERT INTO "Court" (id,name,"venueId") VALUES (?,?,?)',
          args: ["legacy-court", "Старый корт", "legacy-venue"],
        },
        {
          sql: 'INSERT INTO "Session" (id,"startsAt","endsAt","trainerId","courtId",format,level,price,capacity) VALUES (?,?,?,?,?,?,?,?,?)',
          args: [
            "legacy-session",
            startsAt,
            startsAt + 3600000,
            "legacy-trainer",
            "legacy-court",
            "GROUP",
            "BEGINNER",
            65000,
            26,
          ],
        },
        {
          sql: 'INSERT INTO "Booking" (id,"sessionId","userId","participantKey","updatedAt") VALUES (?,?,?,?,?)',
          args: [
            "legacy-booking",
            "legacy-session",
            "legacy-user",
            "user:legacy-user:adult",
            Date.now(),
          ],
        },
      ],
      "write",
    );
  } finally {
    old.close();
  }
  run("backend/scripts/migrate.ts", repository);
  run("backend/prisma/seed.ts", repository);

  const updated = createClient({ url: clientUrl });
  try {
    const trainers = await updated.execute(
      'SELECT name FROM "Trainer" WHERE archived=0 ORDER BY name',
    );
    assert.deepEqual(
      trainers.rows.map(({ name }) => name),
      [
        "Батаенков Георгий Владимирович",
        "Дерюгина Полина",
        "Тимофеева Полина Валерьевна",
        "Трушникова Дарья Андреевна",
      ],
    );
    const venues = await updated.execute(
      'SELECT id, "mapUrl" FROM "Venue" WHERE archived=0 ORDER BY id',
    );
    assert.deepEqual(
      venues.rows.map(({ id }) => id),
      ["club-dynamo-sporta", "club-youth"],
    );
    assert.match(String(venues.rows[1].mapUrl), /3518965490049488$/);
    const session = await updated.execute(
      'SELECT cancelled, "customFormatId" FROM "Session" WHERE id=\'legacy-session\'',
    );
    assert.deepEqual(
      [session.rows[0].cancelled, session.rows[0].customFormatId],
      [0, null],
    );
    const booking = await updated.execute(
      'SELECT status, "priceSnapshot" FROM "Booking" WHERE id=\'legacy-booking\'',
    );
    assert.deepEqual(
      [booking.rows[0].status, booking.rows[0].priceSnapshot],
      ["BOOKED", 65000],
    );
    const active = await updated.execute(
      'SELECT count(*) AS count FROM "Session" s JOIN "Trainer" t ON s."trainerId"=t.id JOIN "Court" c ON s."courtId"=c.id JOIN "Venue" v ON c."venueId"=v.id WHERE t.archived=0 AND c.archived=0 AND v.archived=0',
    );
    assert.equal(active.rows[0].count, 0);
    assert.deepEqual(
      (await updated.execute("PRAGMA foreign_key_check")).rows,
      [],
    );
    assert.equal(
      (await updated.execute("PRAGMA integrity_check")).rows[0].integrity_check,
      "ok",
    );
  } finally {
    updated.close();
  }
});
