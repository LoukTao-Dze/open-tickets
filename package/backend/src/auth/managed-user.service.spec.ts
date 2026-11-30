import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { SupabaseService } from '../supabase/supabase.service';
import { ManagedUserService } from './managed-user.service';

describe('ManagedUserService', () => {
  const query = {
    select: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    gt: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn(),
    upsert: jest.fn().mockReturnThis(),
    single: jest.fn(),
  };
  let service: ManagedUserService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ManagedUserService,
        {
          provide: SupabaseService,
          useValue: { getClient: () => ({ from: () => query }) },
        },
      ],
    }).compile();
    service = module.get(ManagedUserService);
  });

  it('issues a hashed activation token and consumes it only for an unactivated, unexpired account', async () => {
    query.maybeSingle.mockResolvedValueOnce({
      data: { id: 'user-id' },
      error: null,
    });
    const { token } = await service.issueActivation('user-id');
    expect(token).toMatch(/^[a-f0-9]{32}$/);
    expect(query.update).toHaveBeenCalledWith(
      expect.objectContaining({
        activation_hash: createHash('sha256').update(token).digest('hex'),
      }),
    );
    query.maybeSingle.mockResolvedValueOnce({
      data: { id: 'user-id' },
      error: null,
    });
    await service.activate(token, 'a long password');
    expect(query.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        password_hash: expect.stringMatching(
          /^[a-f0-9]{32}:[a-f0-9]{128}$/,
        ) as string,
        activation_hash: null,
      }),
    );
    expect(query.eq).toHaveBeenCalledWith(
      'activation_hash',
      createHash('sha256').update(token).digest('hex'),
    );
    expect(query.gt).toHaveBeenCalledWith(
      'activation_expires_at',
      expect.any(String),
    );
    expect(query.is).toHaveBeenCalledWith('password_hash', null);
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(service.activate(token, 'a long password')).rejects.toThrow(
      'Invalid or expired',
    );
  });

  it('authenticates case-insensitively without treating underscores as wildcards', async () => {
    query.maybeSingle.mockResolvedValueOnce({
      data: { id: 'id' },
      error: null,
    });
    await service.activate('a'.repeat(32), 'a long password');
    const passwordHash = (
      query.update.mock.calls[0][0] as { password_hash: string }
    ).password_hash;
    const user = {
      id: 'id',
      username: 'test_user',
      role: 'user',
      password_hash: passwordHash,
    };
    query.maybeSingle.mockResolvedValueOnce({ data: user, error: null });
    await expect(
      service.authenticate('Test_User', 'a long password'),
    ).resolves.toEqual(user);
    expect(query.eq).toHaveBeenCalledWith('username_key', 'test_user');
    query.maybeSingle.mockResolvedValueOnce({ data: user, error: null });
    await expect(
      service.authenticate('test_user', 'wrong password'),
    ).rejects.toThrow('Invalid username or password');
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(
      service.authenticate('missing', 'wrong password'),
    ).rejects.toThrow('Invalid username or password');
  });

  it('reads and updates only the managed profile fields for the signed-in user', async () => {
    const session = {
      user: {
        user_id: 'account-id',
        username: 'member',
        role: 'user',
        auth_provider: 'password' as const,
      },
      expires_at: '2099-01-01T00:00:00Z',
    };
    query.maybeSingle.mockResolvedValueOnce({
      data: {
        id: 'account-id',
        username: 'member',
        role: 'user',
        first_name: 'Ada',
        last_name: null,
        display_name: 'Ada Lovelace',
        image_url: null,
        password_hash: 'secret-hash',
      },
      error: null,
    });
    await expect(service.profile(session)).resolves.toMatchObject({
      user_id: 'account-id',
      first_name: 'Ada',
      display_name: 'Ada Lovelace',
    });

    query.maybeSingle.mockResolvedValueOnce({
      data: {
        id: 'account-id',
        username: 'member',
        role: 'user',
        first_name: 'Grace',
        last_name: null,
        display_name: null,
        image_url: null,
        password_hash: 'secret-hash',
      },
      error: null,
    });
    await service.updateProfile(session, { firstName: 'Grace' });
    expect(query.eq).toHaveBeenLastCalledWith('id', 'account-id');
    expect(query.update).toHaveBeenLastCalledWith({ first_name: 'Grace' });
  });

  it('persists token-account profile details under the verified session identity', async () => {
    query.single.mockResolvedValueOnce({
      data: {
        first_name: 'Ada',
        last_name: null,
        display_name: 'Ada',
        image_url: null,
      },
      error: null,
    });
    const session = {
      user: {
        user_id: 'role-admin',
        username: 'role-admin',
        role: 'admin',
        auth_provider: 'bypass' as const,
      },
      expires_at: '2099-01-01T00:00:00Z',
    };

    await expect(
      service.updateProfile(session, {
        firstName: 'Ada',
        displayName: 'Ada',
        imageUrl: null,
      }),
    ).resolves.toMatchObject({ user_id: 'role-admin', role: 'admin' });
    expect(query.upsert).toHaveBeenCalledWith(
      {
        auth_provider: 'bypass',
        user_id: 'role-admin',
        first_name: 'Ada',
        display_name: 'Ada',
        image_url: null,
      },
      { onConflict: 'auth_provider,user_id' },
    );
  });
});
