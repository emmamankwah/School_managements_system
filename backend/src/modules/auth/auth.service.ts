import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuthenticatedUser, JwtPayload } from '../../../common/types/auth-user.type';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const institutionCode = dto.institutionCode.trim().toLowerCase();
    const email = dto.email.trim().toLowerCase();

    const school = await this.prisma.school.findUnique({
      where: { institutionCode },
    });

    if (!school) {
      throw new UnauthorizedException('Invalid institution code or credentials.');
    }

    const user = await this.prisma.user.findUnique({
      where: { schoolId_email: { schoolId: school.id, email } },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid institution code or credentials.');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid institution code or credentials.');
    }

    const tokens = await this.issueTokens({
      sub: user.id,
      schoolId: school.id,
      institutionCode: school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const refreshTokenHash = await bcrypt.hash(tokens.refreshToken, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash,
        lastLoginAt: new Date(),
      },
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        schoolId: school.id,
        institutionCode: school.institutionCode,
        schoolName: school.schoolName,
        brandColor: school.brandColor,
      },
    };
  }

  async refresh(refreshToken: string) {
    const refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'dev-refresh-secret-change-me',
    );

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { school: true },
    });

    if (!user || !user.isActive || !user.refreshTokenHash) {
      throw new UnauthorizedException('Session has been revoked.');
    }

    const tokenMatches = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!tokenMatches) {
      throw new UnauthorizedException('Refresh token does not match active session.');
    }

    const tokens = await this.issueTokens({
      sub: user.id,
      schoolId: user.schoolId,
      institutionCode: user.school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const nextHash = await bcrypt.hash(tokens.refreshToken, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: nextHash },
    });

    return tokens;
  }

  async logout(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
    return { ok: true };
  }

  async getProfile(currentUser: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: currentUser.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        lastLoginAt: true,
        school: {
          select: {
            id: true,
            institutionCode: true,
            schoolName: true,
            location: true,
            brandColor: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User account not found.');
    }
    return user;
  }

  private async issueTokens(payload: JwtPayload) {
    const accessSecret = this.configService.get<string>(
      'JWT_ACCESS_SECRET',
      'dev-access-secret-change-me',
    );
    const accessExpiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'dev-refresh-secret-change-me',
    );
    const refreshExpiresIn = this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: refreshExpiresIn,
      }),
    ]);

    return { accessToken, refreshToken };
  }
}
