import * as tls from 'tls';
import { createHash } from 'crypto';
import { CertificateInfo } from '../types';

export class CertificateService {
  private readonly PINNED_FINGERPRINT = '50:96:83:D4:3A:4E:A3:44:D4:3F:14:E6:39:DD:6C:50:6E:86:14:6B:B3:3C:CF:69:86:1F:85:1F:42:C9:9D:8B';
  private readonly TELEGRAM_HOST = 'api.telegram.org';
  private readonly TELEGRAM_PORT = 443;

  constructor() {
    console.log('🔐 Certificate service initialized');
    console.log(`📜 Pinned fingerprint: ${this.PINNED_FINGERPRINT}`);
  }

  /**
   * Download and extract current Telegram certificate information
   */
  async downloadTelegramCertificate(): Promise<CertificateInfo> {
    return new Promise((resolve, reject) => {
      const socket = tls.connect({
        host: this.TELEGRAM_HOST,
        port: this.TELEGRAM_PORT,
        servername: this.TELEGRAM_HOST
      }, () => {
        const cert = socket.getPeerCertificate();

        if (!cert || !cert.raw) {
          reject(new Error('Failed to get certificate from Telegram API'));
          return;
        }

        const fingerprint = this.extractCertificateFingerprint(cert);

        const certInfo: CertificateInfo = {
          fingerprint,
          subject: cert.subject?.CN || 'Unknown',
          issuer: cert.issuer?.CN || 'Unknown',
          validFrom: new Date(cert.valid_from),
          validTo: new Date(cert.valid_to)
        };

        socket.end();
        resolve(certInfo);
      });

      socket.on('error', (error: Error) => {
        reject(error);
      });
    });
  }

  /**
   * Verify certificate against pinned fingerprint
   */
  verifyCertificate(cert: any): Error | undefined {
    try {
      const fingerprint = this.extractCertificateFingerprint(cert);

      console.log(`🔍 Certificate fingerprint: ${fingerprint}`);
      console.log(`🔐 Expected fingerprint: ${this.PINNED_FINGERPRINT}`);
      console.log(`📜 Certificate subject: ${cert.subject?.CN || 'Unknown'}`);
      console.log(`🏛️  Certificate issuer: ${cert.issuer?.CN || 'Unknown'}`);

      if (fingerprint !== this.PINNED_FINGERPRINT) {
        console.error('❌ Certificate fingerprint mismatch!');
        console.error(`Expected: ${this.PINNED_FINGERPRINT}`);
        console.error(`Received: ${fingerprint}`);
        console.error('🔍 Certificate details:');
        console.error(`   Subject: ${cert.subject?.CN || 'Unknown'}`);
        console.error(`   Issuer: ${cert.issuer?.CN || 'Unknown'}`);
        console.error(`   Valid From: ${cert.valid_from || 'Unknown'}`);
        console.error(`   Valid To: ${cert.valid_to || 'Unknown'}`);
        return new Error('Certificate pinning failed: Fingerprint mismatch');
      }

      console.log('✅ Certificate fingerprint verified');
      return undefined;

    } catch (error) {
      console.error('❌ Error verifying certificate:', error);
      return new Error('Certificate pinning failed: Verification error');
    }
  }

  /**
   * Extract SHA-256 fingerprint from certificate
   */
  private extractCertificateFingerprint(cert: any): string {
    try {
      if (!cert.raw) {
        console.error('❌ No raw certificate data available');
        throw new Error('No raw certificate data');
      }

      const pemCert = `-----BEGIN CERTIFICATE-----\n${cert.raw.toString('base64')}\n-----END CERTIFICATE-----`;
      const hash = createHash('sha256').update(pemCert).digest('hex');

      const fingerprint = hash.match(/.{1,2}/g)?.join(':').toUpperCase() || '';

      console.log(`🔍 Raw certificate length: ${cert.raw.length} bytes`);
      console.log(`🔍 Calculated hash: ${hash}`);
      console.log(`🔍 Formatted fingerprint: ${fingerprint}`);

      return fingerprint;
    } catch (error) {
      console.error('❌ Error extracting certificate fingerprint:', error);
      throw error;
    }
  }

  /**
   * Get the current pinned fingerprint
   */
  getPinnedFingerprint(): string {
    return this.PINNED_FINGERPRINT;
  }

  /**
   * Update the pinned fingerprint (for certificate renewals)
   */
  updatePinnedFingerprint(newFingerprint: string): void {
    console.log(`🔄 Updating pinned fingerprint from ${this.PINNED_FINGERPRINT} to ${newFingerprint}`);
    // Note: In a real implementation, this would update a configuration file or database
    console.log('💡 In production, update the PINNED_FINGERPRINT constant in the code');
  }
} 