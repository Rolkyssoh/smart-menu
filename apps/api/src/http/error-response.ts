/**
 * Traduction pure d'une exception en réponse HTTP `{ code, message }`.
 *
 * Isolée du filtre Nest (qui porte un décorateur, donc non importable par les tests
 * exécutés avec le type-stripping de Node) pour rester testable in-process.
 */
import { HttpException } from '@nestjs/common';
import { ApiError } from '../core/errors.ts';

export interface ErrorResponse {
  status: number;
  code: string;
  message: string;
}

/**
 * `body-parser` lève des erreurs (`entity.too.large`, JSON malformé) qui ne sont pas des
 * `HttpException` : sans ce test, elles finiraient en 500 « Erreur interne du serveur ».
 */
function bodyParserStatus(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const { status, statusCode } = exception as { status?: unknown; statusCode?: unknown };
  const code = typeof status === 'number' ? status : statusCode;
  return typeof code === 'number' && code >= 400 && code <= 599 ? code : undefined;
}

export function toErrorResponse(exception: unknown): ErrorResponse {
  if (exception instanceof ApiError) {
    return { status: exception.status, code: exception.code, message: exception.message };
  }

  if (exception instanceof HttpException) {
    return { status: exception.getStatus(), code: 'http_error', message: exception.message };
  }

  const parserStatus = bodyParserStatus(exception);
  if (parserStatus !== undefined) {
    const tooLarge = parserStatus === 413;
    return {
      status: parserStatus,
      code: tooLarge ? 'payload_too_large' : 'bad_request',
      message: tooLarge ? 'Le contenu envoyé est trop volumineux' : 'Requête invalide',
    };
  }

  return { status: 500, code: 'internal_error', message: 'Erreur interne du serveur' };
}
