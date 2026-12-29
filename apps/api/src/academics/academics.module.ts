import { Module } from '@nestjs/common';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { MyClassesController } from './my-classes.controller';
import { MyClassesService } from './my-classes.service';
import { SchoolLevelsController } from './school-levels.controller';
import { SchoolYearsController } from './school-years.controller';
import { SchoolYearsService } from './school-years.service';
import { SubjectsController } from './subjects.controller';

@Module({
  controllers: [
    SchoolLevelsController,
    SchoolYearsController,
    SubjectsController,
    GroupsController,
    ClassesController,
    MyClassesController,
  ],
  providers: [SchoolYearsService, GroupsService, ClassesService, MyClassesService],
})
export class AcademicsModule {}
