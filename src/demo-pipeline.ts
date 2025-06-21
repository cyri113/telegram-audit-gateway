import { CertificateService } from './services/certificate-service';
import { TelegramApiService } from './services/telegram-api-service';
import { SignatureService } from './services/signature-service';
import { DataPipelineService } from './services/data-pipeline-service';
import { MinimalAuditService } from './services/minimal-audit-service';
import { PollingConfig } from './types';

async function demonstratePipelineArchitecture() {
  console.log('🔄 Demonstrating Pipeline Architecture\n');

  // Initialize services
  const certificateService = new CertificateService();
  const telegramApiService = new TelegramApiService(certificateService);
  const signatureService = new SignatureService();
  const auditService = new MinimalAuditService();

  // Configure pipeline with downstream endpoints
  const pipelineService = new DataPipelineService(signatureService, {
    downstreamEndpoints: [
      'http://localhost:3001/process-messages',  // Message processing service
      'http://localhost:3002/analytics',         // Analytics service
      'http://localhost:3003/ml-pipeline'        // ML/AI service
    ],
    requireSignature: true,
    requireCertificateVerification: true,
    passThroughFullData: true,
    storeMinimalAudit: true
  });

  console.log('📋 Pipeline Configuration:');
  console.log('   ✅ Certificate verification required');
  console.log('   ✅ Digital signatures required');
  console.log('   ✅ Full data passed to downstream services');
  console.log('   ✅ Minimal audit trail stored locally');
  console.log('');

  // Simulate receiving Telegram updates
  const mockUpdates = [
    {
      update_id: 123456789,
      message: {
        message_id: 1,
        from: { id: 123456789, first_name: "Alice", username: "alice_user" },
        chat: { id: 123456789, type: "private" },
        date: Math.floor(Date.now() / 1000),
        text: "Hello, this is a test message!"
      }
    },
    {
      update_id: 123456790,
      message: {
        message_id: 2,
        from: { id: 987654321, first_name: "Bob", username: "bob_user" },
        chat: { id: 987654321, type: "private" },
        date: Math.floor(Date.now() / 1000),
        text: "Another test message here"
      }
    }
  ];

  console.log('📨 Simulating Telegram Updates:');
  console.log(`   Received ${mockUpdates.length} messages`);
  mockUpdates.forEach((update, index) => {
    const message = update.message;
    console.log(`   [${index + 1}] From: ${message.from.first_name} (@${message.from.username})`);
    console.log(`       Text: "${message.text}"`);
  });
  console.log('');

  // Process data through pipeline
  console.log('🔄 Processing through pipeline...');
  const requestId = 'demo-request-123';
  const certificateVerified = true;

  try {
    const result = await pipelineService.processData(
      mockUpdates,
      certificateVerified,
      requestId
    );

    console.log('✅ Pipeline processing completed!');
    console.log(`   Security proof generated: ${result.securityProof.requestId}`);
    console.log(`   Messages processed: ${result.securityProof.messageCount}`);
    console.log(`   Certificate verified: ${result.securityProof.certificateVerified ? '✅' : '❌'}`);
    console.log(`   Digital signature: ${result.securityProof.signature ? '✅' : '❌'}`);
    console.log(`   Downstream services: ${result.downstreamResults.length} successful`);
    console.log(`   Errors: ${result.errors.length}`);
    console.log('');

    // Store audit record
    await auditService.storeAuditRecord(
      result.securityProof,
      result.downstreamResults,
      result.errors
    );

    console.log('📊 Audit Record Stored:');
    console.log('   ✅ Minimal security proof stored locally');
    console.log('   ✅ No message content stored');
    console.log('   ✅ No user IDs stored');
    console.log('   ✅ No chat details stored');
    console.log('   ✅ Only cryptographic hashes and signatures');
    console.log('');

    // Show what's actually stored vs passed through
    console.log('🔍 Data Flow Analysis:');
    console.log('');
    console.log('📤 PASSED TO DOWNSTREAM SERVICES:');
    console.log('   ✅ Full message content');
    console.log('   ✅ User IDs and names');
    console.log('   ✅ Chat IDs and details');
    console.log('   ✅ Timestamps and metadata');
    console.log('   ✅ Security proof for verification');
    console.log('');
    console.log('💾 STORED LOCALLY (Minimal Audit):');
    console.log('   ✅ Request ID and timestamp');
    console.log('   ✅ Message count (not content)');
    console.log('   ✅ Certificate verification status');
    console.log('   ✅ Response hash (for integrity)');
    console.log('   ✅ Digital signature');
    console.log('   ✅ Downstream service results');
    console.log('   ✅ Error information');
    console.log('');

    // Show audit statistics
    const stats = await auditService.getAuditStats();
    console.log('📈 Audit Statistics:');
    console.log(`   Total records: ${stats.totalRecords}`);
    console.log(`   Verified records: ${stats.verifiedRecords}`);
    console.log(`   Total messages processed: ${stats.totalMessages}`);
    console.log(`   Average messages per record: ${stats.averageMessagesPerRecord.toFixed(1)}`);
    console.log('');

    // Export audit record to show what's actually stored
    const auditExport = await auditService.exportAuditRecord(requestId);
    console.log('📄 Audit Record Export (What\'s Actually Stored):');
    console.log(auditExport);
    console.log('');

    console.log('🎯 Key Benefits of This Architecture:');
    console.log('   🔐 Security: Certificate pinning + digital signatures');
    console.log('   🕵️  Privacy: No personal data stored locally');
    console.log('   📊 Audit: Minimal but complete audit trail');
    console.log('   🔄 Scalability: Easy to add/remove downstream services');
    console.log('   🛡️  Compliance: Meets data minimization principles');
    console.log('   🔍 Verifiability: Cryptographic proof of authenticity');

  } catch (error) {
    console.error('❌ Pipeline processing failed:', error);
  }

  // Cleanup
  auditService.close();
}

// Run the demonstration
demonstratePipelineArchitecture().catch(console.error); 