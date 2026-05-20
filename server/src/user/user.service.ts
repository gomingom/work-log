import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_USER_ID = 'default';
/** 신규 사용자 기본 연간 목표 근무시간(시간). */
export const DEFAULT_TARGET_WORK_HOURS = 2000;

export interface UserSettingsResponse {
  leaveDays: number;
  targetWorkHours: number;
}

export interface UpdateUserSettingsInput {
  leaveDays?: number;
  targetWorkHours?: number;
}

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getDefaultSettings(): Promise<UserSettingsResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: DEFAULT_USER_ID },
    });
    if (!user) {
      throw new NotFoundException('기본 사용자를 찾을 수 없습니다.');
    }
    return {
      leaveDays: user.leaveDays,
      targetWorkHours: user.targetWorkHours,
    };
  }

  async updateDefaultSettings(
    input: UpdateUserSettingsInput,
  ): Promise<UserSettingsResponse> {
    const { leaveDays, targetWorkHours } = input;

    if (leaveDays === undefined && targetWorkHours === undefined) {
      throw new BadRequestException(
        '변경할 값(leaveDays, targetWorkHours)이 최소 하나는 필요합니다.',
      );
    }

    if (leaveDays !== undefined) {
      if (!Number.isInteger(leaveDays) || leaveDays < 0) {
        throw new BadRequestException(
          'leaveDays는 0 이상의 정수여야 합니다.',
        );
      }
    }

    if (targetWorkHours !== undefined) {
      if (!Number.isInteger(targetWorkHours) || targetWorkHours <= 0) {
        throw new BadRequestException(
          'targetWorkHours는 1 이상의 정수여야 합니다.',
        );
      }
    }

    const user = await this.prisma.user.upsert({
      where: { id: DEFAULT_USER_ID },
      create: {
        id: DEFAULT_USER_ID,
        leaveDays: leaveDays ?? 0,
        targetWorkHours: targetWorkHours ?? DEFAULT_TARGET_WORK_HOURS,
      },
      update: {
        ...(leaveDays !== undefined ? { leaveDays } : {}),
        ...(targetWorkHours !== undefined ? { targetWorkHours } : {}),
      },
    });
    return {
      leaveDays: user.leaveDays,
      targetWorkHours: user.targetWorkHours,
    };
  }
}
