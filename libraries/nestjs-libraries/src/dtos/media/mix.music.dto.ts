import { Type } from 'class-transformer';
import { IsDefined, IsNumber, Max, Min } from 'class-validator';

export class MixMusicDto {
  @IsDefined()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  start: number;

  @IsDefined()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  audio_volume: number;

  @IsDefined()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  video_volume: number;
}
