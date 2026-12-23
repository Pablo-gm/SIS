import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateUserInput,
  LinkStudentInput,
  ListUsersQuery,
  Paginated,
  TemporaryPasswordResponse,
  UpdateUserInput,
  UserDetail,
  UserStatus,
  UserSummary,
} from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import { AuthService } from '../auth/auth.service';
import { LoginThrottleService } from '../auth/login-throttle.service';
import type { AuthUser } from '../common/auth-user';
import { generateTemporaryPassword, hashPassword } from '../common/password';
import { PrismaService } from '../prisma/prisma.service';
import { assertCanChangeStatus, assertCanManage } from './user-policy';
import { toUserDetail, toUserSummary, userDetailInclude } from './user.mapper';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly throttle: LoginThrottleService,
  ) {}

  async create(actor: AuthUser, input: CreateUserInput): Promise<TemporaryPasswordResponse> {
    assertCanManage(actor.role, input.role);
    await this.assertEmailAvailable(input.email);

    const temporaryPassword = generateTemporaryPassword();
    const data: Prisma.UserCreateInput = {
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      role: input.role,
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      createdBy: { connect: { id: actor.id } },
    };
    if (input.role === 'TEACHER') data.teacherProfile = { create: input.teacher };
    if (input.role === 'PARENT') data.parentProfile = { create: input.parent };
    if (input.role === 'STUDENT') {
      data.studentProfile = {
        create: { ...input.student, dateOfBirth: new Date(input.student.dateOfBirth) },
      };
    }

    const user = await this.prisma.user.create({ data, include: userDetailInclude });
    return { user: toUserDetail(user), temporaryPassword };
  }

  async list(query: ListUsersQuery): Promise<Paginated<UserSummary>> {
    const where: Prisma.UserWhereInput = {
      role: query.role,
      status: query.status,
    };
    // Every word must match somewhere, so a full name finds the person.
    where.AND = query.search
      ?.split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const contains = { contains: word, mode: 'insensitive' as const };
        return { OR: [{ firstName: contains }, { lastName: contains }, { email: contains }] };
      });
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: items.map(toUserSummary), total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: string): Promise<UserDetail> {
    return toUserDetail(await this.findOrThrow(id));
  }

  async update(actor: AuthUser, id: string, input: UpdateUserInput): Promise<UserDetail> {
    const target = await this.findOrThrow(id);
    assertCanManage(actor.role, target.role);
    if (input.email && input.email !== target.email) await this.assertEmailAvailable(input.email);

    const profileFor = { teacher: 'TEACHER', parent: 'PARENT', student: 'STUDENT' } as const;
    for (const [key, role] of Object.entries(profileFor)) {
      if (input[key as keyof typeof profileFor] && target.role !== role) {
        throw new BadRequestException(`Only ${role.toLowerCase()} accounts have ${key} details`);
      }
    }

    const data: Prisma.UserUpdateInput = {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
    };
    if (input.teacher) data.teacherProfile = { update: input.teacher };
    if (input.parent) data.parentProfile = { update: input.parent };
    if (input.student) {
      const { dateOfBirth, ...rest } = input.student;
      data.studentProfile = {
        update: { ...rest, ...(dateOfBirth && { dateOfBirth: new Date(dateOfBirth) }) },
      };
    }

    const user = await this.prisma.user.update({ where: { id }, data, include: userDetailInclude });
    return toUserDetail(user);
  }

  async setStatus(actor: AuthUser, id: string, status: UserStatus): Promise<UserDetail> {
    const user = await this.prisma.$transaction(async (tx) => {
      // Locks the active super admins, so two of them can't disable each other at the same time.
      const superAdmins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE'
        ORDER BY id FOR NO KEY UPDATE`;
      const target = await tx.user.findUnique({ where: { id } });
      if (!target) throw new NotFoundException('User not found');
      assertCanChangeStatus({
        actor,
        target,
        newStatus: status,
        activeSuperAdminCount: superAdmins.length,
      });
      return tx.user.update({ where: { id }, data: { status }, include: userDetailInclude });
    });
    if (status === 'DISABLED') await this.auth.revokeAllSessions(id);
    return toUserDetail(user);
  }

  async resetPassword(actor: AuthUser, id: string): Promise<TemporaryPasswordResponse> {
    const target = await this.findOrThrow(id);
    assertCanManage(actor.role, target.role);
    if (target.id === actor.id) {
      throw new BadRequestException('Use change password to update your own password');
    }
    const temporaryPassword = generateTemporaryPassword();
    const user = await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true },
      include: userDetailInclude,
    });
    await this.auth.revokeAllSessions(id);
    // A reset also lifts any sign-in lockout, so the user can use the new password straight away.
    await this.throttle.clearAccount(target.email);
    await this.throttle.clearPasswordChecks(id);
    return { user: toUserDetail(user), temporaryPassword };
  }

  async linkStudent(actor: AuthUser, parentId: string, input: LinkStudentInput) {
    const [parent, student] = await Promise.all([
      this.findOrThrow(parentId),
      this.findOrThrow(input.studentId),
    ]);
    assertCanManage(actor.role, parent.role);
    assertCanManage(actor.role, student.role);
    if (parent.role !== 'PARENT') throw new BadRequestException('User is not a parent');
    if (student.role !== 'STUDENT') throw new BadRequestException('Linked user is not a student');

    await this.prisma.parentStudent.upsert({
      where: { parentId_studentId: { parentId, studentId: student.id } },
      create: { parentId, studentId: student.id, relationship: input.relationship },
      update: { relationship: input.relationship },
    });
    return this.get(parentId);
  }

  async unlinkStudent(actor: AuthUser, parentId: string, studentId: string) {
    const parent = await this.findOrThrow(parentId);
    assertCanManage(actor.role, parent.role);
    const { count } = await this.prisma.parentStudent.deleteMany({
      where: { parentId, studentId },
    });
    if (count === 0) throw new NotFoundException('Link not found');
    return this.get(parentId);
  }

  private async findOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: userDetailInclude });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async assertEmailAvailable(email: string) {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new ConflictException('A user with this email already exists');
  }
}
