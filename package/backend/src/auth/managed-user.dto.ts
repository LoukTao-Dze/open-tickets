import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;
const trimToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

export class UsernameDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[a-zA-Z0-9._-]+$/)
  username!: string;
}

export class UserPasswordDto extends UsernameDto {
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class ActivateUserDto {
  @IsString()
  @Matches(/^[a-f0-9]{32}$/)
  token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class ManagedUserDto extends UsernameDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  role!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  displayName?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['https'] })
  @MaxLength(2048)
  imageUrl?: string;
}

export class ProfileUpdateDto {
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100)
  firstName?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100)
  lastName?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100)
  displayName?: string | null;
  @IsOptional()
  @Transform(trimToNull)
  @IsUrl({ require_protocol: true, protocols: ['https'] })
  @MaxLength(2048)
  imageUrl?: string | null;
}

export class ManagedUserIdDto {
  @IsUUID()
  id!: string;
}
