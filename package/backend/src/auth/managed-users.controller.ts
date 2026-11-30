import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from './admin.guard';
import { ManagedUserDto, ManagedUserIdDto } from './managed-user.dto';
import { ManagedUserService } from './managed-user.service';
import { validateRequestOrigin } from './request-origin';

@Controller('users')
@UseGuards(AdminGuard)
export class ManagedUsersController {
  constructor(private readonly users: ManagedUserService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body() body: ManagedUserDto, @Req() request: Request) {
    validateRequestOrigin(request);
    return this.users.create(body);
  }

  @Put(':id')
  update(
    @Param() params: ManagedUserIdDto,
    @Body() body: ManagedUserDto,
    @Req() request: Request,
  ) {
    validateRequestOrigin(request);
    return this.users.update(params.id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async delete(
    @Param() params: ManagedUserIdDto,
    @Req() request: Request,
  ): Promise<void> {
    validateRequestOrigin(request);
    await this.users.delete(params.id);
  }

  @Post(':id/activation')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  activate(@Param() params: ManagedUserIdDto, @Req() request: Request) {
    validateRequestOrigin(request);
    return this.users.issueActivation(params.id);
  }
}
