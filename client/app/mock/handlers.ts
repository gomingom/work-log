import { http, HttpResponse } from "msw";

type WorkLogStoreItem = {
  date: string;
  status?: string;
  startTime?: string;
  endTime?: string;
};

/** 일자(date) 기준으로 수정할 수 있도록 모듈 레벨에서 상태 유지 */
const initialWorkLogs: WorkLogStoreItem[] = [
  { date: "2026-03-01" },
  { date: "2026-03-02", status: "holiday" },
  {
    date: "2026-03-03",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-04",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-05",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-06",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  { date: "2026-03-07" },
  { date: "2026-03-08" },
  { date: "2026-03-09", status: "core_leave" },
  { date: "2026-03-10", status: "core_leave" },
  {
    date: "2026-03-11",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-12",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-13",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  { date: "2026-03-14" },
  { date: "2026-03-15" },
  {
    date: "2026-03-16",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-17",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-18",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-19",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-20",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  { date: "2026-03-21" },
  { date: "2026-03-22" },
  {
    date: "2026-03-23",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-24",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-25",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-26",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-27",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  { date: "2026-03-28" },
  { date: "2026-03-29" },
  {
    date: "2026-03-30",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
  {
    date: "2026-03-31",
    status: "workday",
    startTime: "09:00",
    endTime: "18:00",
  },
];

const workLogsStore: WorkLogStoreItem[] = initialWorkLogs.map((item) => ({
  ...item,
}));

function applyPatch(
  item: WorkLogStoreItem,
  body: Partial<{ status: string; startTime: string; endTime: string }>,
): WorkLogStoreItem {
  return {
    ...item,
    ...(body.status !== undefined && { status: body.status }),
    ...(body.startTime !== undefined && { startTime: body.startTime }),
    ...(body.endTime !== undefined && { endTime: body.endTime }),
  };
}

export const handlers = [
  http.get("/work-logs/year/:year", ({ params }) => {
    const year = params.year as string;
    return HttpResponse.json(
      workLogsStore.filter((item) => item.date.startsWith(`${year}-`)),
    );
  }),
  http.patch("/work-logs/bulk", async ({ request }) => {
    const body = (await request.json()) as {
      dates: string[];
      status?: string;
      startTime?: string;
      endTime?: string;
    };
    const updated: WorkLogStoreItem[] = [];
    for (const date of body.dates ?? []) {
      const index = workLogsStore.findIndex((item) => item.date === date);
      if (index === -1) {
        return HttpResponse.json(
          { message: `해당 일자(${date})의 근무 기록을 찾을 수 없습니다.` },
          { status: 404 },
        );
      }
      workLogsStore[index] = applyPatch(workLogsStore[index], body);
      updated.push(workLogsStore[index]);
    }
    return HttpResponse.json(updated);
  }),
  http.patch("/work-logs/:date", async ({ params, request }) => {
    const date = params.date as string;
    const body = (await request.json()) as Partial<{
      status: string;
      startTime: string;
      endTime: string;
    }>;

    const index = workLogsStore.findIndex((item) => item.date === date);
    if (index === -1) {
      return HttpResponse.json(
        { message: "해당 일자의 근무 기록을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    workLogsStore[index] = applyPatch(workLogsStore[index], body);
    return HttpResponse.json(workLogsStore[index]);
  }),
];
