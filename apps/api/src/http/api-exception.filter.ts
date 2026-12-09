/**
 * Traduction des erreurs du cœur (`ApiError`) en réponses HTTP.
 *
 * Le corps d'erreur est `{ code, message }` : le client `createApiClient('http')`
 * peut afficher `message` tel quel (mêmes libellés que le mock).
 */
import { Catch, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { toErrorResponse } from './error-response.ts';

interface ResponseLike {
  status(code: number): { json(body: unknown): void };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<ResponseLike>();
    const { status, code, message } = toErrorResponse(exception);
    response.status(status).json({ code, message });
  }
}
