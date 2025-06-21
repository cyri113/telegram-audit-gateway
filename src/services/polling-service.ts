import { PollingConfig, PollingCycleProof } from '../types';
import { CertificateService } from './certificate-service';
import { TelegramApiService } from './telegram-api-service';
import { ProofService } from './proof-service';
import { DatabaseService } from './database-service';
import { SignatureService, SignedProof } from './signature-service';

export class PollingService {
  private isPolling: boolean = false;
  private sessionId: string = '';
  private certificateService: CertificateService;
  private telegramApiService: TelegramApiService;
  private proofService: ProofService;
  private databaseService: DatabaseService;
  private signatureService: SignatureService;

  constructor(
    certificateService: CertificateService,
    telegramApiService: TelegramApiService,
    proofService: ProofService,
    databaseService: DatabaseService,
    signatureService: SignatureService
  ) {
    this.certificateService = certificateService;
    this.telegramApiService = telegramApiService;
    this.proofService = proofService;
    this.databaseService = databaseService;
    this.signatureService = signatureService;
    console.log('🔄 Polling service initialized');
  }

  /**
   * Start recurring polling with the given configuration
   */
  async startPolling(config: PollingConfig): Promise<void> {
    this.isPolling = true;
    this.sessionId = this.proofService.generateRequestId();

    const botTokenHash = this.hashBotToken(config.botToken);
    this.databaseService.startPollingSession(this.sessionId, botTokenHash);

    console.log(`📋 Polling session started: ${this.sessionId}`);
    console.log(`📡 Polling every ${config.intervalMs}ms`);
    console.log(`⏱️  Long polling timeout: ${config.timeout}s`);
    console.log(`📨 Max messages per poll: ${config.limit}`);
    console.log(`🔏 Digital signatures: Enabled`);

    while (this.isPolling) {
      try {
        const proof = await this.performSinglePoll(config);

        if (proof.messagesReceived > 0) {
          console.log(`📨 [${proof.requestId}] Received ${proof.messagesReceived} messages`);
          console.log(`🔒 Certificate verified: ${proof.pollResponse.certVerified ? '✅' : '❌'}`);
          console.log(`🔗 Next offset: ${proof.pollResponse.nextOffset}`);

          // Sign the proof when messages are received
          const signedProof = this.signatureService.signProof(proof);
          this.databaseService.storeSignedProof(signedProof);
          console.log(`🔏 Proof digitally signed with key ID: ${signedProof.signature.keyId}`);
        } else {
          console.log(`⏱️  [${proof.requestId}] No new messages (offset: ${proof.pollRequest.offset})`);
          console.log(`🔒 Certificate verified: ${proof.pollResponse.certVerified ? '✅' : '❌'}`);
          console.log(`💾 Database storage: Skipped (no messages)`);
          console.log(`🔏 Digital signature: Skipped (no messages)`);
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

    this.databaseService.endPollingSession(this.sessionId);
    console.log('🛑 Polling session ended');
  }

  /**
   * Stop the polling process
   */
  async stopPolling(): Promise<void> {
    this.isPolling = false;
    console.log('🛑 Polling stop requested');
  }

  /**
   * Perform a single polling cycle
   */
  private async performSinglePoll(config: PollingConfig): Promise<PollingCycleProof> {
    const requestId = this.proofService.generateRequestId();
    const timestamp = Date.now();
    const currentOffset = this.proofService.getCurrentOffset() + 1;
    const sanitizedEndpoint = this.telegramApiService.getSanitizedEndpoint();

    // Create poll request
    const pollRequest = this.proofService.createPollRequest(
      requestId,
      timestamp,
      sanitizedEndpoint,
      currentOffset,
      config.limit,
      config.timeout
    );

    // Store request in database
    this.databaseService.storePollRequest(pollRequest);

    console.log(`📤 [${requestId}] Polling with offset: ${currentOffset}`);

    // Make API call
    const apiResponse = await this.telegramApiService.pollUpdates(config, currentOffset);

    // Complete the response with calculated values
    const responseHash = this.proofService.generateResponseHash(apiResponse.updates);
    const nextOffset = this.proofService.calculateNextOffset(apiResponse.updates);

    const pollResponse = {
      ...apiResponse,
      requestId,
      responseHash,
      nextOffset
    };

    // Update internal offset
    this.proofService.updateOffset(apiResponse.updates);

    // Only store response in database if there are messages
    if (apiResponse.updateCount > 0) {
      this.databaseService.storePollResponse(pollResponse);
      console.log(`💾 Stored response with ${apiResponse.updateCount} messages in database`);
    } else {
      console.log(`⏭️  Skipping database storage for empty response`);
    }

    // Create and validate proof
    const proof = this.proofService.createPollingCycleProof(pollRequest, pollResponse);

    if (!this.proofService.validateProof(proof)) {
      throw new Error('Proof validation failed');
    }

    return proof;
  }

  /**
   * Hash bot token for storage
   */
  private hashBotToken(botToken: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(botToken).digest('hex');
  }

  /**
   * Get current session ID
   */
  getSessionId(): string {
    return this.sessionId;
  }

  /**
   * Check if currently polling
   */
  isCurrentlyPolling(): boolean {
    return this.isPolling;
  }

  /**
   * Get polling statistics
   */
  async getPollingStats(): Promise<any> {
    if (!this.sessionId) {
      throw new Error('No active session');
    }

    return await this.databaseService.getSessionStats(this.sessionId);
  }

  /**
   * Get signature service information
   */
  getSignatureInfo(): { algorithm: string; keySize: number; keyId: string } {
    return this.signatureService.getSignatureInfo();
  }

  /**
   * Verify a signed proof
   */
  verifySignedProof(signedProof: SignedProof): boolean {
    return this.signatureService.verifySignedProof(signedProof);
  }
} 