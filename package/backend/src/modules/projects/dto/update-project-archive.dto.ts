import { IsBoolean, ValidateIf } from 'class-validator';

export class UpdateProjectArchiveDto {
  @ValidateIf(
    (dto: UpdateProjectArchiveDto) =>
      dto.is_archive !== undefined || dto.isArchived === undefined,
  )
  @IsBoolean()
  is_archive?: boolean;

  @ValidateIf(
    (dto: UpdateProjectArchiveDto) =>
      dto.isArchived !== undefined || dto.is_archive === undefined,
  )
  @IsBoolean()
  isArchived?: boolean;
}
