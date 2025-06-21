# TG-Veri: Telegram Message Polling with Certificate Pinning & Digital Signatures

A proof-of-concept (POC) for recurring Telegram message polling with TLS certificate pinning, comprehensive logging, and **digital signatures** for cryptographic authenticity and non-repudiation.

## 🔐 Security Features

- **TLS Certificate Pinning**: Hardcoded fingerprint verification on every request
- **Digital Signatures**: RSA-SHA256 signatures on all proof records with messages
- **Comprehensive Logging**: SHA-256 hashes of requests and responses
- **Unique Request IDs**: UUID-based request tracking
- **Offset Management**: Prevents duplicate message processing
- **SQLite Storage**: All polling activity stored in local database

## 🏗️ Architecture

The POC is structured as a service-oriented architecture with dependency injection:

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│ Certificate     │    │ Telegram API     │    │ Proof           │
│ Service         │    │ Service          │    │ Service         │
│                 │    │                  │    │                 │
│ • Download cert │    │ • Make API calls │    │ • Generate      │
│ • Verify pin    │    │ • Cert pinning   │    │   proofs        │
│ • Store cert    │    │ • Sanitize URLs  │    │ • Validate      │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌──────────────────┐    ┌─────────────────┐
                    │ Database         │    │ Signature       │
                    │ Service          │    │ Service         │
                    │                  │    │                 │
                    │ • Store requests │    │ • Sign proofs   │
                    │ • Store responses│    │ • Verify sigs   │
                    │ • Store proofs   │    │ • Key management│
                    └──────────────────┘    └─────────────────┘
                                 │                       │
                                 └───────────────────────┘
                                           │
                                ┌──────────────────┐
                                │ Polling          │
                                │ Service          │
                                │                  │
                                │ • Orchestrate    │
                                │ • Recurring      │
                                │ • Error handling │
                                └──────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- TypeScript
- Telegram Bot Token

### Installation

```bash
# Clone and install dependencies
git clone <repository>
cd tg-veri
npm install

# Set up environment
cp env.example .env
# Edit .env and add your TELEGRAM_BOT_TOKEN
```

### Usage

```bash
# Start polling with certificate pinning and digital signatures
npm start

# Test certificate download and verification
npm run test-cert

# Test digital signature functionality
npm run test-signature

# Export a signed proof (with digital signature)
npm run export-signed <request-id>

# Export a proof (legacy, without signature)
npm run export <request-id>

# Show polling history for a session
npm run history <session-id>
```

## 🔏 Digital Signatures

The POC now includes **digital signatures** for cryptographic authenticity:

### Features

- **RSA-SHA256 Algorithm**: Industry-standard asymmetric cryptography
- **Automatic Signing**: All proofs with messages are automatically signed
- **Tampering Detection**: Any modification to signed data is detected
- **Key Management**: Unique key IDs and key pair export/import
- **Canonical Representation**: Consistent signing regardless of property order

### Signature Process

1. **Proof Generation**: When messages are received, a proof is created
2. **Canonical Format**: Proof data is converted to canonical JSON format
3. **Digital Signature**: RSA-SHA256 signature is generated using private key
4. **Storage**: Signed proof is stored in database with signature metadata
5. **Verification**: Signatures can be verified using the public key

### Example Signed Proof

```json
{
  "proof": {
    "requestId": "uuid-123",
    "pollRequest": {
      /* request details */
    },
    "pollResponse": {
      /* response details */
    },
    "messagesReceived": 2
  },
  "signature": {
    "signature": "base64-encoded-signature",
    "publicKey": "-----BEGIN PUBLIC KEY-----...",
    "algorithm": "RSA-SHA256",
    "timestamp": 1703123456789,
    "keyId": "a1b2c3d4e5f6g7h8"
  },
  "version": "1.0.0"
}
```

## 📊 Database Schema

The SQLite database stores:

- **polling_requests**: All API requests with timestamps and parameters
- **polling_responses**: All API responses with certificate verification status
- **polling_sessions**: Session metadata and statistics
- **signed_proofs**: Digitally signed proofs with signature metadata

## 🔍 Certificate Pinning

The POC verifies the Telegram API certificate fingerprint on every request:

```typescript
// Hardcoded fingerprint (update when Telegram changes certificates)
const TELEGRAM_CERT_FINGERPRINT =
  "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD";
```

To update the fingerprint when Telegram rotates certificates:

```bash
npm run test-cert
```

## 📝 Logging

Comprehensive logging includes:

- Request/response timestamps
- SHA-256 hashes of all data
- Certificate verification status
- Digital signature information
- Error details and security alerts

## 🛡️ Security Considerations

- **Bot Token**: Stored as SHA-256 hash in database
- **Certificate Pinning**: Prevents MITM attacks
- **Digital Signatures**: Ensures data integrity and authenticity
- **Unique Request IDs**: Prevents replay attacks
- **Offset Management**: Prevents duplicate message processing

## 🔧 Configuration

Key configuration options in `src/index.ts`:

```typescript
const config: PollingConfig = {
  botToken: process.env.TELEGRAM_BOT_TOKEN!,
  intervalMs: 5000, // Poll every 5 seconds
  timeout: 30, // Long polling timeout
  limit: 100, // Max messages per poll
};
```

## 📁 Project Structure

```
tg-veri/
├── src/
│   ├── services/
│   │   ├── certificate-service.ts    # Certificate operations
│   │   ├── telegram-api-service.ts   # API communication
│   │   ├── proof-service.ts          # Proof generation
│   │   ├── database-service.ts       # Database operations
│   │   ├── signature-service.ts      # Digital signatures
│   │   └── polling-service.ts        # Orchestration
│   ├── types.ts                      # TypeScript interfaces
│   ├── database.ts                   # Database schema
│   ├── index.ts                      # Main entry point
│   ├── test-cert.ts                  # Certificate testing
│   └── test-signature.ts             # Signature testing
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## 🧪 Testing

```bash
# Test certificate functionality
npm run test-cert

# Test digital signature functionality
npm run test-signature

# Run in development mode
npm run dev
```

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## ⚠️ Disclaimer

This is a proof-of-concept for educational and research purposes. Use in production at your own risk.
