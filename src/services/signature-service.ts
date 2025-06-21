import { createSign, createVerify, generateKeyPairSync } from 'crypto';
import { PollingCycleProof } from '../types';

export interface SignatureInfo {
  signature: string;
  publicKey: string;
  algorithm: string;
  timestamp: number;
  keyId: string;
}

export interface SignedProof {
  proof: PollingCycleProof;
  signature: SignatureInfo;
  version: string;
}

export class SignatureService {
  private keyPair: { publicKey: string; privateKey: string };
  private readonly ALGORITHM = 'RSA-SHA256';
  private readonly KEY_ID: string;

  constructor() {
    // Generate a new key pair for this service instance
    this.keyPair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    // Generate a unique key ID based on the public key fingerprint
    this.KEY_ID = this.generateKeyId();

    console.log('🔏 Signature service initialized');
    console.log(`🔑 Key ID: ${this.KEY_ID}`);
    console.log(`🔐 Algorithm: ${this.ALGORITHM}`);
  }

  /**
   * Sign a polling cycle proof
   */
  signProof(proof: PollingCycleProof): SignedProof {
    try {
      // Create a canonical representation of the proof for signing
      const proofData = this.createCanonicalProof(proof);

      // Generate digital signature
      const sign = createSign(this.ALGORITHM);
      sign.update(proofData);
      sign.end();

      const signature = sign.sign(this.keyPair.privateKey, 'base64');

      // Create signature metadata
      const signatureInfo: SignatureInfo = {
        signature,
        publicKey: this.keyPair.publicKey,
        algorithm: this.ALGORITHM,
        timestamp: Date.now(),
        keyId: this.KEY_ID
      };

      console.log(`🔏 Proof signed successfully for request: ${proof.requestId}`);
      console.log(`📝 Signature length: ${signature.length} characters`);

      return {
        proof,
        signature: signatureInfo,
        version: '1.0.0'
      };

    } catch (error) {
      console.error('❌ Error signing proof:', error);
      throw new Error(`Failed to sign proof: ${error}`);
    }
  }

  /**
   * Verify a signed proof
   */
  verifySignedProof(signedProof: SignedProof): boolean {
    try {
      // Recreate the canonical proof data
      const proofData = this.createCanonicalProof(signedProof.proof);

      // Verify the signature
      const verify = createVerify(this.ALGORITHM);
      verify.update(proofData);
      verify.end();

      const isValid = verify.verify(signedProof.signature.publicKey, signedProof.signature.signature, 'base64');

      if (isValid) {
        console.log(`✅ Proof signature verified successfully for request: ${signedProof.proof.requestId}`);
        console.log(`🔑 Key ID: ${signedProof.signature.keyId}`);
        console.log(`⏰ Signed at: ${new Date(signedProof.signature.timestamp).toISOString()}`);
      } else {
        console.error(`❌ Proof signature verification failed for request: ${signedProof.proof.requestId}`);
      }

      return isValid;

    } catch (error) {
      console.error('❌ Error verifying proof signature:', error);
      return false;
    }
  }

  /**
   * Create a canonical representation of the proof for signing
   * This ensures consistent signing regardless of object property order
   */
  private createCanonicalProof(proof: PollingCycleProof): string {
    const canonicalData = {
      requestId: proof.requestId,
      pollRequest: {
        requestId: proof.pollRequest.requestId,
        timestamp: proof.pollRequest.timestamp,
        endpoint: proof.pollRequest.endpoint,
        offset: proof.pollRequest.offset,
        limit: proof.pollRequest.limit,
        timeout: proof.pollRequest.timeout
      },
      pollResponse: {
        requestId: proof.pollResponse.requestId,
        responseTimestamp: proof.pollResponse.responseTimestamp,
        statusCode: proof.pollResponse.statusCode,
        updateCount: proof.pollResponse.updateCount,
        responseHash: proof.pollResponse.responseHash,
        certVerified: proof.pollResponse.certVerified,
        certFingerprint: proof.pollResponse.certFingerprint,
        nextOffset: proof.pollResponse.nextOffset
      },
      messagesReceived: proof.messagesReceived
    };

    // Sort all properties to ensure canonical order
    return JSON.stringify(canonicalData, Object.keys(canonicalData).sort());
  }

  /**
   * Generate a unique key ID based on the public key
   */
  private generateKeyId(): string {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(this.keyPair.publicKey).digest('hex');
    return hash.substring(0, 16); // Use first 16 characters as key ID
  }

  /**
   * Get the current public key
   */
  getPublicKey(): string {
    return this.keyPair.publicKey;
  }

  /**
   * Get the key ID
   */
  getKeyId(): string {
    return this.KEY_ID;
  }

  /**
   * Export key pair (for backup/transfer)
   */
  exportKeyPair(): { publicKey: string; privateKey: string; keyId: string } {
    return {
      publicKey: this.keyPair.publicKey,
      privateKey: this.keyPair.privateKey,
      keyId: this.KEY_ID
    };
  }

  /**
   * Import key pair (for key rotation or restoration)
   */
  importKeyPair(publicKey: string, privateKey: string, keyId: string): void {
    // In a real implementation, you'd validate the key pair
    console.log(`🔄 Importing key pair with ID: ${keyId}`);
    // Note: This is a simplified implementation
    // In production, you'd want proper key validation and rotation
  }

  /**
   * Get signature algorithm information
   */
  getSignatureInfo(): { algorithm: string; keySize: number; keyId: string } {
    return {
      algorithm: this.ALGORITHM,
      keySize: 2048,
      keyId: this.KEY_ID
    };
  }
} 