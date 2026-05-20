import 'dotenv/config';
import path from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';

/** 2026년 관공서 공휴일(법정공휴일·대체공휴일). 출처: 우주항공청 월력요항·공휴일에 관한 법률 적용 일반적인 일정. */
const KR_PUBLIC_HOLIDAY_DATES_2026 = new Set<string>([
  // 신정
  '2026-01-01',
  // 설날 연휴
  '2026-02-16',
  '2026-02-17',
  '2026-02-18',
  // 삼일절 · 대체공휴일(3/1 일요일)
  '2026-03-01',
  '2026-03-02',
  // 어린이날
  '2026-05-05',
  // 부처님오신날 · 대체공휴일(5/24 일요일)
  '2026-05-24',
  '2026-05-25',
  // 현충일
  '2026-06-06',
  // 광복절 · 대체공휴일(8/15 토요일)
  '2026-08-15',
  '2026-08-17',
  // 추석 연휴
  '2026-09-24',
  '2026-09-25',
  '2026-09-26',
  // 개천절 · 대체공휴일(10/3 토요일)
  '2026-10-03',
  '2026-10-05',
  // 한글날
  '2026-10-09',
  // 기독탄신일
  '2026-12-25',
]);

const WORK_START = '07:20';
const WORK_END = '16:30';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDate(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** 2026은 평년. */
function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function isWeekend(y: number, m: number, d: number): boolean {
  const w = new Date(y, m - 1, d).getDay();
  return w === 0 || w === 6;
}

function build2026WorkLogRows(): {
  date: string;
  status: 'holiday' | 'workday';
  startTime: string | null;
  endTime: string | null;
}[] {
  const year = 2026;
  const rows: {
    date: string;
    status: 'holiday' | 'workday';
    startTime: string | null;
    endTime: string | null;
  }[] = [];

  for (let m = 1; m <= 12; m++) {
    const dim = daysInMonth(year, m);
    for (let d = 1; d <= dim; d++) {
      const date = formatDate(year, m, d);
      const holiday =
        isWeekend(year, m, d) || KR_PUBLIC_HOLIDAY_DATES_2026.has(date);
      if (holiday) {
        rows.push({ date, status: 'holiday', startTime: null, endTime: null });
      } else {
        rows.push({
          date,
          status: 'workday',
          startTime: WORK_START,
          endTime: WORK_END,
        });
      }
    }
  }

  return rows;
}

const initialWorkLogs = build2026WorkLogRows();

/** Single default user; stable id so seed is idempotent. */
const DEFAULT_USER_ID = 'default';

function resolveSqlitePath(databaseUrl: string): string {
  const raw = databaseUrl.replace(/^file:/, '');
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set');
  }

  const adapter = new PrismaBetterSqlite3({
    url: resolveSqlitePath(databaseUrl),
  });
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.user.upsert({
      where: { id: DEFAULT_USER_ID },
      create: { id: DEFAULT_USER_ID, leaveDays: 18, targetWorkHours: 2000 },
      update: {},
    });

    for (const row of initialWorkLogs) {
      await prisma.workLog.upsert({
        where: { date: row.date },
        create: {
          date: row.date,
          status: row.status,
          startTime: row.startTime,
          endTime: row.endTime,
        },
        update: {
          status: row.status,
          startTime: row.startTime,
          endTime: row.endTime,
        },
      });
    }

    console.log(
      `Seeded default user (leaveDays=0) and ${initialWorkLogs.length} work logs for ${initialWorkLogs[0]?.date.slice(0, 4)} (weekends & KR legal holidays → holiday; weekdays → workday ${WORK_START}–${WORK_END}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
