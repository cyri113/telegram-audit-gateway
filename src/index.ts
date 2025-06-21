import dotenv from 'dotenv';
import { PollingConfig } from './types';
import { CertificateService } from './services/certificate-service';
import { TelegramApiService } from './services/telegram-api-service';
import { ProofService } from './services/proof-service';
import { SignatureService } from './services/signature-service';
import { DataPipelineService } from './services/data-pipeline-service';
import { MinimalAuditService } from './services/minimal-audit-service';
import { PollingService } from './services/polling-service';

// Load environment variables
dotenv.config();

async function runRecurringPollingPOC() {
  try {
    // Check for required environment variable
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      console.error('❌ TELEGRAM_BOT_TOKEN environment variable is required');
      console.log('💡 Please set your bot token in a .env file or environment variable');
      process.exit(1);
    }

    // Initialize services with dependency injection
    console.log('🚀 Initializing services with audit-only architecture...');

    const certificateService = new CertificateService();
    const telegramApiService = new TelegramApiService(certificateService);
    const proofService = new ProofService();
    const signatureService = new SignatureService();

    // Initialize pipeline and audit services
    const pipelineService = new DataPipelineService(signatureService, {
      downstreamEndpoints: [
        // Configure your downstream service endpoints here
        // 'http://localhost:3001/process-messages',
        // 'http://localhost:3002/analytics',
        // 'http://localhost:3003/ml-pipeline'
      ],
      requireSignature: true,
      requireCertificateVerification: true,
      passThroughFullData: true,
      storeMinimalAudit: true
    });

    const auditService = new MinimalAuditService();

    const pollingService = new PollingService(
      certificateService,
      telegramApiService,
      proofService,
      signatureService,
      pipelineService,
      auditService
    );

    // Download and display current Telegram certificate info
    console.log('🔍 Downloading current Telegram certificate...');
    try {
      const certInfo = await certificateService.downloadTelegramCertificate();
      console.log('📜 Current Telegram Certificate Info:');
      console.log(`   Fingerprint: ${certInfo.fingerprint}`);
      console.log(`   Subject: ${certInfo.subject}`);
      console.log(`   Issuer: ${certInfo.issuer}`);
      console.log(`   Valid From: ${certInfo.validFrom.toISOString()}`);
      console.log(`   Valid To: ${certInfo.validTo.toISOString()}`);
      console.log('');
    } catch (error) {
      console.warn('⚠️  Could not download certificate info:', error);
    }

    // Display signature service information
    const signatureInfo = signatureService.getSignatureInfo();
    console.log('🔏 Digital Signature Service Info:');
    console.log(`   Algorithm: ${signatureInfo.algorithm}`);
    console.log(`   Key Size: ${signatureInfo.keySize} bits`);
    console.log(`   Key ID: ${signatureInfo.keyId}`);
    console.log('');

    // Display pipeline configuration
    const pipelineStats = pipelineService.getPipelineStats();
    console.log('🔄 Pipeline Configuration:');
    console.log(`   Downstream endpoints: ${pipelineStats.config.downstreamEndpoints.length}`);
    console.log(`   Signature required: ${pipelineStats.config.requireSignature ? 'Yes' : 'No'}`);
    console.log(`   Certificate verification: ${pipelineStats.config.requireCertificateVerification ? 'Required' : 'Optional'}`);
    console.log(`   Full data passthrough: ${pipelineStats.config.passThroughFullData ? 'Enabled' : 'Disabled'}`);
    console.log(`   Minimal audit storage: ${pipelineStats.config.storeMinimalAudit ? 'Enabled' : 'Disabled'}`);
    console.log('');

    // Test API connection
    console.log('🔍 Testing Telegram API connection...');
    const connectionTest = await telegramApiService.testConnection(botToken);
    if (!connectionTest) {
      console.error('❌ Failed to connect to Telegram API');
      process.exit(1);
    }

    // Create polling configuration
    const config: PollingConfig = {
      botToken,
      intervalMs: 5000,  // Poll every 5 seconds
      timeout: 30,       // Long polling timeout
      limit: 100         // Max messages per poll
    };

    console.log('🚀 Starting recurring Telegram polling with audit-only architecture...');
    console.log(`📡 Polling every ${config.intervalMs}ms`);
    console.log(`⏱️  Long polling timeout: ${config.timeout}s`);
    console.log(`📨 Max messages per poll: ${config.limit}`);
    console.log('🔐 Certificate pinning is enabled');
    console.log('🔏 Digital signatures are enabled');
    console.log('🔄 Pipeline architecture is enabled');
    console.log('📊 Audit-only storage is enabled');
    console.log('📡 Downstream services will receive full data');
    console.log('');

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log('\n🛑 Received SIGINT, stopping polling...');
      await pollingService.stopPolling();

      // Close audit database connection
      auditService.close();

      // Wait a moment for cleanup
      setTimeout(() => {
        console.log('👋 Goodbye!');
        process.exit(0);
      }, 1000);
    });

    process.on('SIGTERM', async () => {
      console.log('\n🛑 Received SIGTERM, stopping polling...');
      await pollingService.stopPolling();

      // Close audit database connection
      auditService.close();

      setTimeout(() => {
        console.log('👋 Goodbye!');
        process.exit(0);
      }, 1000);
    });

    // Start polling (runs indefinitely until stopped)
    await pollingService.startPolling(config);

  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

// Utility function to export audit record for a specific request
async function exportAuditRecord(requestId: string): Promise<void> {
  try {
    const auditService = new MinimalAuditService();
    const auditJson = await auditService.exportAuditRecord(requestId);
    console.log('📄 Exported audit record:');
    console.log(auditJson);
    auditService.close();
  } catch (error) {
    console.error('❌ Error exporting audit record:', error);
  }
}

// Utility function to show audit records
async function showAuditRecords(limit: number = 10): Promise<void> {
  try {
    const auditService = new MinimalAuditService();
    const records = await auditService.getRecentAuditRecords(limit);
    console.log(`📊 Recent audit records (${records.length}):`);

    records.forEach((record, index) => {
      console.log(`\n[${index + 1}] Request: ${record.requestId}`);
      console.log(`   Timestamp: ${new Date(record.timestamp).toISOString()}`);
      console.log(`   Messages: ${record.messageCount}`);
      console.log(`   Certificate: ${record.certificateVerified ? '✅ Verified' : '❌ Failed'}`);
      console.log(`   Downstream: ${record.downstreamSuccess ? '✅ Success' : '❌ Failed'}`);
      console.log(`   Signature: ${record.signature ? '✅ Signed' : '❌ Not signed'}`);
    });

    auditService.close();
  } catch (error) {
    console.error('❌ Error getting audit records:', error);
  }
}

// Check if running in utility mode
const args = process.argv.slice(2);
if (args.length > 0) {
  const command = args[0];

  switch (command) {
    case 'export-audit':
      if (args[1]) {
        exportAuditRecord(args[1]);
      } else {
        console.error('❌ Please provide a request ID for audit export');
      }
      break;

    case 'audit':
      const limit = args[1] ? parseInt(args[1]) : 10;
      showAuditRecords(limit);
      break;

    default:
      console.log('Available commands:');
      console.log('  npm start                    - Start polling with audit-only architecture');
      console.log('  npm run export-audit <id>    - Export audit record for request ID');
      console.log('  npm run audit [limit]        - Show recent audit records');
      console.log('  npm run demo-pipeline         - Demo pipeline architecture');
  }
} else {
  // Run the main polling POC
  runRecurringPollingPOC();
} 