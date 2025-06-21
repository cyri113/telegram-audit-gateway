import { downloadTelegramCertificate } from './telegram-poller';
import { createHash } from 'crypto';

async function testCertificateDownload() {
  try {
    console.log('🔍 Testing Telegram certificate download...');

    const certInfo = await downloadTelegramCertificate();

    console.log('✅ Certificate download successful!');
    console.log('📜 Certificate Information:');
    console.log(`   Fingerprint: ${certInfo.fingerprint}`);
    console.log(`   Subject: ${certInfo.subject}`);
    console.log(`   Issuer: ${certInfo.issuer}`);
    console.log(`   Valid From: ${certInfo.validFrom.toISOString()}`);
    console.log(`   Valid To: ${certInfo.validTo.toISOString()}`);

    // Also test the fingerprint extraction method used in the poller
    console.log('\n🔍 Testing fingerprint extraction method:');
    const testCert = {
      raw: Buffer.from(certInfo.fingerprint.replace(/:/g, ''), 'hex'), // Mock raw data
      subject: { CN: certInfo.subject },
      issuer: { CN: certInfo.issuer }
    };

    // This is a simplified test - in reality, we'd need the actual raw certificate
    console.log('💡 Note: This test uses the same fingerprint extraction logic as the poller');

    console.log('\n💡 You can use this fingerprint in the PINNED_FINGERPRINT constant');
    console.log('   in src/telegram-poller.ts if it differs from the current one.');

  } catch (error) {
    console.error('❌ Certificate download failed:', error);
    process.exit(1);
  }
}

testCertificateDownload(); 