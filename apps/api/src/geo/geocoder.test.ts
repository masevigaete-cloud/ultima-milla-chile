import { describe, expect, it } from 'vitest';
import { addressQuery, insideChile, parseGoogle, parseNominatim } from './geocoder';

describe('geocodificación', () => {
  it('arma la búsqueda con comuna, región y país', () => {
    expect(addressQuery({ address: 'Av. Providencia 1234', comuna: 'Providencia', region: 'Metropolitana' }))
      .toBe('Av. Providencia 1234, Providencia, Metropolitana, Chile');
  });
  it('lee respuestas de Google y Nominatim', () => {
    expect(parseGoogle({ status: 'OK', results: [{ geometry: { location: { lat: -33.4, lng: -70.6 } } }] })).toEqual({ lat: -33.4, lng: -70.6 });
    expect(parseGoogle({ status: 'ZERO_RESULTS', results: [] })).toBeNull();
    expect(parseNominatim([{ lat: '-33.45', lon: '-70.66' }])).toEqual({ lat: -33.45, lng: -70.66 });
    expect(parseNominatim([])).toBeNull();
  });
  it('descarta resultados fuera de Chile', () => {
    expect(insideChile({ lat: -33.45, lng: -70.66 })).toBe(true);
    expect(insideChile({ lat: 40.4, lng: -3.7 })).toBe(false);
  });
});
