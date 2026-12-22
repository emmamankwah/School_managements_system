import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'adom.edupulse.gh' })
  @IsString()
  @IsNotEmpty()
  institutionCode: string;

  @ApiProperty({ example: 'headmaster@adom.edupulse.gh' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'EduPulse@2026' })
  @IsString()
  @MinLength(6)
  password: string;
}
