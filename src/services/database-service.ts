import sqlite3 from 'sqlite3';
import { Database } from 'sqlite3';
import { PollRequest, PollResponse, PollingCycleProof, PollingSession } from '../types';
import { SignedProof, SignatureInfo } from './signature-service';

export class DatabaseService {
  private db: Database;

  constructor() {
    this.db = new sqlite3.Database('./proof_database.sqlite');
    this.initializeTables();
    console.log('📊 Database service initialized');
  }

  /**
   * Initialize database tables
   */
  private initializeTables(): void {
    this.db.serialize(() => {
      // Polling requests table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS polling_requests (
          request_id TEXT PRIMARY KEY,
          timestamp INTEGER,
          endpoint TEXT,
          offset INTEGER,
          limit_count INTEGER,
          timeout INTEGER
        )
      `);

      // Polling responses table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS polling_responses (
          request_id TEXT,
          response_timestamp INTEGER,
          status_code INTEGER,
          update_count INTEGER,
          next_offset INTEGER,
          response_hash TEXT,
          cert_verified BOOLEAN,
          cert_fingerprint TEXT,
          full_updates TEXT,
          FOREIGN KEY(request_id) REFERENCES polling_requests(request_id)
        )
      `);

      // Polling sessions table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS polling_sessions (
          session_id TEXT PRIMARY KEY,
          start_timestamp INTEGER,
          end_timestamp INTEGER,
          total_polls INTEGER,
          total_messages_received INTEGER,
          bot_token_hash TEXT
        )
      `);

      // Signed proofs table
      this.db.run(`
        CREATE TABLE IF NOT EXISTS signed_proofs (
          request_id TEXT PRIMARY KEY,
          proof_data TEXT,
          signature TEXT,
          public_key TEXT,
          algorithm TEXT,
          signature_timestamp INTEGER,
          key_id TEXT,
          version TEXT,
          FOREIGN KEY(request_id) REFERENCES polling_requests(request_id)
        )
      `);
    });
  }

  /**
   * Start a new polling session
   */
  startPollingSession(sessionId: string, botTokenHash: string): void {
    const timestamp = Date.now();

    this.db.run(
      'INSERT INTO polling_sessions (session_id, start_timestamp, total_polls, total_messages_received, bot_token_hash) VALUES (?, ?, ?, ?, ?)',
      [sessionId, timestamp, 0, 0, botTokenHash],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error starting polling session:', err);
        } else {
          console.log(`📋 Polling session started: ${sessionId}`);
        }
      }
    );
  }

  /**
   * End a polling session
   */
  endPollingSession(sessionId: string): void {
    const timestamp = Date.now();

    this.db.run(
      'UPDATE polling_sessions SET end_timestamp = ? WHERE session_id = ?',
      [timestamp, sessionId],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error ending polling session:', err);
        } else {
          console.log(`📋 Polling session ended: ${sessionId}`);
        }
      }
    );
  }

  /**
   * Store a poll request
   */
  storePollRequest(request: PollRequest): void {
    this.db.run(
      'INSERT INTO polling_requests (request_id, timestamp, endpoint, offset, limit_count, timeout) VALUES (?, ?, ?, ?, ?, ?)',
      [request.requestId, request.timestamp, request.endpoint, request.offset, request.limit, request.timeout],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error storing poll request:', err);
        }
      }
    );
  }

  /**
   * Store a poll response
   */
  storePollResponse(response: PollResponse): void {
    this.db.run(
      'INSERT INTO polling_responses (request_id, response_timestamp, status_code, update_count, next_offset, response_hash, cert_verified, cert_fingerprint, full_updates) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        response.requestId,
        response.responseTimestamp,
        response.statusCode,
        response.updateCount,
        response.nextOffset,
        response.responseHash,
        response.certVerified ? 1 : 0,
        response.certFingerprint,
        JSON.stringify(response.updates)
      ],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error storing poll response:', err);
        }
      }
    );

    // Update session statistics
    this.updateSessionStats(response.requestId, response.updateCount);
  }

  /**
   * Store a signed proof
   */
  storeSignedProof(signedProof: SignedProof): void {
    this.db.run(
      'INSERT OR REPLACE INTO signed_proofs (request_id, proof_data, signature, public_key, algorithm, signature_timestamp, key_id, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        signedProof.proof.requestId,
        JSON.stringify(signedProof.proof),
        signedProof.signature.signature,
        signedProof.signature.publicKey,
        signedProof.signature.algorithm,
        signedProof.signature.timestamp,
        signedProof.signature.keyId,
        signedProof.version
      ],
      (err: Error | null) => {
        if (err) {
          console.error('❌ Error storing signed proof:', err);
        } else {
          console.log(`💾 Signed proof stored for request: ${signedProof.proof.requestId}`);
        }
      }
    );
  }

  /**
   * Get a signed proof by request ID
   */
  async getSignedProof(requestId: string): Promise<SignedProof | null> {
    return new Promise((resolve, reject) => {
      this.db.get(
        'SELECT * FROM signed_proofs WHERE request_id = ?',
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

          try {
            const proof: PollingCycleProof = JSON.parse(row.proof_data);
            const signatureInfo: SignatureInfo = {
              signature: row.signature,
              publicKey: row.public_key,
              algorithm: row.algorithm,
              timestamp: row.signature_timestamp,
              keyId: row.key_id
            };

            const signedProof: SignedProof = {
              proof,
              signature: signatureInfo,
              version: row.version
            };

            resolve(signedProof);
          } catch (parseError) {
            reject(new Error(`Failed to parse signed proof: ${parseError}`));
          }
        }
      );
    });
  }

  /**
   * Update session statistics
   */
  private updateSessionStats(requestId: string, updateCount: number): void {
    this.db.get(
      'SELECT session_id FROM polling_sessions WHERE session_id IN (SELECT request_id FROM polling_requests WHERE request_id = ?)',
      [requestId],
      (err: Error | null, row: any) => {
        if (err || !row) {
          console.error('❌ Error getting session for stats update:', err);
          return;
        }

        const sessionId = row.session_id;

        this.db.run(
          'UPDATE polling_sessions SET total_polls = total_polls + 1, total_messages_received = total_messages_received + ? WHERE session_id = ?',
          [updateCount, sessionId],
          (updateErr: Error | null) => {
            if (updateErr) {
              console.error('❌ Error updating session stats:', updateErr);
            }
          }
        );
      }
    );
  }

  /**
   * Get polling cycle proof by request ID
   */
  async getPollingCycleProof(requestId: string): Promise<PollingCycleProof | null> {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT 
          pr.request_id, pr.timestamp, pr.endpoint, pr.offset, pr.limit_count, pr.timeout,
          pres.response_timestamp, pres.status_code, pres.update_count, pres.next_offset,
          pres.response_hash, pres.cert_verified, pres.cert_fingerprint, pres.full_updates
         FROM polling_requests pr
         LEFT JOIN polling_responses pres ON pr.request_id = pres.request_id
         WHERE pr.request_id = ?`,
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

          const proof: PollingCycleProof = {
            requestId: row.request_id,
            pollRequest: {
              requestId: row.request_id,
              timestamp: row.timestamp,
              endpoint: row.endpoint,
              offset: row.offset,
              limit: row.limit_count,
              timeout: row.timeout
            },
            pollResponse: {
              requestId: row.request_id,
              responseTimestamp: row.response_timestamp,
              statusCode: row.status_code,
              updates: row.full_updates ? JSON.parse(row.full_updates) : [],
              updateCount: row.update_count,
              responseHash: row.response_hash,
              certVerified: Boolean(row.cert_verified),
              certFingerprint: row.cert_fingerprint,
              nextOffset: row.next_offset
            },
            messagesReceived: row.update_count
          };

          resolve(proof);
        }
      );
    });
  }

  /**
   * Export signed proof as JSON
   */
  async exportSignedProof(requestId: string): Promise<string> {
    const signedProof = await this.getSignedProof(requestId);

    if (!signedProof) {
      throw new Error(`No signed proof found for request ID: ${requestId}`);
    }

    const exportData = {
      exportTimestamp: Date.now(),
      signedProof,
      metadata: {
        version: '1.0.0',
        exportFormat: 'JSON',
        certificatePinning: true,
        digitallySigned: true
      }
    };

    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Export polling proof as JSON (legacy, without signature)
   */
  async exportPollingProof(requestId: string): Promise<string> {
    const proof = await this.getPollingCycleProof(requestId);

    if (!proof) {
      throw new Error(`No proof found for request ID: ${requestId}`);
    }

    const exportData = {
      exportTimestamp: Date.now(),
      proof,
      metadata: {
        version: '1.0.0',
        exportFormat: 'JSON',
        certificatePinning: true,
        digitallySigned: false
      }
    };

    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Get polling history for a session
   */
  async getPollingHistory(sessionId: string): Promise<PollingCycleProof[]> {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT 
          pr.request_id, pr.timestamp, pr.endpoint, pr.offset, pr.limit_count, pr.timeout,
          pres.response_timestamp, pres.status_code, pres.update_count, pres.next_offset,
          pres.response_hash, pres.cert_verified, pres.cert_fingerprint, pres.full_updates
         FROM polling_requests pr
         LEFT JOIN polling_responses pres ON pr.request_id = pres.request_id
         WHERE pr.request_id LIKE ? || '%'
         ORDER BY pr.timestamp ASC`,
        [sessionId],
        (err: Error | null, rows: any[]) => {
          if (err) {
            reject(err);
            return;
          }

          const proofs: PollingCycleProof[] = rows.map(row => ({
            requestId: row.request_id,
            pollRequest: {
              requestId: row.request_id,
              timestamp: row.timestamp,
              endpoint: row.endpoint,
              offset: row.offset,
              limit: row.limit_count,
              timeout: row.timeout
            },
            pollResponse: {
              requestId: row.request_id,
              responseTimestamp: row.response_timestamp,
              statusCode: row.status_code,
              updates: row.full_updates ? JSON.parse(row.full_updates) : [],
              updateCount: row.update_count,
              responseHash: row.response_hash,
              certVerified: Boolean(row.cert_verified),
              certFingerprint: row.cert_fingerprint,
              nextOffset: row.next_offset
            },
            messagesReceived: row.update_count
          }));

          resolve(proofs);
        }
      );
    });
  }

  /**
   * Get session statistics
   */
  async getSessionStats(sessionId: string): Promise<PollingSession | null> {
    return new Promise((resolve, reject) => {
      this.db.get(
        'SELECT * FROM polling_sessions WHERE session_id = ?',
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

          const session: PollingSession = {
            sessionId: row.session_id,
            startTimestamp: row.start_timestamp,
            endTimestamp: row.end_timestamp,
            totalPolls: row.total_polls,
            totalMessagesReceived: row.total_messages_received,
            botTokenHash: row.bot_token_hash
          };

          resolve(session);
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
        console.error('❌ Error closing database:', err);
      } else {
        console.log('📊 Database connection closed');
      }
    });
  }
} 