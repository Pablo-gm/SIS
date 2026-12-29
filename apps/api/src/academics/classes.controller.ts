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
  type AddPeopleInput,
  addPeopleSchema,
  type CreateClassInput,
  createClassSchema,
  type ListClassesQuery,
  listClassesQuerySchema,
  type UpdateClassInput,
  updateClassSchema,
} from '@sis/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ClassesService } from './classes.service';

const peopleBody = new ZodValidationPipe(addPeopleSchema);

@Roles(...ACADEMIC_ADMIN_ROLES)
@Controller('classes')
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listClassesQuerySchema)) query: ListClassesQuery) {
    return this.classes.list(query);
  }

  @Post()
  create(@Body(new ZodValidationPipe(createClassSchema)) body: CreateClassInput) {
    return this.classes.create(body);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateClassSchema)) body: UpdateClassInput,
  ) {
    return this.classes.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.remove(id);
  }

  @Post(':id/teachers')
  @HttpCode(200)
  addTeachers(@Param('id', ParseUUIDPipe) id: string, @Body(peopleBody) body: AddPeopleInput) {
    return this.classes.addTeachers(id, body.userIds);
  }

  @Delete(':id/teachers/:userId')
  removeTeacher(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.classes.removeTeacher(id, userId);
  }

  @Post(':id/students')
  @HttpCode(200)
  addStudents(@Param('id', ParseUUIDPipe) id: string, @Body(peopleBody) body: AddPeopleInput) {
    return this.classes.addStudents(id, body.userIds);
  }

  @Delete(':id/students/:userId')
  removeStudent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.classes.removeStudent(id, userId);
  }
}
