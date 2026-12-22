import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const createContext = (role?: Role): ExecutionContext =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { role } : undefined }),
      }),
    }) as unknown as ExecutionContext;

  it('allows access when no roles metadata is set', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(createContext(Role.STUDENT))).toBe(true);
  });

  it('allows access when user role is permitted', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([Role.HEADMASTER, Role.BURSAR]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(createContext(Role.BURSAR))).toBe(true);
  });

  it('throws ForbiddenException when user role is not permitted', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([Role.HEADMASTER]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(createContext(Role.TEACHER))).toThrow(ForbiddenException);
  });
});
