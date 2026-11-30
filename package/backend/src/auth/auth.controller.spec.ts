import {
  INestApplication,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import { AuthModule } from './auth.module';
import { AuthService } from './auth.service';
import { SessionStore } from './session-store';
import { SupabaseService } from '../supabase/supabase.service';
import { ManagedUserService } from './managed-user.service';
import { configureDocsBodyParser } from '../modules/docs/docs-request.config';
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
  LOGIN_ATTEMPT_LIMIT,
  SESSION_COOKIE,
  SESSION_PREFIX,
} from './auth.constants';

describe('Token login HTTP flow', () => {
  const secret = 'test-only-signing-secret-with-at-least-32-bytes';
  const bypassSecret = 'test-only-open-ticket-bypass-secret-32-bytes';
  const records = new Map<string, string>();
  const redis = {
    setSession: jest
      .fn<Promise<string>, [key: string, value: string, ttl: number]>()
      .mockImplementation((key: string, value: string) => {
        records.set(key, value);
        return Promise.resolve('OK');
      }),
    getSession: jest.fn((key: string) =>
      Promise.resolve(records.get(key) ?? null),
    ),
    deleteSession: jest.fn((key: string) =>
      Promise.resolve(records.delete(key) ? 1 : 0),
    ),
    recordAttempt: jest
      .fn<Promise<number>, [key: string]>()
      .mockResolvedValue(1),
  };
  const validClaims = {
    sub: 'mock-user',
    username: 'mock-user',
    auth_provider: 'bypass',
    role: 'guest',
  };
  let app: INestApplication<Server>;
  let jwt: JwtService;
  let users: ManagedUserService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
      ],
    })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          JWT_SECRET: secret,
          OPEN_TICKET_BYPASS_SECRET: bypassSecret,
          NODE_ENV: 'production',
        }),
      )
      .overrideProvider(SupabaseService)
      .useValue({})
      .overrideProvider(SessionStore)
      .useValue(redis)
      .compile();
    // ConfigService is normally global through AppModule.
    jwt = module.get<JwtService>(JwtService);
    users = module.get<ManagedUserService>(ManagedUserService);
    app = module.createNestApplication<INestApplication<Server>>();
    app.setGlobalPrefix('api');
    configureDocsBodyParser(app);
    await app.init();
  });

  beforeEach(() => {
    records.clear();
  });

  afterEach(() => jest.clearAllMocks());
  afterAll(async () => app?.close());

  function signToken(payload: Record<string, unknown> = {}) {
    return jwt.sign(
      { ...validClaims, ...payload },
      {
        secret,
        algorithm: 'HS256',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
      },
    );
  }

  it('verifies JWT, persists profile with bounded TTL, sets HttpOnly cookie and reads session', async () => {
    const token = signToken();
    const response = await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token })
      .expect(200);
    expect(response.body.user).toEqual({
      user_id: 'mock-user',
      username: 'mock-user',
      auth_provider: 'bypass',
      role: 'guest',
    });

    expect(redis.setSession).toHaveBeenCalledWith(
      expect.stringMatching(/^auth:session:[a-f0-9]{64}$/),
      expect.not.stringContaining(token),
      expect.any(Number),
      {
        authProvider: 'bypass',
        expiresAt: expect.any(String) as string,
      },
    );
    expect(redis.setSession.mock.calls[0][2]).toBeGreaterThan(3590);
    expect(redis.setSession.mock.calls[0][2]).toBeLessThanOrEqual(3600);
    expect(Date.parse(response.body.expires_at as string)).toBeLessThanOrEqual(
      jwt.decode<{ exp: number }>(token).exp * 1000,
    );
    const cookie = response.headers['set-cookie'][0];
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api');
    expect(response.headers['cache-control']).toBe('no-store');
    const session = await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', cookie.split(';')[0])
      .expect(200);
    expect(session.body).toEqual(response.body);
  });

  it('uses the current account role and rejects sessions after the account is removed', async () => {
    const user = {
      id: 'account-id',
      username: 'member',
      role: 'user',
      password_hash: 'hash',
    };
    const authenticate = jest
      .spyOn(users, 'authenticate')
      .mockResolvedValue(user);
    const current = jest
      .spyOn(users, 'current')
      .mockResolvedValue({ ...user, role: 'admin' });
    try {
      const login = await request(app.getHttpServer())
        .post('/api/auth/login/password')
        .send({ username: 'member', password: 'a long password' })
        .expect(200);
      const cookie = login.headers['set-cookie'][0].split(';')[0];
      expect(login.body.user.role).toBe('user');
      const session = await request(app.getHttpServer())
        .get('/api/auth/session')
        .set('Cookie', cookie)
        .expect(200);
      expect(session.body.user.role).toBe('admin');
      current.mockRejectedValueOnce(new UnauthorizedException());
      await request(app.getHttpServer())
        .get('/api/auth/session')
        .set('Cookie', cookie)
        .expect(401);
    } finally {
      authenticate.mockRestore();
      current.mockRestore();
    }
  });

  it('rejects unauthenticated user management and malformed activation links', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(401);
    await request(app.getHttpServer()).get('/api/auth/profile').expect(401);
    await request(app.getHttpServer())
      .put('/api/auth/profile')
      .send({ displayName: 'No session' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/users')
      .send({ username: 'member', role: 'admin' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/activate')
      .send({ token: 'bad-token', password: 'a long password' })
      .expect(400);
  });

  it('loads and updates a profile using only the authenticated session identity', async () => {
    const profile = {
      user_id: 'role-guest',
      username: 'role-guest',
      role: 'guest',
      first_name: 'Guest',
      last_name: null,
      display_name: 'Guest User',
      image_url: null,
    };
    const readProfile = jest.spyOn(users, 'profile').mockResolvedValue(profile);
    const updateProfile = jest
      .spyOn(users, 'updateProfile')
      .mockResolvedValue(profile);
    try {
      const login = await request(app.getHttpServer())
        .post('/api/auth/login/token')
        .send({ token: signToken() })
        .expect(200);
      const cookie = login.headers['set-cookie'][0].split(';')[0];

      const response = await request(app.getHttpServer())
        .get('/api/auth/profile')
        .set('Cookie', cookie)
        .expect(200);
      expect(response.body).toEqual(profile);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(readProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          user: expect.objectContaining({ user_id: 'mock-user' }) as object,
        }),
      );

      await request(app.getHttpServer())
        .put('/api/auth/profile')
        .set('Cookie', cookie)
        .send({ firstName: 'Guest', displayName: 'Guest User' })
        .expect(200);
      expect(updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          user: expect.objectContaining({ user_id: 'mock-user' }) as object,
        }),
        { firstName: 'Guest', displayName: 'Guest User' },
      );

      await request(app.getHttpServer())
        .put('/api/auth/profile')
        .set('Cookie', cookie)
        .send({ imageUrl: 'https://images.example/avatar.png' })
        .expect(200);
      expect(updateProfile).toHaveBeenLastCalledWith(
        expect.objectContaining({
          user: expect.objectContaining({ user_id: 'mock-user' }) as object,
        }),
        { imageUrl: 'https://images.example/avatar.png' },
      );

      await request(app.getHttpServer())
        .put('/api/auth/profile')
        .set('Cookie', cookie)
        .send({ role: 'admin' })
        .expect(400);
      await request(app.getHttpServer())
        .put('/api/auth/profile')
        .set('Cookie', cookie)
        .send({ imageUrl: 'http://images.example/avatar.png' })
        .expect(400);
    } finally {
      readProfile.mockRestore();
      updateProfile.mockRestore();
    }
  });

  it('rotates session IDs and caps long-lived JWT sessions at one day', async () => {
    const token = jwt.sign(validClaims, {
      secret,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '7d',
    });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/login/token')
        .send({ token })
        .expect(200);
    }
    expect(records.size).toBe(2);
    expect(redis.setSession.mock.calls[0][2]).toBe(86400);
  });

  it.each([
    [`-bypass guest ${bypassSecret}`, 'guest', 1],
    [`-bypass guest 7 ${bypassSecret}`, 'guest', 7],
    [`-bypass admin 7 ${bypassSecret}`, 'admin', 7],
    [`-bypass user 7 ${bypassSecret}`, 'user', 7],
    [`-bypass admin ${bypassSecret}`, 'admin', 1],
    [`-bypass user ${bypassSecret}`, 'user', 1],
    [`-bypass reviewer 7 ${bypassSecret}`, 'reviewer', 7],
    [`-bypass guest 400 ${bypassSecret}`, 'guest', 400],
  ])('creates a persistent %s session', async (token, role, days) => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token })
      .expect(200);
    expect(response.body.user).toEqual({
      user_id: `role-${role}`,
      username: `role-${role}`,
      auth_provider: 'bypass',
      role,
    });
    const expectedSeconds = days * 86400;
    const ttl = redis.setSession.mock.calls[0][2];
    expect(ttl).toBeGreaterThanOrEqual(expectedSeconds - 1);
    expect(ttl).toBeLessThanOrEqual(expectedSeconds);
    const cookie = response.headers['set-cookie'][0];
    expect(cookie).toContain(`Max-Age=${ttl}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    const session = await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', cookie.split(';')[0])
      .expect(200);
    expect(session.body).toEqual(response.body);
    expect(redis.setSession.mock.calls[0][1]).not.toContain(bypassSecret);
  });

  it.each([
    ['-bypass guest', 1],
    ['-bypass guest 7', 7],
    ['-bypass guest 400', 400],
  ])(
    'issues a guest JWT for %s without creating a session',
    async (command, days) => {
      const now = Math.floor(Date.now() / 1000);
      const response = await request(app.getHttpServer())
        .post('/api/auth/login/token')
        .send({ token: command })
        .expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(redis.setSession).not.toHaveBeenCalled();
      const claims = jwt.verify<{ sub: string; role: string; exp: number }>(
        response.body.token as string,
        {
          secret,
          algorithms: ['HS256'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      );
      expect(claims).toMatchObject({
        sub: 'role-guest',
        username: 'role-guest',
        auth_provider: 'bypass',
        role: 'guest',
      });
      expect(claims.exp).toBeGreaterThanOrEqual(now + days * 86400);
      expect(claims.exp).toBeLessThanOrEqual(
        Math.floor(Date.now() / 1000) + days * 86400,
      );
      const login = await request(app.getHttpServer())
        .post('/api/auth/login/token')
        .send({ token: response.body.token })
        .expect(200);
      expect(login.body.user).toEqual({
        user_id: 'role-guest',
        username: 'role-guest',
        auth_provider: 'bypass',
        role: 'guest',
      });
      expect(login.headers['set-cookie']).toBeDefined();
    },
  );

  it.each([
    '-bypass',
    '-bypass admin',
    '-bypass user 7',
    '-bypass reviewer 7',
    '-bypass admin 7 wrong-secret',
    '-bypass guest 0',
    '-bypass guest -1',
    '-bypass guest 1.5',
    '-bypass guest 7days',
    '-bypass guest 401',
    '-bypass guest 999999999999999999999',
    '-bypass guest 7 unexpected',
    `-bypass admin 7 ${bypassSecret} extra`,
    `prefix -bypass admin 7 ${bypassSecret}`,
  ])(
    'rejects invalid bypass command %# without issuing a cookie',
    async (token) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login/token')
        .send({ token })
        .expect(401);
      expect(redis.setSession).not.toHaveBeenCalled();
      expect(response.headers['set-cookie']).toBeUndefined();
    },
  );

  it('allows only public guest bypass when the secret is not configured', async () => {
    const auth = new AuthService(
      jwt,
      redis,
      new ConfigService({ JWT_SECRET: secret }),
      users,
    );
    await expect(auth.login('-bypass admin 7')).rejects.toThrow(
      'Invalid or expired access token',
    );
    await expect(auth.login(`-bypass user 7 ${bypassSecret}`)).rejects.toThrow(
      'Invalid or expired access token',
    );
    expect(redis.setSession).not.toHaveBeenCalled();
    await expect(auth.login('-bypass guest')).resolves.toEqual({
      token: expect.any(String) as string,
    });
  });

  it.each(['', 'short-secret', `${bypassSecret} whitespace`])(
    'rejects unsafe bypass secret configuration %#',
    (unsafeSecret) => {
      expect(
        () =>
          new AuthService(
            jwt,
            redis,
            new ConfigService({
              JWT_SECRET: secret,
              OPEN_TICKET_BYPASS_SECRET: unsafeSecret,
            }),
            users,
          ),
      ).toThrow('OPEN_TICKET_BYPASS_SECRET');
    },
  );

  it('rejects a bypass session after its requested lifetime', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: `-bypass guest 7 ${bypassSecret}` })
      .expect(200);
    const clock = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse(response.body.expires_at as string) + 1);
    try {
      await request(app.getHttpServer())
        .get('/api/auth/session')
        .set('Cookie', response.headers['set-cookie'][0].split(';')[0])
        .expect(401);
    } finally {
      clock.mockRestore();
    }
  });

  it('rate-limits bypass attempts before issuing a session', async () => {
    redis.recordAttempt.mockResolvedValueOnce(LOGIN_ATTEMPT_LIMIT + 1);
    const response = await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: '-bypass guest' })
      .expect(429);
    expect(redis.setSession).not.toHaveBeenCalled();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    null,
    {},
    { token: '' },
    { token: 123 },
    { token: 'x'.repeat(8193) },
    { token: 'x', role: 'admin' },
  ])('rejects invalid request body %j', async (body) => {
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send(body ?? {})
      .expect(400);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it('preserves the default JSON body size limit outside docs', async () => {
    const defaultBodyLimitBytes = 100 * 1024;
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: 'x'.repeat(defaultBodyLimitBytes) })
      .expect(413);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it.each([
    'byPass',
    `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"mock"}').toString('base64url')}.`,
  ])('rejects unverified token %s', async (token) => {
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token })
      .expect(401);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it.each([
    { secret: 'a-different-secret', algorithm: 'HS256' as const },
    { secret, algorithm: 'HS384' as const },
    { secret, issuer: 'other-app' },
    { secret, audience: 'other-app' },
    { secret, expiresIn: -1 },
  ])('rejects invalid JWT verification options %j', async (options) => {
    const token = jwt.sign(validClaims, {
      secret,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 3600,
      ...options,
    });
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token })
      .expect(401);
  });

  it.each([
    { sub: '' },
    { username: null },
    { auth_provider: undefined },
    { role: undefined },
    { role: '' },
  ])('rejects missing profile claims %j', async (claims) => {
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: signToken(claims) })
      .expect(401);
  });

  it('rejects tokens from non-bypass auth providers', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: signToken({ auth_provider: 'token' }) })
      .expect(401);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it('requires an expiry claim', async () => {
    const token = jwt.sign(validClaims, {
      secret,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token })
      .expect(401);
  });

  it.each([
    '',
    `${SESSION_COOKIE}=byPass`,
    `${SESSION_COOKIE}=${'a'.repeat(64)}`,
  ])('rejects missing, forged or expired sessions', async (cookie) => {
    await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('denies access to corrupted Redis records', async () => {
    const sessionId = 'a'.repeat(64);
    const key =
      SESSION_PREFIX + createHash('sha256').update(sessionId).digest('hex');
    records.set(key, '{"user":null}');
    await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', `${SESSION_COOKIE}=${sessionId}`)
      .expect(503);
  });

  it('returns 429 at the login rate limit without verifying or storing a session', async () => {
    redis.recordAttempt.mockResolvedValueOnce(LOGIN_ATTEMPT_LIMIT + 1);
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: signToken() })
      .expect(429);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it('denies cross-origin login requests', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .set('Origin', 'https://untrusted.invalid')
      .send({ token: signToken() })
      .expect(403);
    expect(redis.setSession).not.toHaveBeenCalled();
  });

  it('does not set cookies when Redis persistence fails', async () => {
    redis.setSession.mockRejectedValueOnce(new ServiceUnavailableException());
    const response = await request(app.getHttpServer())
      .post('/api/auth/login/token')
      .send({ token: signToken() })
      .expect(503);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  describe('POST /api/auth/logout', () => {
    const sessionId = 'a'.repeat(64);
    const cookie = `${SESSION_COOKIE}=${sessionId}`;
    const key =
      SESSION_PREFIX + createHash('sha256').update(sessionId).digest('hex');

    it('deletes the current session, preserves other keys and expires the cookie', async () => {
      records.set(key, '{"user":null}');
      records.set('unrelated-key', 'keep');
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', `other=value; ${cookie}`)
        .expect(204);
      expect(redis.deleteSession).toHaveBeenCalledWith(key);
      expect(records.has(key)).toBe(false);
      expect(records.get('unrelated-key')).toBe('keep');
      expect(response.text).toBe('');
      expect(response.headers['cache-control']).toBe('no-store');
      const clearedCookie = response.headers['set-cookie'][0];
      expect(clearedCookie).toContain(`${SESSION_COOKIE}=;`);
      expect(clearedCookie).toContain('Expires=Thu, 01 Jan 1970');
      expect(clearedCookie).toContain('Path=/api');
      expect(clearedCookie).toContain('HttpOnly');
      expect(clearedCookie).toContain('Secure');
      expect(clearedCookie).toContain('SameSite=Lax');
      await request(app.getHttpServer())
        .get('/api/auth/session')
        .set('Cookie', cookie)
        .expect(401);
    });

    it('allows repeated logout for an already removed session', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
    });

    it.each(['', `${SESSION_COOKIE}=`, `${SESSION_COOKIE}=invalid`])(
      'rejects missing or malformed cookie %j without deleting anything',
      async (invalidCookie) => {
        const response = await request(app.getHttpServer())
          .post('/api/auth/logout')
          .set('Cookie', invalidCookie)
          .expect(401);
        expect(redis.deleteSession).not.toHaveBeenCalled();
        expect(response.headers['set-cookie']).toBeUndefined();
      },
    );

    it('rejects cross-origin logout', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Origin', 'https://untrusted.invalid')
        .set('Cookie', cookie)
        .expect(403);
      expect(redis.deleteSession).not.toHaveBeenCalled();
    });

    it('does not clear the cookie or report success when Redis deletion fails', async () => {
      redis.deleteSession.mockRejectedValueOnce(
        new ServiceUnavailableException(),
      );
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(503);
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });
});
