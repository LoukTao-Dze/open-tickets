import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { SESSION_COOKIE } from './auth.constants';
import { TokenLoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { extractSessionId } from './session-cookie';
import { validateRequestOrigin } from './request-origin';
import {
  ActivateUserDto,
  ProfileUpdateDto,
  UserPasswordDto,
  UsernameDto,
} from './managed-user.dto';
import { ManagedUserService } from './managed-user.service';
import { CurrentSession, SessionGuard } from './session.guard';
import { AuthSession } from './auth.dto';

@Controller('auth')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly users: ManagedUserService,
  ) {}

  @Post('username/status')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async usernameStatus(@Body() body: UsernameDto, @Req() request: Request) {
    validateRequestOrigin(request);
    await this.auth.checkRateLimit(request.ip ?? 'unknown');
    return this.users.status(body.username);
  }

  @Post('activate')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async activate(
    @Body() body: ActivateUserDto,
    @Req() request: Request,
  ): Promise<void> {
    validateRequestOrigin(request);
    await this.auth.checkRateLimit(request.ip ?? 'unknown');
    await this.users.activate(body.token, body.password);
  }

  @Post('login/password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async loginPassword(
    @Body() body: UserPasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    validateRequestOrigin(request);
    await this.auth.checkRateLimit(request.ip ?? 'unknown');
    const login = await this.auth.loginWithPassword(
      body.username,
      body.password,
    );
    response.cookie(
      SESSION_COOKIE,
      login.sessionId,
      { ...this.cookieOptions(login.ttl), signed: true },
    );
    return login.session;
  }

  @Post('login/token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() body: TokenLoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Reject cross-origin login CSRF even when browsers can send cross-site cookies.
    validateRequestOrigin(request);
    await this.auth.checkRateLimit(request.ip ?? 'unknown');
    const login = await this.auth.login(body.token);
    if ('token' in login) return login;
    response.cookie(
      SESSION_COOKIE,
      login.sessionId,
      { ...this.cookieOptions(login.ttl), signed: true },
    );
    return login.session;
  }

  @Get('session')
  @Header('Cache-Control', 'no-store')
  async session(@Req() request: Request) {
    return this.auth.getSession(this.sessionId(request));
  }

  @Get('profile')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionGuard)
  profile(@CurrentSession() session: AuthSession) {
    return this.users.profile(session);
  }

  @Put('profile')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionGuard)
  updateProfile(
    @Body() body: ProfileUpdateDto,
    @Req() request: Request,
    @CurrentSession() session: AuthSession,
  ) {
    validateRequestOrigin(request);
    return this.users.updateProfile(session, body);
  }

  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // Prevent cross-site logout; clear the cookie only after Redis confirms deletion.
    validateRequestOrigin(request);
    await this.auth.logout(this.sessionId(request));
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  private sessionId(request: Request): string | undefined {
    return extractSessionId(request);
  }

  private cookieOptions(ttl?: number): CookieOptions {
    const secure = this.config.get<string>('AUTH_COOKIE_SECURE') !== 'false';
    const sameSite =
      this.config.get<string>('AUTH_COOKIE_SAME_SITE') === 'none'
        ? 'none'
        : 'lax';
    if (sameSite === 'none' && !secure) {
      throw new Error('SameSite=None requires secure cookies');
    }
    return {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api',
      ...(ttl === undefined ? {} : { maxAge: ttl * 1000 }),
    };
  }
}
