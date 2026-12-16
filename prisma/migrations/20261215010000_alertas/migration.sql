-- Avisos (etapa 7): preferencias, dispositivos push y registro de avisos enviados. Solo agrega.
ALTER TABLE "Settings"
  ADD COLUMN "pushStock" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "pushWebSale" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "pushWebIssue" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "emailDaily" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailDiffs" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "PushSubscription" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "NotificationLog" (
  "key" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "NotificationLog_createdAt_idx" ON "NotificationLog"("createdAt");
