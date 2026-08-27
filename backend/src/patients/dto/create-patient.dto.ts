import { IsDateString, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePatientDto {
  @ApiProperty({ example: 'Alex Rivera' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ required: false, example: '2016-03-14' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiProperty({ required: false, example: '+14155552671', description: 'E.164 format - required for phone (Twilio) sessions' })
  @IsOptional()
  @Matches(/^\+[1-9]\d{7,14}$/, { message: 'Phone must be in E.164 format, e.g. +14155552671' })
  phone?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
