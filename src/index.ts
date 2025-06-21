import dotenv from 'dotenv';
import { PollingConfig } from './types';
import { CertificateService } from './services/certificate-service';
import { TelegramApiService } from './services/telegram-api-service';
import { ProofService } from './services/proof-service';
import { DatabaseService } from './services/database-service';
import { SignatureService } from './services/signature-service';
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
    console.log('🚀 Initializing services...');

    const certificateService = new CertificateService();
    const telegramApiService = new TelegramApiService(certificateService);
    const proofService = new ProofService();
    const databaseService = new DatabaseService();
    const signatureService = new SignatureService();
    const pollingService = new PollingService(
      certificateService,
      telegramApiService,
      proofService,
      databaseService,
      signatureService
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

    console.log('🚀 Starting recurring Telegram polling with certificate pinning...');
    console.log(`📡 Polling every ${config.intervalMs}ms`);
    console.log(`⏱️  Long polling timeout: ${config.timeout}s`);
    console.log(`📨 Max messages per poll: ${config.limit}`);
    console.log('🔐 Certificate pinning is enabled');
    console.log('📊 All polling activity will be logged to SQLite database');
    console.log('🔏 Digital signatures will be generated for proofs with messages');
    console.log('');

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log('\n🛑 Received SIGINT, stopping polling...');
      await pollingService.stopPolling();

      // Close database connection
      databaseService.close();

      // Wait a moment for cleanup
      setTimeout(() => {
        console.log('👋 Goodbye!');
        process.exit(0);
      }, 1000);
    });

    process.on('SIGTERM', async () => {
      console.log('\n🛑 Received SIGTERM, stopping polling...');
      await pollingService.stopPolling();

      // Close database connection
      databaseService.close();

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

// Utility function to export signed proof for a specific request
async function exportSignedProof(requestId: string): Promise<void> {
  try {
    const databaseService = new DatabaseService();
    const proofJson = await databaseService.exportSignedProof(requestId);
    console.log('📄 Exported signed proof:');
    console.log(proofJson);
    databaseService.close();
  } catch (error) {
    console.error('❌ Error exporting signed proof:', error);
  }
}

// Utility function to export proof for a specific request (legacy)
async function exportProof(requestId: string): Promise<void> {
  try {
    const databaseService = new DatabaseService();
    const proofJson = await databaseService.exportPollingProof(requestId);
    console.log('📄 Exported proof (legacy, unsigned):');
    console.log(proofJson);
    databaseService.close();
  } catch (error) {
    console.error('❌ Error exporting proof:', error);
  }
}

// Utility function to show polling history
async function showHistory(sessionId: string): Promise<void> {
  try {
    const databaseService = new DatabaseService();
    const history = await databaseService.getPollingHistory(sessionId);
    console.log(`📊 Polling history for session ${sessionId}:`);
    console.log(`Total polls: ${history.length}`);

    history.forEach((proof, index) => {
      console.log(`\n[${index + 1}] Request: ${proof.requestId}`);
      console.log(`   Timestamp: ${new Date(proof.pollRequest.timestamp).toISOString()}`);
      console.log(`   Messages: ${proof.messagesReceived}`);
      console.log(`   Certificate: ${proof.pollResponse.certVerified ? '✅ Verified' : '❌ Failed'}`);
    });

    databaseService.close();
  } catch (error) {
    console.error('❌ Error getting history:', error);
  }
}

// Check if running in utility mode
const args = process.argv.slice(2);
if (args.length > 0) {
  const command = args[0];

  switch (command) {
    case 'export-signed':
      if (args[1]) {
        exportSignedProof(args[1]);
      } else {
        console.error('❌ Please provide a request ID for signed export');
      }
      break;

    case 'export':
      if (args[1]) {
        exportProof(args[1]);
      } else {
        console.error('❌ Please provide a request ID for export');
      }
      break;

    case 'history':
      if (args[1]) {
        showHistory(args[1]);
      } else {
        console.error('❌ Please provide a session ID for history');
      }
      break;

    default:
      console.log('Available commands:');
      console.log('  npm start                    - Start polling');
      console.log('  npm run export-signed <id>   - Export signed proof for request ID');
      console.log('  npm run export <id>          - Export proof for request ID (legacy)');
      console.log('  npm run history <id>         - Show history for session ID');
  }
} else {
  // Run the main polling POC
  runRecurringPollingPOC();
} 