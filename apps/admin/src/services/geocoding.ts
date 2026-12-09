import type { LanguageCode } from '@resto-qr/i18n';

export interface AddressSuggestion {
  id: string;
  label: string;
}

type JsonRecord = Record<string, unknown>;

const SEARCH_TIMEOUT_MS = 8_000;

export class AddressSearchTimeoutError extends Error {
  constructor() {
    super('Address search timed out');
    this.name = 'AddressSearchTimeoutError';
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(record: JsonRecord, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export async function searchAddresses(
  query: string,
  language: LanguageCode,
  signal: AbortSignal
): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({ q: query, limit: '6', lang: language });
  const requestController = new AbortController();
  let timedOut = false;
  const abortRequest = () => requestController.abort();
  const timeout = setTimeout(() => {
    timedOut = true;
    abortRequest();
  }, SEARCH_TIMEOUT_MS);

  if (signal.aborted) abortRequest();
  else signal.addEventListener('abort', abortRequest, { once: true });

  try {
    const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
      headers: { Accept: 'application/json' },
      signal: requestController.signal,
    });
    if (!response.ok) {
      throw new Error(`Address search failed with status ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.features)) {
      throw new Error('Address search returned an invalid response');
    }

    return payload.features.flatMap((feature, index): AddressSuggestion[] => {
      if (!isRecord(feature) || !isRecord(feature.properties)) return [];

      const properties = feature.properties;
      const street = [text(properties, 'housenumber'), text(properties, 'street')]
        .filter((part): part is string => Boolean(part))
        .join(' ');
      const locality =
        text(properties, 'city') ??
        text(properties, 'locality') ??
        text(properties, 'district') ??
        text(properties, 'county');
      const parts = [
        text(properties, 'name'),
        street,
        text(properties, 'postcode'),
        locality,
        text(properties, 'state'),
        text(properties, 'country'),
      ].filter((part): part is string => Boolean(part));
      const labelParts = [
        ...new Map(parts.map((part) => [part.toLocaleLowerCase(), part])).values(),
      ];
      const label = labelParts.join(', ');
      if (!label) return [];

      const osmId = properties.osm_id;
      const id =
        typeof osmId === 'string' || typeof osmId === 'number'
          ? `${text(properties, 'osm_type') ?? 'place'}-${osmId}`
          : `${label}-${index}`;

      return [{ id, label }];
    });
  } catch (error) {
    if (timedOut && !signal.aborted) throw new AddressSearchTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abortRequest);
  }
}
