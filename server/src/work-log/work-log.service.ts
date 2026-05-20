import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { WorkLog } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  clientStatusToDb,
  dbStatusToClient,
} from './work-log-status.mapper';
import type {
  PatchWorkLogBody,
  WorkLogResponse,
} from './work-log.types';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

@Injectable()
export class WorkLogService {
  constructor(private readonly prisma: PrismaService) {}

  async findByYear(year: string): Promise<WorkLogResponse[]> {
    this.assertYear(year);
    const rows = await this.prisma.workLog.findMany({
      where: { date: { startsWith: `${year}-` } },
      orderBy: { date: 'asc' },
    });
    return rows.map((row) => this.toResponse(row));
  }

  async patchOne(date: string, body: PatchWorkLogBody): Promise<WorkLogResponse> {
    this.assertDateKey(date);
    const data = this.buildUpdateData(body);
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('변경할 필드가 없습니다.');
    }
    try {
      const updated = await this.prisma.workLog.update({
        where: { date },
        data,
      });
      return this.toResponse(updated);
    } catch {
      throw new NotFoundException(
        `해당 일자(${date})의 근무 기록을 찾을 수 없습니다.`,
      );
    }
  }

  async patchBulk(
    dates: string[],
    body: PatchWorkLogBody,
  ): Promise<WorkLogResponse[]> {
    if (!Array.isArray(dates) || dates.length === 0) {
      throw new BadRequestException('dates 배열이 필요합니다.');
    }
    const uniqueDates = [...new Set(dates)];
    for (const date of uniqueDates) {
      this.assertDateKey(date);
    }
    const data = this.buildUpdateData(body);
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('변경할 필드가 없습니다.');
    }

    const updated = await this.prisma.$transaction(
      uniqueDates.map((date) =>
        this.prisma.workLog.update({ where: { date }, data }),
      ),
    );
    return updated.map((row) => this.toResponse(row));
  }

  private buildUpdateData(body: PatchWorkLogBody) {
    const data: {
      status?: ReturnType<typeof clientStatusToDb>;
      startTime?: string | null;
      endTime?: string | null;
    } = {};

    if (body.status !== undefined) {
      data.status = clientStatusToDb(body.status);
    }
    if (body.startTime !== undefined) {
      this.assertHHmm(body.startTime, 'startTime');
      data.startTime = body.startTime;
    }
    if (body.endTime !== undefined) {
      this.assertHHmm(body.endTime, 'endTime');
      data.endTime = body.endTime;
    }

    return data;
  }

  private toResponse(row: WorkLog): WorkLogResponse {
    return {
      date: row.date,
      status: dbStatusToClient(row.status),
      ...(row.startTime ? { startTime: row.startTime } : {}),
      ...(row.endTime ? { endTime: row.endTime } : {}),
    };
  }

  private assertYear(year: string) {
    if (!/^\d{4}$/.test(year)) {
      throw new BadRequestException('year는 YYYY 형식이어야 합니다.');
    }
  }

  private assertDateKey(date: string) {
    if (!DATE_KEY_RE.test(date)) {
      throw new BadRequestException('date는 YYYY-MM-DD 형식이어야 합니다.');
    }
  }

  private assertHHmm(value: string, field: string) {
    if (!HHMM_RE.test(value)) {
      throw new BadRequestException(
        `${field}는 HH:mm 형식(00:00–23:59)이어야 합니다.`,
      );
    }
  }
}
