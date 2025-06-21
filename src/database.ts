import sqlite3 from 'sqlite3';
import { Database } from 'sqlite3';
import { PollRequest, PollResponse, PollingCycleProof, PollingSession } from './types';
import { createHash } from 'crypto';

let db: Database;

export function initDatabase(): Database {
  if (!db) {
    db = new sqlite3.Database('./proof_database.sqlite');

    // Create tables
    db.serialize(() => {
      // Polling requests table
      db.run(`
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
      db.run(`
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
      db.run(`
        CREATE TABLE IF NOT EXISTS polling_sessions (
          session_id TEXT PRIMARY KEY,
          start_timestamp INTEGER,
          end_timestamp INTEGER,
          total_polls INTEGER,
          total_messages_received INTEGER,
          bot_token_hash TEXT
        )
      `);
    });

    console.log('📊 Database initialized with tables');
  }

  return db;
}

export function startPollingSession(sessionId: string, botTokenHash: string): void {
  const db = initDatabase();
  const timestamp = Date.now();

  db.run(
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

export function endPollingSession(sessionId: string): void {
  const db = initDatabase();
  const timestamp = Date.now();

  db.run(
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

export function storePollRequest(request: PollRequest): void {
  const db = initDatabase();

  db.run(
    'INSERT INTO polling_requests (request_id, timestamp, endpoint, offset, limit_count, timeout) VALUES (?, ?, ?, ?, ?, ?)',
    [request.requestId, request.timestamp, request.endpoint, request.offset, request.limit, request.timeout],
    (err: Error | null) => {
      if (err) {
        console.error('❌ Error storing poll request:', err);
      }
    }
  );
}

export function storePollResponse(response: PollResponse): void {
  const db = initDatabase();

  db.run(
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
  updateSessionStats(response.requestId, response.updateCount);
}

function updateSessionStats(requestId: string, updateCount: number): void {
  const db = initDatabase();

  // Get session ID from request
  db.get(
    'SELECT session_id FROM polling_sessions WHERE session_id IN (SELECT request_id FROM polling_requests WHERE request_id = ?)',
    [requestId],
    (err: Error | null, row: any) => {
      if (err || !row) {
        console.error('❌ Error getting session for stats update:', err);
        return;
      }

      const sessionId = row.session_id;

      // Update session statistics
      db.run(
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

export function getPollingCycleProof(requestId: string): Promise<PollingCycleProof | null> {
  return new Promise((resolve, reject) => {
    const db = initDatabase();

    db.get(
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

export function exportPollingProof(requestId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    getPollingCycleProof(requestId)
      .then(proof => {
        if (!proof) {
          reject(new Error(`No proof found for request ID: ${requestId}`));
          return;
        }

        const exportData = {
          exportTimestamp: Date.now(),
          proof,
          metadata: {
            version: '1.0.0',
            exportFormat: 'JSON',
            certificatePinning: true
          }
        };

        resolve(JSON.stringify(exportData, null, 2));
      })
      .catch(reject);
  });
}

export function getPollingHistory(sessionId: string): Promise<PollingCycleProof[]> {
  return new Promise((resolve, reject) => {
    const db = initDatabase();

    db.all(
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

export function getSessionStats(sessionId: string): Promise<PollingSession | null> {
  return new Promise((resolve, reject) => {
    const db = initDatabase();

    db.get(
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

export function closeDatabase(): void {
  if (db) {
    db.close((err: Error | null) => {
      if (err) {
        console.error('❌ Error closing database:', err);
      } else {
        console.log('📊 Database connection closed');
      }
    });
  }
} 