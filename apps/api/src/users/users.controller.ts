import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  type CreateUserInput,
  createUserSchema,
  type LinkStudentInput,
  linkStudentSchema,
  type ListUsersQuery,
  listUsersQuerySchema,
  type UpdateStatusInput,
  updateStatusSchema,
  type UpdateUserInput,
  updateUserSchema,
} from '@sis/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@Roles('SUPER_ADMIN', 'ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
  ) {
    return this.users.create(actor, body);
  }

  @Get()
  list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery) {
    return this.users.list(query);
  }

  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.users.get(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
  ) {
    return this.users.update(actor, id, body);
  }

  @Patch(':id/status')
  setStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updateStatusSchema)) body: UpdateStatusInput,
  ) {
    return this.users.setStatus(actor, id, body.status);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@CurrentUser() actor: AuthUser, @Param('id', uuid) id: string) {
    return this.users.resetPassword(actor, id);
  }

  @Post(':id/students')
  @HttpCode(200)
  linkStudent(
    @CurrentUser() actor: AuthUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(linkStudentSchema)) body: LinkStudentInput,
  ) {
    return this.users.linkStudent(actor, id, body);
  }

  @Delete(':id/students/:studentId')
  unlinkStudent(
    @CurrentUser() actor: AuthUser,
    @Param('id', uuid) id: string,
    @Param('studentId', uuid) studentId: string,
  ) {
    return this.users.unlinkStudent(actor, id, studentId);
  }
}
