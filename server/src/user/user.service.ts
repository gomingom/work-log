import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_USER_ID = 'default';

export interface UserLeaveResponse {
  leaveDays: number;
}

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getDefaultLeave(): Promise<UserLeaveResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: DEFAULT_USER_ID },
    });
    if (!user) {
      throw new NotFoundException('기본 사용자를 찾을 수 없습니다.');
    }
    return { leaveDays: user.leaveDays };
  }

  async updateDefaultLeaveDays(leaveDays: number): Promise<UserLeaveResponse> {
    if (!Number.isInteger(leaveDays) || leaveDays < 0) {
      throw new BadRequestException(
        'leaveDays는 0 이상의 정수여야 합니다.',
      );
    }
    const user = await this.prisma.user.upsert({
      where: { id: DEFAULT_USER_ID },
      create: { id: DEFAULT_USER_ID, leaveDays },
      update: { leaveDays },
    });
    return { leaveDays: user.leaveDays };
  }
}
