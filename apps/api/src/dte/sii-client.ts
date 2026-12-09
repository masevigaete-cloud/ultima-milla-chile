import { XMLParser } from 'fast-xml-parser';
import type { Certificate } from './signer';
import { signXml } from './signer';

/**
 * Cliente del SII para DTE (facturas, notas, guías).
 * Ambientes: certificación = maullin.sii.cl, producción = palena.sii.cl.
 * Las boletas (39/41) usan otra API REST del SII; ver docs/facturacion-sii.md.
 */
export class SiiClient {
  private token?: { value: string; at: number };

  constructor(private readonly cert: Certificate, private readonly env: 'certificacion' | 'produccion' = 'certificacion') {}

  get host() {
    return this.env === 'produccion' ? 'palena.sii.cl' : 'maullin.sii.cl';
  }

  private async soap(path: string, method: string, body = ''): Promise<string> {
    const envelope = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><${method}>${body}</${method}></soapenv:Body></soapenv:Envelope>`;
    const res = await fetch(`https://${this.host}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '' }, body: envelope,
    });
    if (!res.ok) throw new Error(`SII ${method} HTTP ${res.status}`);
    const text = await res.text();
    // La respuesta trae un XML escapado dentro del nodo <*Return>
    const inner = text.match(/<\w*Return[^>]*>([\s\S]*?)<\/\w*Return>/)?.[1] ?? '';
    return inner.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  }

  /** Autenticación: semilla -> firma -> token (vigencia ~1 hora). */
  async getToken(): Promise<string> {
    if (this.token && Date.now() - this.token.at < 50 * 60 * 1000) return this.token.value;
    const seedXml = await this.soap('/DTEWS/CrSeed.jws', 'getSeed');
    const seed = seedXml.match(/<SEMILLA>(\d+)<\/SEMILLA>/)?.[1];
    if (!seed) throw new Error('SII: no se obtuvo semilla');
    const req = signXml(`<getToken><item><Semilla>${seed}</Semilla></item></getToken>`, '', '/*', this.cert);
    const tokXml = await this.soap('/DTEWS/GetTokenFromSeed.jws', 'getToken', `<pszXml><![CDATA[${req}]]></pszXml>`);
    const token = tokXml.match(/<TOKEN>([^<]+)<\/TOKEN>/)?.[1];
    if (!token) throw new Error(`SII: token rechazado ${tokXml.slice(0, 200)}`);
    this.token = { value: token, at: Date.now() };
    return token;
  }

  /** Sube un EnvioDTE firmado. Devuelve el TRACKID. */
  async upload(envioXml: string, rutEnvia: string, rutEmisor: string): Promise<string> {
    const token = await this.getToken();
    const [rs, ds] = rutEnvia.split('-');
    const [rc, dc] = rutEmisor.split('-');
    const form = new FormData();
    form.append('rutSender', rs); form.append('dvSender', ds);
    form.append('rutCompany', rc); form.append('dvCompany', dc);
    form.append('archivo', new Blob([Buffer.from(envioXml, 'latin1')], { type: 'text/xml' }), 'envio.xml');
    const res = await fetch(`https://${this.host}/cgi_dte/UPL/DTEUpload`, {
      method: 'POST', body: form, headers: { Cookie: `TOKEN=${token}`, 'User-Agent': 'Mozilla/4.0 (compatible; PROG 1.0; UltimaMilla)' },
    });
    const text = await res.text();
    const p = new XMLParser().parse(text);
    const status = Number(p?.RECEPCIONDTE?.STATUS);
    if (status !== 0) throw new Error(`SII rechazó el envío (STATUS ${status})`);
    return String(p.RECEPCIONDTE.TRACKID);
  }

  /** Consulta el estado de un envío por TRACKID. */
  async uploadStatus(trackId: string, rutEmisor: string): Promise<{ estado: string; glosa?: string }> {
    const token = await this.getToken();
    const [rut, dv] = rutEmisor.split('-');
    const xml = await this.soap('/DTEWS/QueryEstUp.jws', 'getEstUp',
      `<RutCompania>${rut}</RutCompania><DvCompania>${dv}</DvCompania><TrackId>${trackId}</TrackId><Token>${token}</Token>`);
    return { estado: xml.match(/<ESTADO>([^<]+)<\/ESTADO>/)?.[1] ?? 'DESCONOCIDO', glosa: xml.match(/<GLOSA>([^<]+)<\/GLOSA>/)?.[1] };
  }
}
