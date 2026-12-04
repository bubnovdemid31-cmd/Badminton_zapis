ALTER TABLE "User" ADD COLUMN "blocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "experience" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN "emailNotifications" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Trainer" ADD COLUMN "photoUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Venue" ADD COLUMN "mapUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Venue" ADD COLUMN "entrance" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Venue" ADD COLUMN "parking" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Venue" ADD COLUMN "photoUrl" TEXT NOT NULL DEFAULT '';
UPDATE "Venue" SET "mapUrl"='https://2gis.ru/vladivostok/geo/3518965490049488' WHERE id='club-youth';
UPDATE "Venue" SET "mapUrl"='https://2gis.ru/vladivostok/geo/70000001029152640' WHERE id='club-dynamo-sporta';
ALTER TABLE "Settings" ADD COLUMN "siteContent" JSONB;

CREATE TABLE "TrainingFormat" (
  "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "description" TEXT NOT NULL,
  "preparation" TEXT NOT NULL, "duration" INTEGER NOT NULL, "price" INTEGER NOT NULL,
  "capacity" INTEGER NOT NULL, "archived" BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "TrainingFormat_name_key" ON "TrainingFormat"("name");
ALTER TABLE "Session" ADD COLUMN "customFormatId" TEXT REFERENCES "TrainingFormat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "WaitlistEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sessionId" TEXT NOT NULL REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "WaitlistEntry_sessionId_userId_key" ON "WaitlistEntry"("sessionId", "userId");
CREATE INDEX "WaitlistEntry_userId_idx" ON "WaitlistEntry"("userId");
CREATE TABLE "EmailJob" (
  "id" TEXT NOT NULL PRIMARY KEY, "email" TEXT NOT NULL, "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL, "runAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" DATETIME, "attempts" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "EmailJob_sentAt_runAt_idx" ON "EmailJob"("sentAt", "runAt");
