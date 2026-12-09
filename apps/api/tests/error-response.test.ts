/**
 * Traduction des exceptions en réponses HTTP `{ code, message }`.
 *
 * Le cas 413 protège l'envoi d'un logo en data URL : `body-parser` rejette un corps
 * trop volumineux avec une erreur qui n'est pas une `HttpException`, et le filtre la
 * transformait auparavant en 500 « Erreur interne du serveur ».
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BadRequestException } from '@nestjs/common';
import { toErrorResponse } from '../src/http/error-response.ts';
import { forbidden } from '../src/core/errors.ts';

test('une erreur métier conserve son statut et son code', () => {
  assert.deepEqual(toErrorResponse(forbidden('Accès interdit')), {
    status: 403,
    code: 'forbidden',
    message: 'Accès interdit',
  });
});

test('une HttpException est traduite en http_error', () => {
  assert.deepEqual(toErrorResponse(new BadRequestException('Données invalides')), {
    status: 400,
    code: 'http_error',
    message: 'Données invalides',
  });
});

test("un corps trop volumineux renvoie 413 au lieu d'une erreur interne", () => {
  const tooLarge = Object.assign(new Error('request entity too large'), {
    status: 413,
    type: 'entity.too.large',
  });
  assert.deepEqual(toErrorResponse(tooLarge), {
    status: 413,
    code: 'payload_too_large',
    message: 'Le contenu envoyé est trop volumineux',
  });
});

test('un JSON malformé renvoie 400', () => {
  const malformed = Object.assign(new SyntaxError('Unexpected token'), { status: 400 });
  assert.equal(toErrorResponse(malformed).status, 400);
});

test('une erreur inattendue reste une erreur interne', () => {
  assert.deepEqual(toErrorResponse(new Error('boum')), {
    status: 500,
    code: 'internal_error',
    message: 'Erreur interne du serveur',
  });
});
