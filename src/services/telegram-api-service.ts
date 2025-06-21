import fetch from 'node-fetch';
import * as https from 'https';
import { CertificateService } from './certificate-service';
import { PollingConfig, PollRequest, PollResponse } from '../types';

export class TelegramApiService {
  private readonly TELEGRAM_API_BASE = 'https://api.telegram.org/bot';
  private certificateService: CertificateService;

  constructor(certificateService: CertificateService) {
    this.certificateService = certificateService;
    console.log('📡 Telegram API service initialized');
  }

  /**
   * Make a single polling request to Telegram API with certificate pinning
   */
  async pollUpdates(config: PollingConfig, offset: number): Promise<PollResponse> {
    const endpoint = `${this.TELEGRAM_API_BASE}${config.botToken}/getUpdates`;

    // Build URL with parameters
    const url = new URL(endpoint);
    url.searchParams.set('offset', offset.toString());
    url.searchParams.set('limit', config.limit.toString());
    url.searchParams.set('timeout', config.timeout.toString());

    // Create custom HTTPS agent for certificate pinning
    const agent = new https.Agent({
      rejectUnauthorized: true,
      checkServerIdentity: (hostname: string, cert: any) => {
        return this.certificateService.verifyCertificate(cert);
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

      return {
        requestId: '', // Will be set by the caller
        responseTimestamp,
        statusCode: response.status,
        updates,
        updateCount,
        responseHash: '', // Will be calculated by the caller
        certVerified: true, // If we get here, certificate was verified
        certFingerprint: this.certificateService.getPinnedFingerprint(),
        nextOffset: 0 // Will be calculated by the caller
      };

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

  /**
   * Test the API connection and certificate
   */
  async testConnection(botToken: string): Promise<boolean> {
    try {
      const config: PollingConfig = {
        botToken,
        intervalMs: 1000,
        timeout: 1,
        limit: 1
      };

      await this.pollUpdates(config, 0);
      console.log('✅ Telegram API connection test successful');
      return true;
    } catch (error) {
      console.error('❌ Telegram API connection test failed:', error);
      return false;
    }
  }

  /**
   * Get sanitized endpoint URL (without bot token)
   */
  getSanitizedEndpoint(): string {
    return `${this.TELEGRAM_API_BASE}<BOT_TOKEN>/getUpdates`;
  }
} 