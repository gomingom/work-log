-- CreateTable
CREATE TABLE "work_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "status" TEXT,
    "startTime" TEXT,
    "endTime" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "work_logs_date_key" ON "work_logs"("date");
