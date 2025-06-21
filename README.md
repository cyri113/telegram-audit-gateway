# Telegram Verification POC

A TypeScript proof-of-concept for recurring Telegram message polling with **TLS certificate pinning**, **digital signatures**, and **audit-only pipeline architecture** for maximum privacy and security.

## 🏗️ Architecture Overview

This POC implements a **secure data pipeline** that acts as a verification gateway with **audit-only storage**:

- **🔐 Security**: TLS certificate pinning, digital signatures, request/response verification
- **🔄 Pipeline**: Passes full data to downstream services while storing only audit data locally
- **📊 Privacy**: Stores only security proofs and audit records, **no personal message content**
- **🔍 Audit**: Comprehensive logging and proof generation for compliance
- **⚡ Scalable**: Service-oriented architecture with dependency injection

## 🚀 Features

### Core Security

- **TLS Certificate Pinning**: Verifies Telegram's SSL certificate fingerprint
- **Digital Signatures**: RSA-SHA256 signatures on all proofs
- **Request/Response Tracking**: Unique IDs, timestamps, and hashes
- **Offset Management**: Reliable message polling with no duplicates

### Pipeline Architecture

- **Data Pipeline**: Passes full Telegram data to downstream services
- **Audit-Only Storage**: Stores only security proofs locally
- **Downstream Integration**: Configurable endpoints for processing services
- **Error Handling**: Graceful failure handling and retry logic

### Privacy & Compliance

- **Privacy by Design**: No personal data stored locally
- **Audit Trails**: Complete verification records for compliance
- **Data Minimization**: Only essential security data retained
- **Single Database**: All audit data in one `audit_database.sqlite`

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/cyri113/telegram-audit-gateway.git
cd telegram-audit-gateway

# Install dependencies
npm install

# Set up environment variables
cp env.example .env
# Edit .env with your Telegram bot token
```

## ⚙️ Configuration

Create a `.env` file with your Telegram bot token:

```env
TELEGRAM_BOT_TOKEN=your_bot_token_here
```

## 🚀 Usage

### Start Polling with Audit-Only Architecture

```bash
npm start
```

This starts the polling service with:

- Certificate pinning verification
- Digital signature generation
- Pipeline processing to downstream services
- Audit-only storage (no personal data)
- Comprehensive logging

### Demo Pipeline Architecture

```bash
npm run demo-pipeline
```

Demonstrates the pipeline architecture with mock downstream services.

### Export and Audit Commands

```bash
# Export audit record for a specific request
npm run export-audit <request-id>

# Show recent audit records
npm run audit [limit]
```

### Test Commands

```bash
# Test certificate pinning
npm run test-cert

# Test digital signatures
npm run test-signature
```

## 🏗️ Service Architecture

The application uses a service-oriented architecture with dependency injection:

### Core Services

- **CertificateService**: TLS certificate pinning and verification
- **TelegramApiService**: Telegram Bot API communication
- **ProofService**: Request/response proof generation
- **SignatureService**: Digital signature generation and verification

### Pipeline Services

- **DataPipelineService**: Orchestrates data flow to downstream services
- **MinimalAuditService**: Stores audit records with digital signatures
- **PollingService**: Main polling orchestration with pipeline integration

## 🔄 Pipeline Flow

1. **Poll Telegram API** with certificate verification
2. **Generate Security Proof** with digital signature
3. **Process Through Pipeline**:
   - Pass full data to downstream services
   - Store audit record with signature locally
   - Handle errors and retries
4. **Update Offset** for next poll
5. **Log Results** for monitoring

## 📊 Data Storage

### Local Storage (Audit-Only)

- **Audit Records**: Security proofs, timestamps, hashes, digital signatures
- **Session Data**: Polling session metadata
- **Downstream Status**: Success/failure tracking

### Downstream Services (Full Data)

- **Message Content**: Complete Telegram updates
- **User Data**: Full user information
- **Media**: Files, photos, documents

## 🔐 Security Features

### Certificate Pinning

- Downloads and verifies Telegram's SSL certificate
- Stores certificate fingerprint for verification
- Rejects connections with mismatched certificates

### Digital Signatures

- RSA-SHA256 signatures on all proofs
- Public/private key pair generation
- Signature verification for integrity

### Request Tracking

- Unique request IDs for each poll
- Timestamp tracking and validation
- Response hash verification

## 📈 Monitoring and Logging

The service provides comprehensive logging:

```
🚀 Starting recurring Telegram polling with audit-only architecture...
📡 Polling every 5000ms
⏱️  Long polling timeout: 30s
📨 Max messages per poll: 100
🔐 Certificate pinning is enabled
🔏 Digital signatures are enabled
🔄 Pipeline architecture is enabled
📊 Audit-only storage is enabled
📡 Downstream services will receive full data

📨 [req-123] Received 5 messages
🔒 Certificate verified: ✅
🔄 Pipeline processing: ✅
📊 Audit stored: ✅
📡 Downstream services: 3 successful
```

## 🔧 Development

### Project Structure

```
src/
├── services/           # Service layer
│   ├── certificate-service.ts
│   ├── telegram-api-service.ts
│   ├── proof-service.ts
│   ├── signature-service.ts
│   ├── data-pipeline-service.ts
│   ├── minimal-audit-service.ts
│   └── polling-service.ts
├── types.ts           # TypeScript type definitions
├── index.ts           # Main entry point
└── demo-pipeline.ts   # Pipeline demonstration
```

### Building

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

## 📋 Environment Variables

| Variable             | Description             | Required |
| -------------------- | ----------------------- | -------- |
| `TELEGRAM_BOT_TOKEN` | Your Telegram bot token | Yes      |

## 🔒 Security Considerations

- **Bot Token**: Never commit your bot token to version control
- **Certificate Pinning**: Protects against MITM attacks
- **Digital Signatures**: Ensures data integrity and non-repudiation
- **Audit-Only Storage**: Reduces data breach impact
- **Pipeline Architecture**: Separates concerns and improves security

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📞 Support

For questions or issues, please open an issue on GitHub.
