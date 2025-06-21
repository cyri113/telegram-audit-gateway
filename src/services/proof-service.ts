import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import { PollRequest, PollResponse, PollingCycleProof } from '../types';

export class ProofService {
  private lastUpdateId: number = 0;

  constructor() {
    console.log('📄 Proof service initialized');
  }

  /**
   * Generate a unique request ID
   */
  generateRequestId(): string {
    return uuidv4();
  }

  /**
   * Create a poll request object
   */
  createPollRequest(
    requestId: string,
    timestamp: number,
    endpoint: string,
    offset: number,
    limit: number,
    timeout: number
  ): PollRequest {
    return {
      requestId,
      timestamp,
      endpoint,
      offset,
      limit,
      timeout
    };
  }

  /**
   * Calculate SHA-256 hash of updates
   */
  generateResponseHash(updates: any[]): string {
    const responseString = JSON.stringify(updates, Object.keys(updates[0] || {}).sort());
    return createHash('sha256').update(responseString).digest('hex');
  }

  /**
   * Calculate next offset based on received updates
   */
  calculateNextOffset(updates: any[]): number {
    if (updates.length === 0) {
      return this.lastUpdateId;
    }

    // Find the highest update_id and add 1
    const maxUpdateId = Math.max(...updates.map(update => update.update_id));
    return maxUpdateId + 1;
  }

  /**
   * Update internal offset tracking
   */
  updateOffset(updates: any[]): void {
    if (updates.length > 0) {
      const maxUpdateId = Math.max(...updates.map(update => update.update_id));
      this.lastUpdateId = maxUpdateId;
    }
  }

  /**
   * Get current offset
   */
  getCurrentOffset(): number {
    return this.lastUpdateId;
  }

  /**
   * Set offset (for resuming from a specific point)
   */
  setOffset(offset: number): void {
    this.lastUpdateId = offset;
    console.log(`🔄 Offset set to: ${offset}`);
  }

  /**
   * Create a complete polling cycle proof
   */
  createPollingCycleProof(
    pollRequest: PollRequest,
    pollResponse: PollResponse
  ): PollingCycleProof {
    return {
      requestId: pollRequest.requestId,
      pollRequest,
      pollResponse,
      messagesReceived: pollResponse.updateCount
    };
  }

  /**
   * Validate a polling cycle proof
   */
  validateProof(proof: PollingCycleProof): boolean {
    // Basic validation checks
    if (!proof.requestId || proof.requestId.length === 0) {
      console.error('❌ Invalid proof: missing request ID');
      return false;
    }

    if (!proof.pollRequest || !proof.pollResponse) {
      console.error('❌ Invalid proof: missing request or response data');
      return false;
    }

    if (proof.pollRequest.requestId !== proof.pollResponse.requestId) {
      console.error('❌ Invalid proof: request ID mismatch');
      return false;
    }

    if (proof.messagesReceived !== proof.pollResponse.updateCount) {
      console.error('❌ Invalid proof: message count mismatch');
      return false;
    }

    if (!proof.pollResponse.certVerified) {
      console.error('❌ Invalid proof: certificate not verified');
      return false;
    }

    console.log('✅ Proof validation successful');
    return true;
  }

  /**
   * Get proof statistics
   */
  getProofStats(proof: PollingCycleProof): any {
    return {
      requestId: proof.requestId,
      timestamp: proof.pollRequest.timestamp,
      responseTime: proof.pollResponse.responseTimestamp - proof.pollRequest.timestamp,
      messagesReceived: proof.messagesReceived,
      certificateVerified: proof.pollResponse.certVerified,
      offset: proof.pollRequest.offset,
      nextOffset: proof.pollResponse.nextOffset
    };
  }
} 