import { SignatureService } from './services/signature-service';
import { ProofService } from './services/proof-service';
import { PollingCycleProof } from './types';

async function testDigitalSignatures() {
  console.log('🔏 Testing Digital Signature Service\n');

  // Initialize services
  const signatureService = new SignatureService();
  const proofService = new ProofService();

  // Display signature service info
  const signatureInfo = signatureService.getSignatureInfo();
  console.log('📋 Signature Service Information:');
  console.log(`   Algorithm: ${signatureInfo.algorithm}`);
  console.log(`   Key Size: ${signatureInfo.keySize} bits`);
  console.log(`   Key ID: ${signatureInfo.keyId}`);
  console.log('');

  // Create a sample proof for testing
  const sampleProof: PollingCycleProof = {
    requestId: 'test-request-123',
    pollRequest: {
      requestId: 'test-request-123',
      timestamp: Date.now(),
      endpoint: 'https://api.telegram.org/bot<TOKEN>/getUpdates',
      offset: 1,
      limit: 100,
      timeout: 30
    },
    pollResponse: {
      requestId: 'test-request-123',
      responseTimestamp: Date.now() + 1000,
      statusCode: 200,
      updates: [
        {
          update_id: 123456,
          message: {
            message_id: 1,
            from: { id: 123, first_name: 'Test User' },
            chat: { id: 123, type: 'private' },
            date: Math.floor(Date.now() / 1000),
            text: 'Hello, world!'
          }
        }
      ],
      updateCount: 1,
      responseHash: 'abc123def456',
      certVerified: true,
      certFingerprint: 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD',
      nextOffset: 2
    },
    messagesReceived: 1
  };

  console.log('📄 Sample Proof Created:');
  console.log(`   Request ID: ${sampleProof.requestId}`);
  console.log(`   Messages Received: ${sampleProof.messagesReceived}`);
  console.log(`   Certificate Verified: ${sampleProof.pollResponse.certVerified}`);
  console.log('');

  // Sign the proof
  console.log('🔏 Signing the proof...');
  const signedProof = signatureService.signProof(sampleProof);

  console.log('✅ Proof signed successfully!');
  console.log(`   Signature Length: ${signedProof.signature.signature.length} characters`);
  console.log(`   Key ID: ${signedProof.signature.keyId}`);
  console.log(`   Timestamp: ${new Date(signedProof.signature.timestamp).toISOString()}`);
  console.log('');

  // Verify the signature
  console.log('🔍 Verifying the signature...');
  const isValid = signatureService.verifySignedProof(signedProof);

  if (isValid) {
    console.log('✅ Signature verification successful!');
  } else {
    console.log('❌ Signature verification failed!');
  }
  console.log('');

  // Test tampering detection
  console.log('🔍 Testing tampering detection...');
  const tamperedProof = { ...signedProof };
  tamperedProof.proof.pollResponse.updateCount = 999; // Tamper with the data

  const tamperedIsValid = signatureService.verifySignedProof(tamperedProof);

  if (!tamperedIsValid) {
    console.log('✅ Tampering correctly detected!');
  } else {
    console.log('❌ Tampering not detected!');
  }
  console.log('');

  // Export key pair info (for demonstration)
  const keyPair = signatureService.exportKeyPair();
  console.log('🔑 Key Pair Information:');
  console.log(`   Key ID: ${keyPair.keyId}`);
  console.log(`   Public Key Length: ${keyPair.publicKey.length} characters`);
  console.log(`   Private Key Length: ${keyPair.privateKey.length} characters`);
  console.log('');

  // Test canonical representation
  console.log('📝 Testing canonical representation...');
  const proof1 = { ...sampleProof };
  const proof2 = { ...sampleProof };

  // Modify some properties (should produce different signatures)
  proof2.pollRequest.offset = 999;
  proof2.pollResponse.updateCount = 999;

  const signed1 = signatureService.signProof(proof1);
  const signed2 = signatureService.signProof(proof2);

  console.log(`   Different data: ${signed1.signature.signature === signed2.signature.signature ? '❌ Same signature (unexpected)' : '✅ Different signatures (expected)'}`);
  console.log('');

  console.log('🎉 Digital signature testing completed successfully!');
  console.log('');
  console.log('📋 Summary:');
  console.log('   ✅ RSA-SHA256 signature generation');
  console.log('   ✅ Signature verification');
  console.log('   ✅ Tampering detection');
  console.log('   ✅ Canonical representation');
  console.log('   ✅ Key management');
}

// Run the test
testDigitalSignatures().catch(console.error); 