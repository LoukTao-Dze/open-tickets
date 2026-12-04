import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export enum TicketOptionCategory {
  PRIORITY = 'priority',
  TASK_TYPE = 'task_type',
  JOB_TYPE = 'job_type',
  META = 'meta',
}

export class TicketOptionDto {
  @IsEnum(TicketOptionCategory)
  category: TicketOptionCategory;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9_]+$/)
  icon?: string | null;
}
