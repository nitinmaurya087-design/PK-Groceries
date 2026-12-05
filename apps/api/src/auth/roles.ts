import { SetMetadata } from '@nestjs/common';
export const ROLES_KEY = 'roles';
export type ApiRole = 'CUSTOMER' | 'STAFF' | 'ADMIN';
export const Roles = (...roles: ApiRole[]) => SetMetadata(ROLES_KEY, roles);
