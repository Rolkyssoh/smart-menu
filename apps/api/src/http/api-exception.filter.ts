/**
 * Traduction des erreurs du cœur (`ApiError`) en réponses HTTP.
 *
 * Le corps d'erreur est `{ code, message }` : le client `createApiClient('http')`
 * peut afficher `message` tel quel (mêmes libellés que le mock).
 */
import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { ApiError } from '../core/errors.ts';

interface ResponseLike {
  status(code: number): { json(body: unknown): void };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<ResponseLike>();

    if (exception instanceof ApiError) {
      response.status(exception.status).json({
        code: exception.code,
        message: exception.message,
      });
      return;
    }

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json({
        code: 'http_error',
        message: exception.message,
      });
      return;
    }

    response.status(500).json({
      code: 'internal_error',
      message: 'Erreur interne du serveur',
    });
  }
}
