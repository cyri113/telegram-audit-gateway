import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';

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
} 