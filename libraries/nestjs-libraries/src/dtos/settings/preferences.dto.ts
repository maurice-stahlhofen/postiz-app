import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class PreferencesDto {
  @IsOptional()
  @IsBoolean()
  aiDraftOnly?: boolean;

  @IsOptional()
  @IsBoolean()
  reconnectTimer?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  writingStyle?: string;
}
