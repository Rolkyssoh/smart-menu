/**
 * Erreurs métier du serveur — traduites en statut HTTP par la couche transport.
 *
 * Les messages reprennent volontairement ceux de la façade mock
 * (`packages/api-client/src/mock.ts`) : le client doit voir le même comportement
 * qu'il tourne sur le mock ou sur le serveur (`createApiClient('http')`).
 *
 * Note : pas de paramètres-propriétés TypeScript ici (`constructor(readonly x)`),
 * elles ne sont pas supportées par le type-stripping de Node qui exécute les tests.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string = 'api_error') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message: string): ApiError =>
  new ApiError(400, message, 'bad_request');

export const notFound = (message: string): ApiError => new ApiError(404, message, 'not_found');

export const conflict = (message: string): ApiError => new ApiError(409, message, 'conflict');

export const unauthorized = (message: string = 'Identifiants invalides'): ApiError =>
  new ApiError(401, message, 'unauthorized');

export const forbidden = (message: string = 'Accès interdit'): ApiError =>
  new ApiError(403, message, 'forbidden');
