import fetch from 'node-fetch';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import * as tls from 'tls';
import * as https from 'https';
import { PollingConfig, PollRequest, PollResponse, PollingCycleProof, CertificateInfo } from './types';
import {
  storePollRequest,
  storePollResponse,
  startPollingSession,
  endPollingSession,
  getSessionStats
} from './database';

export class TelegramRecurringPoller {
  private readonly PINNED_FINGERPRINT = '50:96:83:D4:3A:4E:A3:44:D4:3F:14:E6:39:DD:6C:50:6E:86:14:6B:B3:3C:CF:69:86:1F:85:1F:42:C9:9D:8B';
  private lastUpdateId: number = 0;
  private isPolling: boolean = false;
  private sessionId: string = '';
  private readonly TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

  constructor() {
    console.log('🔐 Certificate pinning enabled with fingerprint:', this.PINNED_FINGERPRINT);
  }

  async startPolling(config: PollingConfig): Promise<void> {
    this.isPolling = true;
    this.sessionId = uuidv4();

    const botTokenHash = this.hashBotToken(config.botToken);
    startPollingSession(this.sessionId, botTokenHash);

    console.log(`📋 Polling session started: ${this.sessionId}`);
    console.log(`📡 Polling every ${config.intervalMs}ms`);
    console.log(`⏱️  Long polling timeout: ${config.timeout}s`);
    console.log(`📨 Max messages per poll: ${config.limit}`);

    while (this.isPolling) {
      try {
        const proof = await this.pollOnce(config);

        if (proof.messagesReceived > 0) {
          console.log(`📨 [${proof.requestId}] Received ${proof.messagesReceived} messages`);
          console.log(`🔒 Certificate verified: ${proof.pollResponse.certVerified ? '✅' : '❌'}`);
          console.log(`🔗 Next offset: ${proof.pollResponse.nextOffset}`);
        } else {
          console.log(`⏱️  [${proof.requestId}] No new messages (offset: ${proof.pollRequest.offset})`);
          console.log(`🔒 Certificate verified: ${proof.pollResponse.certVerified ? '✅' : '❌'}`);
          console.log(`💾 Database storage: Skipped (no messages)`);
        }

      } catch (error) {
        console.error(`❌ Polling failed:`, error);

        if (error instanceof Error && error.message.includes('Certificate pinning failed')) {
          console.error('🚨 SECURITY ALERT: Certificate verification failed!');
          console.error('🛑 Stopping polling due to security breach');
          this.isPolling = false;
          break;
        }
      }

      // Wait for the configured interval before next poll
      await new Promise(resolve => setTimeout(resolve, config.intervalMs));
    }

    endPollingSession(this.sessionId);
    console.log('🛑 Polling session ended');
  }

  async stopPolling(): Promise<void> {
    this.isPolling = false;
    console.log('🛑 Polling stop requested');
  }

  private async pollOnce(config: PollingConfig): Promise<PollingCycleProof> {
    const requestId = uuidv4();
    const timestamp = Date.now();
    const endpoint = `${this.TELEGRAM_API_BASE}${config.botToken}/getUpdates`;

    // Create poll request with sanitized endpoint (no token)
    const sanitizedEndpoint = `${this.TELEGRAM_API_BASE}<BOT_TOKEN>/getUpdates`;
    const pollRequest: PollRequest = {
      requestId,
      timestamp,
      endpoint: sanitizedEndpoint,
      offset: this.lastUpdateId + 1,
      limit: config.limit,
      timeout: config.timeout
    };

    // Store request in database (with sanitized endpoint)
    storePollRequest(pollRequest);

    console.log(`📤 [${requestId}] Polling with offset: ${pollRequest.offset}`);

    // Build URL with parameters (using real endpoint for API call)
    const url = new URL(endpoint);
    url.searchParams.set('offset', pollRequest.offset.toString());
    url.searchParams.set('limit', pollRequest.limit.toString());
    url.searchParams.set('timeout', pollRequest.timeout.toString());

    // Create custom HTTPS agent for certificate pinning
    const agent = new https.Agent({
      rejectUnauthorized: true,
      checkServerIdentity: (hostname: string, cert: any) => {
        return this.verifyCertificate(cert);
      }
    });

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        agent,
        headers: {
          'User-Agent': 'TelegramProofPOC/1.0',
          'Accept': 'application/json'
        }
      });

      const responseTimestamp = Date.now();
      const responseData = await response.json() as any;

      if (!response.ok) {
        throw new Error(`Telegram API error: ${response.status} ${response.statusText}`);
      }

      const updates = responseData.result || [];
      const updateCount = updates.length;
      const responseHash = this.generateResponseHash(updates);
      const certVerified = true; // If we get here, certificate was verified
      const certFingerprint = this.PINNED_FINGERPRINT;

      // Calculate next offset
      const nextOffset = this.calculateNextOffset(updates);

      // Update internal offset
      this.updateOffset(updates);

      // Create poll response
      const pollResponse: PollResponse = {
        requestId,
        responseTimestamp,
        statusCode: response.status,
        updates,
        updateCount,
        responseHash,
        certVerified,
        certFingerprint,
        nextOffset
      };

      // Only store response in database if there are messages
      if (updateCount > 0) {
        storePollResponse(pollResponse);
        console.log(`💾 Stored response with ${updateCount} messages in database`);
      } else {
        console.log(`⏭️  Skipping database storage for empty response`);
      }

      // Create proof
      const proof: PollingCycleProof = {
        requestId,
        pollRequest,
        pollResponse,
        messagesReceived: updateCount
      };

      return proof;

    } catch (error) {
      // Handle certificate pinning failures
      if (error instanceof Error && error.message.includes('Hostname/IP does not match certificate')) {
        throw new Error('Certificate pinning failed: Hostname mismatch');
      }

      if (error instanceof Error && error.message.includes('unable to verify the first certificate')) {
        throw new Error('Certificate pinning failed: Certificate verification failed');
      }

      throw error;
    }
  }

  private verifyCertificate(cert: any): Error | undefined {
    try {
      // Extract certificate fingerprint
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

  private extractCertificateFingerprint(cert: any): string {
    try {
      // Ensure we have the raw certificate data
      if (!cert.raw) {
        console.error('❌ No raw certificate data available');
        throw new Error('No raw certificate data');
      }

      // Convert certificate to PEM format and calculate SHA-256 fingerprint
      const pemCert = `-----BEGIN CERTIFICATE-----\n${cert.raw.toString('base64')}\n-----END CERTIFICATE-----`;
      const hash = createHash('sha256').update(pemCert).digest('hex');

      // Convert to colon-separated format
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

  private generateResponseHash(updates: any[]): string {
    const responseString = JSON.stringify(updates, Object.keys(updates[0] || {}).sort());
    return createHash('sha256').update(responseString).digest('hex');
  }

  private calculateNextOffset(updates: any[]): number {
    if (updates.length === 0) {
      return this.lastUpdateId;
    }

    // Find the highest update_id and add 1
    const maxUpdateId = Math.max(...updates.map(update => update.update_id));
    return maxUpdateId + 1;
  }

  private updateOffset(updates: any[]): void {
    if (updates.length > 0) {
      const maxUpdateId = Math.max(...updates.map(update => update.update_id));
      this.lastUpdateId = maxUpdateId;
    }
  }

  private hashBotToken(botToken: string): string {
    return createHash('sha256').update(botToken).digest('hex');
  }

  async getSessionStats(): Promise<any> {
    if (!this.sessionId) {
      throw new Error('No active session');
    }

    return await getSessionStats(this.sessionId);
  }

  getSessionId(): string {
    return this.sessionId;
  }

  isCurrentlyPolling(): boolean {
    return this.isPolling;
  }
}

// Utility function to download and extract Telegram certificate
export async function downloadTelegramCertificate(): Promise<CertificateInfo> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: 'api.telegram.org',
      port: 443,
      servername: 'api.telegram.org'
    }, () => {
      const cert = socket.getPeerCertificate();

      if (!cert || !cert.raw) {
        reject(new Error('Failed to get certificate from Telegram API'));
        return;
      }

      const fingerprint = createHash('sha256')
        .update(cert.raw)
        .digest('hex')
        .match(/.{1,2}/g)
        ?.join(':')
        .toUpperCase() || '';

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