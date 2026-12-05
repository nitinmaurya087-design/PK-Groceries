import { createParamDecorator, ExecutionContext } from '@nestjs/common';
export type AuthUser = { sub: string; role: 'CUSTOMER' | 'STAFF' | 'ADMIN'; sessionId: string };
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<{ user: AuthUser }>().user,
);
