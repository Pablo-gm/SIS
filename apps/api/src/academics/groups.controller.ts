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
  ACADEMIC_ADMIN_ROLES,
  type AddGroupStudentsInput,
  addGroupStudentsSchema,
  type CreateGroupInput,
  createGroupSchema,
  type GroupInput,
  groupSchema,
  type ListGroupsQuery,
  listGroupsQuerySchema,
} from '@sis/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { GroupsService } from './groups.service';

@Roles(...ACADEMIC_ADMIN_ROLES)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listGroupsQuerySchema)) query: ListGroupsQuery) {
    return this.groups.list(query.schoolYearId);
  }

  @Post()
  create(@Body(new ZodValidationPipe(createGroupSchema)) body: CreateGroupInput) {
    return this.groups.create(body);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.groups.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(groupSchema)) body: GroupInput,
  ) {
    return this.groups.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.groups.remove(id);
  }

  @Post(':id/students')
  @HttpCode(200)
  addStudents(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addGroupStudentsSchema)) body: AddGroupStudentsInput,
  ) {
    return this.groups.addStudents(id, body);
  }

  @Delete(':id/students/:studentId')
  removeStudent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.groups.removeStudent(id, studentId);
  }
}
