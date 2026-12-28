// Makes the one secret GitHub needs to build the apps: the settings in .env plus the Android signing key.
// Keep android-key.p12 safe. If it is lost, people must uninstall the app before they can get an update.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import forge from 'node-forge';

if (!existsSync('android-key.p12')) {
  const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair({ bits: 3072 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = '01';
  cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 30);
  const name = [{ name: 'commonName', value: 'Dast-e-kher' }];
  cert.setSubject(name);
  cert.setIssuer(name);
  cert.sign(privateKey, forge.md.sha256.create());
  // The file itself is the secret; the format just insists on a password too.
  const p12 = forge.pkcs12.toPkcs12Asn1(privateKey, [cert], 'dastekher', { friendlyName: 'dastekher', algorithm: '3des' });
  writeFileSync('android-key.p12', forge.asn1.toDer(p12).getBytes(), 'binary');
}
const settings = readFileSync('.env', 'utf8').split(/\r?\n/).filter((line) => /^EXPO_PUBLIC_\w+=./.test(line));
writeFileSync('github-secret.key', [...settings, `ANDROID_KEY=${readFileSync('android-key.p12', 'base64')}`].join('\n'));
console.log('Made github-secret.key. Paste its text into the GitHub secret APP_SETTINGS.');
