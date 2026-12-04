import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ColumnIdDto } from './column.dto';

export class TicketMetaDto {
  @IsString()
  icon: string;

  @IsString()
  @MaxLength(40)
  label: string;
}

export class CreateTicketDto extends ColumnIdDto {
  @IsString()
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  detail?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  priority: string;

  @IsUUID()
  projectId: string;

  @IsString()
  @MaxLength(80)
  assigneeAlt: string;

  @IsOptional()
  @IsString()
  assigneeAvatarUrl?: string;

  @IsOptional()
  @IsString()
  createDate?: string;

  @IsOptional()
  @IsString()
  updateDate?: string;

  @IsOptional()
  @IsString()
  taskType?: string;

  @IsOptional()
  @IsString()
  jobType?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TicketMetaDto)
  meta?: TicketMetaDto[];
}
