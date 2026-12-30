import {
  Controller,
  Post,
  Body,
  Param,
  Delete,
  Put,
  Patch,
  ParseUUIDPipe,
  Get,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentSession, SessionGuard } from '../../auth/session.guard';
import type { AuthSession } from '../../auth/auth.dto';
import { validateRequestOrigin } from '../../auth/request-origin';
import { ProjectAccessService } from '../roles/project-access.service';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { UpdateProjectArchiveDto } from './dto/update-project-archive.dto';
import { CreateProgressLogDto } from './dto/create-progress-log.dto';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly projectAccess: ProjectAccessService,
  ) {}

  @Get('get-projects')
  @UseGuards(SessionGuard)
  async getProjects(@CurrentSession() session: AuthSession) {
    const { data } = await this.projectsService.getProjects();
    return {
      data: await this.projectAccess.filterByProject(
        session.user.role,
        data,
        (project) => project.id,
      ),
    };
  }

  @Get(':id/progress-logs')
  @UseGuards(SessionGuard)
  async getProgressLogs(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentSession() session: AuthSession,
  ) {
    const access = await this.projectAccess.assertProjectAccess(
      session.user.role,
      id,
      'view',
    );
    const { data } = await this.projectsService.getProgressLogs(id);
    return { data: { logs: data, canEdit: access === 'edit' } };
  }

  @Post(':id/progress-logs')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(SessionGuard)
  async createProgressLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateProgressLogDto,
    @CurrentSession() session: AuthSession,
    @Req() request: Request,
  ) {
    validateRequestOrigin(request);
    await this.projectAccess.assertProjectAccess(session.user.role, id, 'edit');
    return this.projectsService.createProgressLog(
      id,
      body.date,
      body.details,
      session.user.username,
    );
  }

  @Delete(':id/progress-logs/:logId')
  @UseGuards(SessionGuard)
  async deleteProgressLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('logId', ParseUUIDPipe) logId: string,
    @CurrentSession() session: AuthSession,
    @Req() request: Request,
  ) {
    validateRequestOrigin(request);
    await this.projectAccess.assertProjectAccess(session.user.role, id, 'edit');
    return this.projectsService.deleteProgressLog(id, logId);
  }

  @Post('projects')
  @UseGuards(SessionGuard)
  createProject(@Body() body: CreateProjectDto) {
    return this.projectsService.createProject(body);
  }

  @Put('update/:id')
  @UseGuards(SessionGuard)
  updateProject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProjectDto,
  ) {
    return this.projectsService.updateProject(id, body);
  }

  @Patch(':id/archive')
  @UseGuards(SessionGuard)
  async updateProjectArchive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProjectArchiveDto,
    @CurrentSession() session: AuthSession,
    @Req() request: Request,
  ) {
    validateRequestOrigin(request);
    // Archive changes require edit access to the specific project.
    await this.projectAccess.assertProjectAccess(session.user.role, id, 'edit');
    if (
      (body.is_archive === undefined && body.isArchived === undefined) ||
      (body.is_archive !== undefined &&
        body.isArchived !== undefined &&
        body.is_archive !== body.isArchived)
    ) {
      throw new BadRequestException('Invalid project archive payload');
    }
    return this.projectsService.updateProject(id, {
      isArchived: body.is_archive ?? body.isArchived,
    });
  }

  @Delete('delete/:id')
  @UseGuards(SessionGuard)
  deleteProject(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectsService.deleteProject(id);
  }
}
