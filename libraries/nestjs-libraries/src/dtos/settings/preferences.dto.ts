import { IsBoolean, IsOptional } from 'class-validator';

export class PreferencesDto {
  @IsOptional()
  @IsBoolean()
  aiDraftOnly?: boolean;

  @IsOptional()
  @IsBoolean()
  reconnectTimer?: boolean;
}
