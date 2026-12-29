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
} from '@nestjs/common';
import { ACADEMIC_ADMIN_ROLES, type NameInput, nameSchema } from '@sis/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

const nameBody = new ZodValidationPipe(nameSchema);
const select = { id: true, name: true } as const;

@Roles(...ACADEMIC_ADMIN_ROLES)
@Controller('subjects')
export class SubjectsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.subject.findMany({ select, orderBy: { name: 'asc' } });
  }

  @Post()
  create(@Body(nameBody) data: NameInput) {
    return this.prisma.subject.create({ data, select });
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body(nameBody) data: NameInput) {
    return this.prisma.subject.update({ where: { id }, data, select });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.subject.delete({ where: { id } });
  }
}
