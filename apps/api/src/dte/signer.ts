import forge from 'node-forge';
import { SignedXml } from 'xml-crypto';

export interface Certificate {
  privateKeyPem: string;
  certPem: string;
  /** RUT del titular del certificado (va como RutEnvia en la carátula). */
  rut?: string;
}

/** Abre el certificado digital (.p12/.pfx) de la empresa o su representante. */
export function loadP12(p12: Buffer, password: string): Certificate {
  const asn1 = forge.asn1.fromDer(p12.toString('binary'));
  const pkcs12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);
  const keyBag = pkcs12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0];
  const certBag = pkcs12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag]?.[0];
  if (!keyBag?.key || !certBag?.cert) throw new Error('Certificado inválido');
  return { privateKeyPem: forge.pki.privateKeyToPem(keyBag.key), certPem: forge.pki.certificateToPem(certBag.cert) };
}

function keyInfo(certPem: string): string {
  const cert = forge.pki.certificateFromPem(certPem);
  const pub = cert.publicKey as forge.pki.rsa.PublicKey;
  const b64 = (n: forge.jsbn.BigInteger) => forge.util.encode64(forge.util.hexToBytes(n.toString(16).padStart(n.toString(16).length + (n.toString(16).length % 2), '0')));
  const der = forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
  return `<KeyValue><RSAKeyValue><Modulus>${b64(pub.n)}</Modulus><Exponent>${b64(pub.e)}</Exponent></RSAKeyValue></KeyValue>` +
    `<X509Data><X509Certificate>${der}</X509Certificate></X509Data>`;
}

/**
 * Firma XMLDSig enveloped como exige el SII (RSA-SHA1, C14N, KeyValue + X509).
 * `refId` es el atributo ID del nodo firmado (vacío = documento completo); la firma se agrega como último hijo de `parentXpath`.
 */
export function signXml(xml: string, refId: string, parentXpath: string, cert: Certificate): string {
  const sig = new SignedXml({
    privateKey: cert.privateKeyPem,
    publicCert: cert.certPem,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    getKeyInfoContent: () => keyInfo(cert.certPem),
  });
  sig.addReference(refId
    ? {
        xpath: `//*[@ID='${refId}']`,
        digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
        transforms: ['http://www.w3.org/TR/2001/REC-xml-c14n-20010315'],
      }
    : {
        // Documento completo (URI=""), usado para pedir el token al SII
        xpath: '/*',
        isEmptyUri: true,
        digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
        transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature'],
      });
  sig.computeSignature(xml, { location: { reference: parentXpath, action: 'append' } });
  return sig.getSignedXml();
}
