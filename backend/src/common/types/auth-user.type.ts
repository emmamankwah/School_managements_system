import { Role } from '@prisma/client';

export interface AuthenticatedUser {
  userId: string;
  schoolId: string;
  institutionCode: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface JwtPayload {
  sub: string;
  schoolId: string;
  institutionCode: string;
  email: string;
  fullName: string;
  role: Role;
}
