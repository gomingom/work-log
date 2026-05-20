import { BadRequestException } from '@nestjs/common';
import { WorkLogStatus } from '@prisma/client';

/** 프론트 `DateStatus` ↔ DB `WorkLogStatus` */
const CLIENT_TO_DB: Record<string, WorkLogStatus> = {
  workday: WorkLogStatus.workday,
  holiday: WorkLogStatus.holiday,
  annual_leave: WorkLogStatus.leave,
  half_leave_am: WorkLogStatus.am_half_leave,
  half_leave_pm: WorkLogStatus.pm_half_leave,
  core_leave: WorkLogStatus.core_leave,
  holiday_work: WorkLogStatus.holiday_work,
  bereavement_leave: WorkLogStatus.bereavement_leave,
};

const DB_TO_CLIENT: Record<WorkLogStatus, string> = {
  [WorkLogStatus.workday]: 'workday',
  [WorkLogStatus.holiday]: 'holiday',
  [WorkLogStatus.leave]: 'annual_leave',
  [WorkLogStatus.am_half_leave]: 'half_leave_am',
  [WorkLogStatus.pm_half_leave]: 'half_leave_pm',
  [WorkLogStatus.core_leave]: 'core_leave',
  [WorkLogStatus.holiday_work]: 'holiday_work',
  [WorkLogStatus.bereavement_leave]: 'bereavement_leave',
};

export function clientStatusToDb(status: string): WorkLogStatus {
  const mapped = CLIENT_TO_DB[status];
  if (!mapped) {
    throw new BadRequestException(`지원하지 않는 근무 형태입니다: ${status}`);
  }
  return mapped;
}

export function dbStatusToClient(status: WorkLogStatus | null): string {
  if (!status) return 'workday';
  return DB_TO_CLIENT[status] ?? 'workday';
}
