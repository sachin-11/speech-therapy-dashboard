import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateNotesDto {
  @ApiProperty({ description: 'Full replacement text for the session notes (empty string clears them)' })
  @IsString()
  notes: string;
}
