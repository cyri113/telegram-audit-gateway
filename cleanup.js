#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🧹 Cleaning up old proof database files...');

const filesToRemove = [
  'proof_database.sqlite',
  'proof_database.sqlite-journal',
  'proof_database.sqlite-wal',
  'proof_database.sqlite-shm'
];

let removedCount = 0;

filesToRemove.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
      console.log(`✅ Removed: ${file}`);
      removedCount++;
    } catch (error) {
      console.error(`❌ Error removing ${file}:`, error.message);
    }
  } else {
    console.log(`⏭️  Skipped: ${file} (not found)`);
  }
});

if (removedCount > 0) {
  console.log(`\n🎉 Cleanup complete! Removed ${removedCount} old database files.`);
  console.log('📊 The system now uses audit-only storage with audit_database.sqlite');
} else {
  console.log('\n✨ No old database files found. System is already using audit-only storage.');
}

console.log('\n📋 Current architecture:');
console.log('   • audit_database.sqlite - Contains all audit records with digital signatures');
console.log('   • No personal message data stored locally');
console.log('   • Full data passed to downstream services');
console.log('   • Complete cryptographic verification and compliance'); 