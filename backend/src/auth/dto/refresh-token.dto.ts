import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token returned by /auth/login, /auth/signup or a previous /auth/refresh call' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
