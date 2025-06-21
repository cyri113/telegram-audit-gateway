import { PollingConfig } from '../types';
import { CertificateService } from './certificate-service';
import { TelegramApiService } from './telegram-api-service';
import { ProofService } from './proof-service';
import { SignatureService, SignedProof } from './signature-service';
import { DataPipelineService } from './data-pipeline-service';
import { MinimalAuditService } from './minimal-audit-service';

export class PollingService {
  private isPolling: boolean = false;
  private sessionId: string = '';
  private certificateService: CertificateService;
  private telegramApiService: TelegramApiService;
  private proofService: ProofService;
  private signatureService: SignatureService;
  private pipelineService: DataPipelineService;
  private auditService: MinimalAuditService;

  constructor(
    certificateService: CertificateService,
    telegramApiService: TelegramApiService,
    proofService: ProofService,
    signatureService: SignatureService,
    pipelineService: DataPipelineService,
    auditService: MinimalAuditService
  ) {
    this.certificateService = certificateService;
    this.telegramApiService = telegramApiService;
    this.proofService = proofService;
    this.signatureService = signatureService;
    this.pipelineService = pipelineService;
    this.auditService = auditService;
    console.log('🔄 Polling service initialized with audit-only architecture');
  }

  /**
   * Start recurring polling with the given configuration
   */
  async startPolling(config: PollingConfig): Promise<void> {
    this.isPolling = true;
    this.sessionId = this.proofService.generateRequestId();

    const botTokenHash = this.hashBotToken(config.botToken);
    this.auditService.startAuditSession(this.sessionId, botTokenHash);

    console.log(`📋 Polling session started: ${this.sessionId}`);
    console.log(`📡 Polling every ${config.intervalMs}ms`);
    console.log(`⏱️  Long polling timeout: ${config.timeout}s`);
    console.log(`📨 Max messages per poll: ${config.limit}`);
    console.log(`🔏 Digital signatures: Enabled`);
    console.log(`🔄 Pipeline architecture: Enabled`);
    console.log(`📊 Audit-only storage: Enabled`);

    while (this.isPolling) {
      try {
        const result = await this.performSinglePoll(config);

        if (result.messagesReceived > 0) {
          console.log(`📨 [${result.requestId}] Received ${result.messagesReceived} messages`);
          console.log(`🔒 Certificate verified: ${result.certificateVerified ? '✅' : '❌'}`);
          console.log(`🔄 Pipeline processing: ${result.pipelineSuccess ? '✅' : '❌'}`);
          console.log(`📊 Audit stored: ${result.auditStored ? '✅' : '❌'}`);

          if (result.downstreamResults.length > 0) {
            console.log(`📡 Downstream services: ${result.downstreamResults.length} successful`);
          }

          if (result.errors.length > 0) {
            console.log(`⚠️  Pipeline errors: ${result.errors.length}`);
          }
        } else {
          console.log(`⏱️  [${result.requestId}] No new messages (offset: ${result.offset})`);
          console.log(`🔒 Certificate verified: ${result.certificateVerified ? '✅' : '❌'}`);
          console.log(`💾 Database storage: Skipped (no messages)`);
          console.log(`🔄 Pipeline processing: Skipped (no messages)`);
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

    this.auditService.endAuditSession(this.sessionId);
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
   * Perform a single polling cycle with pipeline processing
   */
  private async performSinglePoll(config: PollingConfig): Promise<{
    requestId: string;
    offset: number;
    messagesReceived: number;
    certificateVerified: boolean;
    pipelineSuccess: boolean;
    auditStored: boolean;
    downstreamResults: any[];
    errors: string[];
  }> {
    const requestId = this.proofService.generateRequestId();
    const timestamp = Date.now();
    const currentOffset = this.proofService.getCurrentOffset() + 1;
    const sanitizedEndpoint = this.telegramApiService.getSanitizedEndpoint();

    console.log(`📤 [${requestId}] Polling with offset: ${currentOffset}`);

    // Make API call
    const apiResponse = await this.telegramApiService.pollUpdates(config, currentOffset);

    // Update internal offset
    this.proofService.updateOffset(apiResponse.updates);

    // Process through pipeline if there are messages
    let pipelineSuccess = false;
    let auditStored = false;
    let downstreamResults: any[] = [];
    let errors: string[] = [];

    if (apiResponse.updateCount > 0) {
      try {
        // Process data through pipeline
        const pipelineResult = await this.pipelineService.processData(
          apiResponse.updates,
          apiResponse.certVerified,
          requestId
        );

        pipelineSuccess = true;
        downstreamResults = pipelineResult.downstreamResults;
        errors = pipelineResult.errors;

        // Store audit record
        await this.auditService.storeAuditRecord(
          pipelineResult.securityProof,
          downstreamResults,
          errors
        );

        auditStored = true;

        console.log(`🔄 Pipeline processed ${apiResponse.updateCount} messages`);
        console.log(`📡 Sent to ${downstreamResults.length} downstream services`);

      } catch (pipelineError) {
        console.error('❌ Pipeline processing failed:', pipelineError);
        errors.push(`Pipeline error: ${pipelineError}`);
      }
    }

    return {
      requestId,
      offset: currentOffset,
      messagesReceived: apiResponse.updateCount,
      certificateVerified: apiResponse.certVerified,
      pipelineSuccess,
      auditStored,
      downstreamResults,
      errors
    };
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

    const auditStats = await this.auditService.getAuditStats();
    const pipelineStats = this.pipelineService.getPipelineStats();
    const sessionStats = await this.auditService.getSessionStats(this.sessionId);

    return {
      session: sessionStats,
      audit: auditStats,
      pipeline: pipelineStats
    };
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

  /**
   * Get recent audit records
   */
  async getRecentAuditRecords(limit: number = 10): Promise<any[]> {
    return await this.auditService.getRecentAuditRecords(limit);
  }

  /**
   * Export audit record
   */
  async exportAuditRecord(requestId: string): Promise<string> {
    return await this.auditService.exportAuditRecord(requestId);
  }

  /**
   * Add downstream endpoint
   */
  addDownstreamEndpoint(endpoint: string): void {
    this.pipelineService.addDownstreamEndpoint(endpoint);
  }

  /**
   * Remove downstream endpoint
   */
  removeDownstreamEndpoint(endpoint: string): void {
    this.pipelineService.removeDownstreamEndpoint(endpoint);
  }
} 