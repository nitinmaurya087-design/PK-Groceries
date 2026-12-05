import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<{
      status(code: number): { json(body: unknown): void };
      setHeader(name: string, value: string): void;
    }>();
    const request = context.getRequest<{ method: string; url: string }>();
    const requestId = randomUUID();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error.';
    if (exception instanceof HttpException) {
      const detail = exception.getResponse();
      if (typeof detail === 'string') message = detail;
      else if (typeof detail === 'object' && detail !== null && 'message' in detail) {
        const value = detail.message;
        message =
          typeof value === 'string'
            ? value
            : Array.isArray(value)
              ? value.join('; ')
              : 'Request validation failed.';
      }
    } else {
      const error = exception instanceof Error ? exception : new Error('Unknown API exception');
      console.error(
        JSON.stringify({
          level: 'error',
          requestId,
          method: request.method,
          url: request.url,
          message: error.message,
          stack: error.stack,
        }),
      );
    }
    const code = status >= 500 ? 'INTERNAL_ERROR' : statusCode(status);
    response.setHeader('X-Request-Id', requestId);
    response.status(status).json({ code, message, requestId });
  }
}

function statusCode(status: number) {
  const names: Record<number, string> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    422: 'UNPROCESSABLE_ENTITY',
    429: 'TOO_MANY_REQUESTS',
    503: 'SERVICE_UNAVAILABLE',
  };
  return names[status] ?? 'REQUEST_FAILED';
}
