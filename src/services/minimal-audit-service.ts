import sqlite3 from 'sqlite3';
import { Database } from 'sqlite3';
import { SecurityAuditProof, DataPayload } from './data-pipeline-service';

export interface AuditRecord {
  id: string;
  requestId: string;
  timestamp: number;
  messageCount: number;
  certificateVerified: boolean;
  responseHash: string;
  signature: string;
  keyId: string;
  downstreamEndpoints: string;
  downstreamSuccess: boolean;
  errors: string;
  version: string;
}

export interface AuditStats {
  totalRecords: number;
  verifiedRecords: number;
  failedRecords: number;
  totalMessages: number;
  averageMessagesPerRecord: number;
  lastActivity: number;
}

export class MinimalAuditService {
  private db: Database;

  constructor() {
    this.db = new sqlite3.Database('./audit_database.sqlite');
    this.initializeTables();
    console.log('📊 Minimal audit service initialized');
  }

  /**
   * Initialize audit tables
   */
  private initializeTables(): void {
    this.db.serialize(() => {
      // Audit records table - stores only security proofs
      this.db.run(`
        CREATE TABLE IF NOT EXISTS audit_records (
          id TEXT PRIMARY KEY,
          request_id TEXT UNIQUE,
          timestamp INTEGER,
          message_count INTEGER,
          certificate_verified BOOLEAN,
          response_hash TEXT,
          signature TEXT,
          key_id TEXT,
          downstream_endpoints TEXT,
          downstream_success BOOLEAN,
          errors TEXT,
          version TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now'))
        )
      `);

      // Audit sessions table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS audit_sessions (
          session_id TEXT PRIMARY KEY,
          start_timestamp INTEGER,
          end_timestamp INTEGER,
          total_requests INTEGER,
          total_messages INTEGER,
          total_verified INTEGER,
          total_failed INTEGER
        )
      `);

      // Audit statistics table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS audit_stats (
          id INTEGER PRIMARY KEY,
          stat_name TEXT UNIQUE,
          stat_value TEXT,
          updated_at INTEGER
        )
      `);
    });
  }

  /**
   * Start a new audit session
   */
  startAuditSession(sessionId: string, botTokenHash: string): void {
    const timestamp = Date.now();

    this.db.run(
      'INSERT INTO audit_sessions (session_id, start_timestamp, total_requests, total_messages, total_verified, total_failed) VALUES (?, ?, ?, ?, ?, ?)',
      [sessionId, timestamp, 0, 0, 0, 0],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error starting audit session:', err);
        } else {
          console.log(`📋 Audit session started: ${sessionId}`);
        }
      }
    );
  }

  /**
   * End an audit session
   */
  endAuditSession(sessionId: string): void {
    const timestamp = Date.now();

    this.db.run(
      'UPDATE audit_sessions SET end_timestamp = ? WHERE session_id = ?',
      [timestamp, sessionId],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error ending audit session:', err);
        } else {
          console.log(`📋 Audit session ended: ${sessionId}`);
        }
      }
    );
  }

  /**
   * Get session statistics
   */
  async getSessionStats(sessionId: string): Promise<any> {
    return new Promise((resolve, reject) => {
      this.db.get(
        'SELECT * FROM audit_sessions WHERE session_id = ?',
        [sessionId],
        (err: Error | null, row: any) => {
          if (err) {
            reject(err);
            return;
          }

          if (!row) {
            resolve(null);
            return;
          }

          const session = {
            sessionId: row.session_id,
            startTimestamp: row.start_timestamp,
            endTimestamp: row.end_timestamp,
            totalRequests: row.total_requests,
            totalMessages: row.total_messages,
            totalVerified: row.total_verified,
            totalFailed: row.total_failed
          };

          resolve(session);
        }
      );
    });
  }

  /**
   * Update session statistics when new audit record is stored
   */
  private updateSessionStats(requestId: string, messageCount: number, certificateVerified: boolean): void {
    this.db.run(
      'UPDATE audit_sessions SET total_requests = total_requests + 1, total_messages = total_messages + ?, total_verified = total_verified + ?, total_failed = total_failed + ? WHERE session_id = (SELECT session_id FROM audit_sessions WHERE end_timestamp IS NULL ORDER BY start_timestamp DESC LIMIT 1)',
      [messageCount, certificateVerified ? 1 : 0, certificateVerified ? 0 : 1],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error updating session stats:', err);
        }
      }
    );
  }

  /**
   * Store a security audit record
   */
  async storeAuditRecord(
    securityProof: SecurityAuditProof,
    downstreamResults: any[],
    errors: string[]
  ): Promise<void> {
    const id = this.generateAuditId();
    const downstreamEndpoints = downstreamResults.map(r => r.endpoint).join(',');
    const downstreamSuccess = errors.length === 0;
    const errorsJson = JSON.stringify(errors);

    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT INTO audit_records (
          id, request_id, timestamp, message_count, certificate_verified,
          response_hash, signature, key_id, downstream_endpoints,
          downstream_success, errors, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          securityProof.requestId,
          securityProof.timestamp,
          securityProof.messageCount,
          securityProof.certificateVerified ? 1 : 0,
          securityProof.responseHash,
          securityProof.signature,
          securityProof.keyId,
          downstreamEndpoints,
          downstreamSuccess ? 1 : 0,
          errorsJson,
          securityProof.version
        ],
        (err: Error | null) => {
          if (err) {
            console.error('❌ Error storing audit record:', err);
            reject(err);
          } else {
            console.log(`📊 Audit record stored: ${id} (${securityProof.messageCount} messages)`);
            this.updateAuditStats();
            this.updateSessionStats(securityProof.requestId, securityProof.messageCount, securityProof.certificateVerified);
            resolve();
          }
        }
      );
    });
  }

  /**
   * Get audit record by request ID
   */
  async getAuditRecord(requestId: string): Promise<AuditRecord | null> {
    return new Promise((resolve, reject) => {
      this.db.get(
        'SELECT * FROM audit_records WHERE request_id = ?',
        [requestId],
        (err: Error | null, row: any) => {
          if (err) {
            reject(err);
            return;
          }

          if (!row) {
            resolve(null);
            return;
          }

          const record: AuditRecord = {
            id: row.id,
            requestId: row.request_id,
            timestamp: row.timestamp,
            messageCount: row.message_count,
            certificateVerified: Boolean(row.certificate_verified),
            responseHash: row.response_hash,
            signature: row.signature,
            keyId: row.key_id,
            downstreamEndpoints: row.downstream_endpoints,
            downstreamSuccess: Boolean(row.downstream_success),
            errors: row.errors,
            version: row.version
          };

          resolve(record);
        }
      );
    });
  }

  /**
   * Get audit statistics
   */
  async getAuditStats(): Promise<AuditStats> {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT 
          COUNT(*) as total_records,
          SUM(CASE WHEN certificate_verified = 1 THEN 1 ELSE 0 END) as verified_records,
          SUM(CASE WHEN certificate_verified = 0 THEN 1 ELSE 0 END) as failed_records,
          SUM(message_count) as total_messages,
          MAX(timestamp) as last_activity
         FROM audit_records`,
        [],
        (err: Error | null, row: any) => {
          if (err) {
            reject(err);
            return;
          }

          const stats: AuditStats = {
            totalRecords: row.total_records || 0,
            verifiedRecords: row.verified_records || 0,
            failedRecords: row.failed_records || 0,
            totalMessages: row.total_messages || 0,
            averageMessagesPerRecord: row.total_records > 0 ? row.total_messages / row.total_records : 0,
            lastActivity: row.last_activity || 0
          };

          resolve(stats);
        }
      );
    });
  }

  /**
   * Get recent audit records
   */
  async getRecentAuditRecords(limit: number = 10): Promise<AuditRecord[]> {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT * FROM audit_records ORDER BY timestamp DESC LIMIT ?',
        [limit],
        (err: Error | null, rows: any[]) => {
          if (err) {
            reject(err);
            return;
          }

          const records: AuditRecord[] = rows.map(row => ({
            id: row.id,
            requestId: row.request_id,
            timestamp: row.timestamp,
            messageCount: row.message_count,
            certificateVerified: Boolean(row.certificate_verified),
            responseHash: row.response_hash,
            signature: row.signature,
            keyId: row.key_id,
            downstreamEndpoints: row.downstream_endpoints,
            downstreamSuccess: Boolean(row.downstream_success),
            errors: row.errors,
            version: row.version
          }));

          resolve(records);
        }
      );
    });
  }

  /**
   * Export audit record as JSON
   */
  async exportAuditRecord(requestId: string): Promise<string> {
    const record = await this.getAuditRecord(requestId);

    if (!record) {
      throw new Error(`No audit record found for request ID: ${requestId}`);
    }

    const exportData = {
      exportTimestamp: Date.now(),
      auditRecord: record,
      metadata: {
        version: '1.0.0',
        exportFormat: 'JSON',
        certificatePinning: true,
        digitallySigned: Boolean(record.signature),
        dataRetention: 'minimal-audit-only'
      }
    };

    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Clean up old audit records
   */
  async cleanupOldRecords(retentionDays: number): Promise<number> {
    const cutoffTime = Date.now() - (retentionDays * 24 * 60 * 60 * 1000);

    return new Promise((resolve, reject) => {
      this.db.run(
        'DELETE FROM audit_records WHERE timestamp < ?',
        [cutoffTime],
        function (err: Error | null) {
          if (err) {
            reject(err);
            return;
          }

          const deletedCount = this.changes;
          console.log(`🗑️  Cleaned up ${deletedCount} old audit records`);
          resolve(deletedCount);
        }
      );
    });
  }

  /**
   * Generate unique audit ID
   */
  private generateAuditId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return `audit_${timestamp}_${random}`;
  }

  /**
   * Update audit statistics
   */
  private async updateAuditStats(): Promise<void> {
    const stats = await this.getAuditStats();

    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT OR REPLACE INTO audit_stats (stat_name, stat_value, updated_at) VALUES 
         ('total_records', ?, ?),
         ('total_messages', ?, ?),
         ('last_updated', ?, ?)`,
        [
          stats.totalRecords.toString(),
          Date.now(),
          stats.totalMessages.toString(),
          Date.now(),
          new Date().toISOString(),
          Date.now()
        ],
        (err: Error | null) => {
          if (err) {
            console.error('❌ Error updating audit stats:', err);
            reject(err);
          } else {
            resolve();
          }
        }
      );
    });
  }

  /**
   * Close database connection
   */
  close(): void {
    this.db.close((err: Error | null) => {
      if (err) {
        console.error('❌ Error closing audit database:', err);
      } else {
        console.log('📊 Audit database connection closed');
      }
    });
  }
} 