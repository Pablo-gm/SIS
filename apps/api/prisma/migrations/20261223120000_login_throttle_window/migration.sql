-- AlterTable
ALTER TABLE "login_throttles" ADD COLUMN     "window_started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
