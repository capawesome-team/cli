import { AxiosError, AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { getMessageFromUnknownError } from './error.js';

describe('getMessageFromUnknownError', () => {
  const createAxiosError = (response: Pick<AxiosResponse, 'data' | 'status'>): AxiosError =>
    new AxiosError('Request failed', undefined, undefined, undefined, response as AxiosResponse);

  it('should read the message from a JSON body that comes as a Buffer', () => {
    const error = createAxiosError({ data: Buffer.from('{"message":"App not found."}'), status: 404 });

    expect(getMessageFromUnknownError(error)).toBe('App not found.');
  });

  it('should read a plain text body that comes as an ArrayBuffer as the message', () => {
    const error = createAxiosError({ data: new TextEncoder().encode('Bad request.').buffer, status: 400 });

    expect(getMessageFromUnknownError(error)).toBe('Bad request.');
  });

  it('should show the message of the API for a 503', () => {
    const error = createAxiosError({ data: { message: 'Try again in a few seconds.' }, status: 503 });

    expect(getMessageFromUnknownError(error)).toBe('Try again in a few seconds.');
  });

  it('should show the fixed text instead of the message of the API for a 502', () => {
    const error = createAxiosError({ data: { message: 'Upstream answered: example error.' }, status: 502 });

    expect(getMessageFromUnknownError(error)).toBe('An internal server error has occurred. Please try again later.');
  });

  it('should show the fixed text for a 500 without a message of the API', () => {
    const error = createAxiosError({ data: '<html>Internal Server Error</html>', status: 500 });

    expect(getMessageFromUnknownError(error)).toBe('An internal server error has occurred. Please try again later.');
  });
});
