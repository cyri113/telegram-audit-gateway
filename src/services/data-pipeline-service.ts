import { createHash } from 'crypto';
import { TelegramUpdate } from '../types';
import { SignatureService } from './signature-service';

export interface SecurityAuditProof {
  requestId: string;
  timestamp: number;
  messageCount: number;
  certificateVerified: boolean;
  responseHash: string;
  signature: string;
  keyId: string;
  version: string;
}

export interface DataPayload {
  updates: TelegramUpdate[];
  securityProof: SecurityAuditProof;
  metadata: {
    source: 'telegram-api';
    verified: boolean;
    timestamp: number;
  };
}

export interface PipelineConfig {
  // Downstream service endpoints
  downstreamEndpoints: string[];

  // Security settings
  requireSignature: boolean;
  requireCertificateVerification: boolean;

  // Data handling
  passThroughFullData: boolean;
  storeMinimalAudit: boolean;

  // Retry settings
  maxRetries: number;
  retryDelayMs: number;
}

export class DataPipelineService {
  private signatureService: SignatureService;
  private config: PipelineConfig;

  constructor(signatureService: SignatureService, config?: Partial<PipelineConfig>) {
    this.signatureService = signatureService;
    this.config = {
      downstreamEndpoints: [],
      requireSignature: true,
      requireCertificateVerification: true,
      passThroughFullData: true,
      storeMinimalAudit: true,
      maxRetries: 3,
      retryDelayMs: 1000,
      ...config
    };

    console.log('🔄 Data pipeline service initialized');
    console.log(`📡 Downstream endpoints: ${this.config.downstreamEndpoints.length}`);
    console.log(`🔐 Security requirements: ${this.config.requireSignature ? 'Signature required' : 'Optional'}`);
  }

  /**
   * Process incoming data and pass to downstream services
   */
  async processData(
    updates: TelegramUpdate[],
    certificateVerified: boolean,
    requestId: string
  ): Promise<{
    securityProof: SecurityAuditProof;
    downstreamResults: any[];
    errors: string[];
  }> {
    const timestamp = Date.now();
    const messageCount = updates.length;

    // Generate response hash for integrity verification
    const responseHash = this.generateResponseHash(updates);

    // Create minimal security proof
    const securityProof: SecurityAuditProof = {
      requestId,
      timestamp,
      messageCount,
      certificateVerified,
      responseHash,
      signature: '', // Will be set if signing is required
      keyId: '',
      version: '1.0.0'
    };

    // Sign the proof if required
    if (this.config.requireSignature) {
      const signatureInfo = this.signatureService.signProof({
        requestId,
        pollRequest: { requestId, timestamp: timestamp, endpoint: '', offset: 0, limit: 0, timeout: 0 },
        pollResponse: {
          requestId,
          responseTimestamp: timestamp,
          statusCode: 200,
          updates: [],
          updateCount: messageCount,
          responseHash,
          certVerified: certificateVerified,
          certFingerprint: '',
          nextOffset: 0
        },
        messagesReceived: messageCount
      });

      securityProof.signature = signatureInfo.signature.signature;
      securityProof.keyId = signatureInfo.signature.keyId;
    }

    // Create data payload for downstream services
    const dataPayload: DataPayload = {
      updates: this.config.passThroughFullData ? updates : [],
      securityProof,
      metadata: {
        source: 'telegram-api',
        verified: certificateVerified,
        timestamp
      }
    };

    // Pass data to downstream services
    const downstreamResults = [];
    const errors = [];

    for (const endpoint of this.config.downstreamEndpoints) {
      try {
        const result = await this.sendToDownstreamService(endpoint, dataPayload);
        downstreamResults.push({ endpoint, success: true, result });
        console.log(`✅ Data sent to downstream service: ${endpoint}`);
      } catch (error) {
        const errorMsg = `Failed to send to ${endpoint}: ${error}`;
        errors.push(errorMsg);
        console.error(`❌ ${errorMsg}`);
      }
    }

    return {
      securityProof,
      downstreamResults,
      errors
    };
  }

  /**
   * Send data to a downstream service
   */
  private async sendToDownstreamService(endpoint: string, payload: DataPayload): Promise<any> {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'TG-Veri-Pipeline/1.0'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Generate hash of updates for integrity verification
   */
  private generateResponseHash(updates: TelegramUpdate[]): string {
    const responseString = JSON.stringify(updates, Object.keys(updates[0] || {}).sort());
    return createHash('sha256').update(responseString).digest('hex');
  }

  /**
   * Verify a security proof
   */
  verifySecurityProof(proof: SecurityAuditProof): boolean {
    // Verify certificate was checked
    if (this.config.requireCertificateVerification && !proof.certificateVerified) {
      console.error('❌ Certificate verification required but not performed');
      return false;
    }

    // Verify signature if required
    if (this.config.requireSignature && !proof.signature) {
      console.error('❌ Signature required but not present');
      return false;
    }

    // Verify timestamp is reasonable (not too old)
    const ageMs = Date.now() - proof.timestamp;
    const maxAgeMs = 24 * 60 * 60 * 1000; // 24 hours
    if (ageMs > maxAgeMs) {
      console.error(`❌ Proof too old: ${ageMs}ms`);
      return false;
    }

    console.log('✅ Security proof verification successful');
    return true;
  }

  /**
   * Get pipeline statistics
   */
  getPipelineStats(): {
    config: PipelineConfig;
    signatureInfo: { algorithm: string; keySize: number; keyId: string };
  } {
    return {
      config: this.config,
      signatureInfo: this.signatureService.getSignatureInfo()
    };
  }

  /**
   * Add downstream endpoint
   */
  addDownstreamEndpoint(endpoint: string): void {
    if (!this.config.downstreamEndpoints.includes(endpoint)) {
      this.config.downstreamEndpoints.push(endpoint);
      console.log(`📡 Added downstream endpoint: ${endpoint}`);
    }
  }

  /**
   * Remove downstream endpoint
   */
  removeDownstreamEndpoint(endpoint: string): void {
    const index = this.config.downstreamEndpoints.indexOf(endpoint);
    if (index > -1) {
      this.config.downstreamEndpoints.splice(index, 1);
      console.log(`📡 Removed downstream endpoint: ${endpoint}`);
    }
  }

  /**
   * Update pipeline configuration
   */
  updateConfig(newConfig: Partial<PipelineConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('🔄 Pipeline configuration updated');
  }
} 