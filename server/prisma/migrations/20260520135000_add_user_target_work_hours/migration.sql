-- 연간 목표 근무시간 컬럼 추가. 기본값 2000시간(연간 진행률 기준).
ALTER TABLE "users" ADD COLUMN "targetWorkHours" INTEGER NOT NULL DEFAULT 2000;
