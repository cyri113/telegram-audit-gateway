import { CertificateService } from './services/certificate-service';

async function testCertificateDownload() {
  try {
    console.log('🔍 Testing Telegram certificate download...');

    const certificateService = new CertificateService();
    const certInfo = await certificateService.downloadTelegramCertificate();

    console.log('✅ Certificate download successful!');
    console.log('📜 Certificate Information:');
    console.log(`   Fingerprint: ${certInfo.fingerprint}`);
    console.log(`   Subject: ${certInfo.subject}`);
    console.log(`   Issuer: ${certInfo.issuer}`);
    console.log(`   Valid From: ${certInfo.validFrom.toISOString()}`);
    console.log(`   Valid To: ${certInfo.validTo.toISOString()}`);

    console.log('\n💡 You can use this fingerprint in the PINNED_FINGERPRINT constant');
    console.log('   in src/services/certificate-service.ts if it differs from the current one.');

  } catch (error) {
    console.error('❌ Certificate download failed:', error);
    process.exit(1);
  }
}

testCertificateDownload(); 