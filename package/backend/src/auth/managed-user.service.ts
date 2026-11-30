import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { SupabaseService } from '../supabase/supabase.service';
import { AuthSession, EnumAuthProvider } from './auth.dto';
import { ManagedUserDto, ProfileUpdateDto } from './managed-user.dto';

const scrypt = promisify(scryptCallback);
const ACTIVATION_LIFETIME_MS = 24 * 60 * 60 * 1000;
const USER_COLUMNS =
  'id, username, role, first_name, last_name, display_name, image_url, password_hash';
const PUBLIC_COLUMNS =
  'id, username, role, first_name, last_name, display_name, image_url';
const PROFILE_COLUMNS = 'first_name, last_name, display_name, image_url';

interface UserRow {
  id: string;
  username: string;
  role: string;
  password_hash: string | null;
}

interface ProfileFields {
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
}

interface ProfileUserRow extends ProfileFields {
  id: string;
  username: string;
  role: string;
  password_hash: string | null;
}

@Injectable()
export class ManagedUserService {
  private readonly logger = new Logger(ManagedUserService.name);
  constructor(private readonly supabase: SupabaseService) {}

  private failure(operation: string, code?: string): never {
    this.logger.error(
      `Managed user ${operation} failed${code ? ` (${code})` : ''}`,
    );
    throw new ServiceUnavailableException(
      'User service temporarily unavailable',
    );
  }

  private async findUsername(username: string): Promise<UserRow | null> {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .select(USER_COLUMNS)
      .eq('username_key', username.toLowerCase())
      .maybeSingle<UserRow>();
    if (error) this.failure('lookup', error.code);
    return data;
  }

  async status(
    username: string,
  ): Promise<{ exists: boolean; needsActivation: boolean }> {
    const user = await this.findUsername(username);
    return { exists: !!user, needsActivation: !!user && !user.password_hash };
  }

  async list() {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .select(USER_COLUMNS)
      .order('created_at');
    if (error) this.failure('list', error.code);
    return {
      data: (data ?? []).map(({ password_hash, ...user }) => ({
        ...user,
        needsActivation: !password_hash,
      })),
    };
  }

  private fields(dto: ManagedUserDto) {
    return {
      username: dto.username,
      role: dto.role,
      first_name: dto.firstName || null,
      last_name: dto.lastName || null,
      display_name: dto.displayName || null,
      image_url: dto.imageUrl || null,
    };
  }

  async create(dto: ManagedUserDto) {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .insert(this.fields(dto))
      .select(PUBLIC_COLUMNS)
      .single();
    if (error?.code === '23505')
      throw new ConflictException('Username already exists');
    if (error?.code === '23503')
      throw new ConflictException('Role does not exist');
    if (error) this.failure('create', error.code);
    return { data };
  }

  async update(id: string, dto: ManagedUserDto) {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .update(this.fields(dto))
      .eq('id', id)
      .select(PUBLIC_COLUMNS)
      .maybeSingle();
    if (error?.code === '23505')
      throw new ConflictException('Username already exists');
    if (error?.code === '23503')
      throw new ConflictException('Role does not exist');
    if (error) this.failure('update', error.code);
    if (!data) throw new NotFoundException('User not found');
    return { data };
  }

  async delete(id: string) {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) this.failure('delete', error.code);
    if (!data) throw new NotFoundException('User not found');
  }

  async issueActivation(id: string): Promise<{ token: string }> {
    const token = randomBytes(16).toString('hex');
    // Store only a hash so a database read cannot reveal the activation link.
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .update({
        activation_hash: createHash('sha256').update(token).digest('hex'),
        activation_expires_at: new Date(
          Date.now() + ACTIVATION_LIFETIME_MS,
        ).toISOString(),
      })
      .eq('id', id)
      .is('password_hash', null)
      .select('id')
      .maybeSingle();
    if (error) this.failure('issue activation', error.code);
    if (!data)
      throw new NotFoundException('User not found or already activated');
    return { token };
  }

  async activate(token: string, password: string): Promise<void> {
    const salt = randomBytes(16).toString('hex');
    const hash = (await scrypt(password, salt, 64)) as Buffer;
    // Conditional update atomically consumes the link and prevents password resets.
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .update({
        password_hash: `${salt}:${hash.toString('hex')}`,
        activation_hash: null,
        activation_expires_at: null,
      })
      .eq('activation_hash', createHash('sha256').update(token).digest('hex'))
      .gt('activation_expires_at', new Date().toISOString())
      .is('password_hash', null)
      .select('id')
      .maybeSingle();
    if (error) this.failure('activate', error.code);
    if (!data)
      throw new UnauthorizedException('Invalid or expired activation link');
  }

  async authenticate(username: string, password: string): Promise<UserRow> {
    const user = await this.findUsername(username);
    // Always perform scrypt, including for nonexistent accounts.
    const [salt, expectedHex] = user?.password_hash?.split(':') ?? [
      '0'.repeat(32),
      '0'.repeat(128),
    ];
    if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(expectedHex)) {
      this.failure('verify password');
    }
    const actual = (await scrypt(password, salt, 64)) as Buffer;
    if (
      !user?.password_hash ||
      !timingSafeEqual(actual, Buffer.from(expectedHex, 'hex'))
    ) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return user;
  }

  async current(id: string): Promise<UserRow> {
    const { data, error } = await this.supabase
      .getClient()
      .from('managed_users')
      .select(USER_COLUMNS)
      .eq('id', id)
      .maybeSingle<UserRow>();
    if (error) this.failure('session lookup', error.code);
    if (!data || !data.password_hash)
      throw new UnauthorizedException('Session expired or missing');
    return data;
  }

  async profile(session: AuthSession) {
    if (session.user.auth_provider === EnumAuthProvider.PASSWORD) {
      const { data, error } = await this.supabase
        .getClient()
        .from('managed_users')
        .select(`${PUBLIC_COLUMNS}, password_hash`)
        .eq('id', session.user.user_id)
        .maybeSingle<ProfileUserRow>();
      if (error) this.failure('profile lookup', error.code);
      if (!data || !data.password_hash)
        throw new UnauthorizedException('Session expired or missing');
      return this.profileResponse(session, data);
    }

    const { data, error } = await this.supabase
      .getClient()
      .from('user_profiles')
      .select(PROFILE_COLUMNS)
      .eq('auth_provider', session.user.auth_provider)
      .eq('user_id', session.user.user_id)
      .maybeSingle<ProfileFields>();
    if (error) this.failure('profile lookup', error.code);
    return this.profileResponse(session, data);
  }

  async updateProfile(
    session: AuthSession,
    dto: ProfileUpdateDto,
  ) {
    const fields = this.profileFields(dto);
    if (session.user.auth_provider === EnumAuthProvider.PASSWORD) {
      const { data, error } = await this.supabase
        .getClient()
        .from('managed_users')
        .update(fields)
        .eq('id', session.user.user_id)
        .select(`${PUBLIC_COLUMNS}, password_hash`)
        .maybeSingle<ProfileUserRow>();
      if (error) this.failure('profile update', error.code);
      if (!data || !data.password_hash)
        throw new UnauthorizedException('Session expired or missing');
      return this.profileResponse(session, data);
    }

    const { data, error } = await this.supabase
      .getClient()
      .from('user_profiles')
      .upsert(
        {
          auth_provider: session.user.auth_provider,
          user_id: session.user.user_id,
          ...fields,
        },
        { onConflict: 'auth_provider,user_id' },
      )
      .select(PROFILE_COLUMNS)
      .single<ProfileFields>();
    if (error) this.failure('profile update', error.code);
    if (!data) this.failure('profile update');
    return this.profileResponse(session, data);
  }

  private profileFields(dto: ProfileUpdateDto): Partial<ProfileFields> {
    const fields: Partial<ProfileFields> = {};
    if (dto.firstName !== undefined) fields.first_name = dto.firstName;
    if (dto.lastName !== undefined) fields.last_name = dto.lastName;
    if (dto.displayName !== undefined) fields.display_name = dto.displayName;
    if (dto.imageUrl !== undefined) fields.image_url = dto.imageUrl;
    return fields;
  }

  private profileResponse(session: AuthSession, fields: ProfileFields | null) {
    return {
      user_id: session.user.user_id,
      username: session.user.username,
      role: session.user.role,
      first_name: fields?.first_name ?? null,
      last_name: fields?.last_name ?? null,
      display_name: fields?.display_name ?? null,
      image_url: fields?.image_url ?? null,
    };
  }
}
