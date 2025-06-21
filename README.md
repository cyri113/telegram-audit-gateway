# Telegram Proof POC - TLS Certificate Pinning + Comprehensive Logging

A TypeScript POC for recurring Telegram message polling with TLS certificate pinning and comprehensive proof generation.

## Features

✅ **TLS Certificate Pinning**

- Hardcoded Telegram certificate fingerprint verification
- Certificate verification on every polling request
- Automatic polling stop on certificate mismatch
- Detailed certificate verification logging

✅ **Recurring Polling with Logging**

- Configurable polling interval (default: 5 seconds)
- Unique request ID generation for each poll
- Comprehensive request/response logging
- SHA-256 response hashing
- Offset management to avoid duplicate messages
- SQLite database storage for all activity

✅ **Proof Generation**

- Complete proof records for each polling cycle
- Request → Response linking via request ID
- Certificate verification status tracking
- Exportable JSON proof files
- Session statistics and history

## Project Structure

```
telegram-proof-poc/
├── src/
│   ├── index.ts              # Main entry point
│   ├── telegram-poller.ts    # Core polling with certificate pinning
│   ├── database.ts           # SQLite operations
│   └── types.ts              # TypeScript interfaces
├── certs/
│   └── telegram-cert.pem     # Downloaded certificate (auto-created)
├── package.json
├── tsconfig.json
├── env.example               # Environment variables template
├── proof_database.sqlite     # Auto-created SQLite database
└── README.md
```

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Bot Token

Copy the example environment file and add your bot token:

```bash
cp env.example .env
```

Edit `.env` and add your Telegram bot token:

```
TELEGRAM_BOT_TOKEN=your_actual_bot_token_here
```

### 3. Get Your Bot Token

1. Message [@BotFather](https://t.me/botfather) on Telegram
2. Send `/newbot` to create a new bot
3. Follow the instructions to get your bot token
4. Add the token to your `.env` file

### 4. Run the POC

```bash
# Start polling (runs indefinitely)
npm start

# Or run in development mode
npm run dev
```

## Usage Examples

### Start Polling

```bash
npm start
```

The poller will:

- Download and verify Telegram's current certificate
- Start recurring polling every 5 seconds
- Verify certificate on every request
- Log all activity to SQLite database
- Continue until stopped (Ctrl+C) or certificate verification fails

### Export Proof for Specific Request

```bash
npm run export <request_id>
```

### View Polling History

```bash
npm run history <session_id>
```

## Configuration

### Environment Variables

| Variable              | Default  | Description                      |
| --------------------- | -------- | -------------------------------- |
| `TELEGRAM_BOT_TOKEN`  | Required | Your Telegram bot token          |
| `POLLING_INTERVAL_MS` | 5000     | Polling interval in milliseconds |
| `POLLING_TIMEOUT`     | 30       | Long polling timeout in seconds  |
| `POLLING_LIMIT`       | 100      | Max messages per poll            |

### Certificate Pinning

The POC uses a hardcoded certificate fingerprint for Telegram's API:

```
80:58:CE:C7:28:68:D2:99:42:91:1E:43:06:54:D2:D6:F0:9C:DD:E2:F7:6F:68:A0:8A:EA:0C:15:FB:DB:8C:CD
```

**⚠️ Important**: This fingerprint may change when Telegram renews their certificate. You should update the `PINNED_FINGERPRINT` in `src/telegram-poller.ts` when needed.

## Database Schema

The SQLite database (`proof_database.sqlite`) contains three tables:

### `polling_requests`

- `request_id` (TEXT, PRIMARY KEY)
- `timestamp` (INTEGER)
- `endpoint` (TEXT)
- `offset` (INTEGER)
- `limit_count` (INTEGER)
- `timeout` (INTEGER)

### `polling_responses`

- `request_id` (TEXT, FOREIGN KEY)
- `response_timestamp` (INTEGER)
- `status_code` (INTEGER)
- `update_count` (INTEGER)
- `next_offset` (INTEGER)
- `response_hash` (TEXT)
- `cert_verified` (BOOLEAN)
- `cert_fingerprint` (TEXT)
- `full_updates` (TEXT, JSON)

### `polling_sessions`

- `session_id` (TEXT, PRIMARY KEY)
- `start_timestamp` (INTEGER)
- `end_timestamp` (INTEGER)
- `total_polls` (INTEGER)
- `total_messages_received` (INTEGER)
- `bot_token_hash` (TEXT)

## Proof Format

Each polling cycle generates a proof with the following structure:

```json
{
  "exportTimestamp": 1703123456789,
  "proof": {
    "requestId": "uuid-here",
    "pollRequest": {
      "requestId": "uuid-here",
      "timestamp": 1703123456789,
      "endpoint": "https://api.telegram.org/bot<token>/getUpdates",
      "offset": 123,
      "limit": 100,
      "timeout": 30
    },
    "pollResponse": {
      "requestId": "uuid-here",
      "responseTimestamp": 1703123456789,
      "statusCode": 200,
      "updates": [...],
      "updateCount": 5,
      "responseHash": "sha256-hash-here",
      "certVerified": true,
      "certFingerprint": "A5:74:0C:8A:CF:5C:FC:40:78:B6:3E:62:92:2C:CA:1D:4C:29:0B:BB",
      "nextOffset": 128
    },
    "messagesReceived": 5
  },
  "metadata": {
    "version": "1.0.0",
    "exportFormat": "JSON",
    "certificatePinning": true
  }
}
```

## Security Features

### Certificate Pinning

- Verifies Telegram's certificate fingerprint on every request
- Stops polling immediately if certificate doesn't match
- Prevents man-in-the-middle attacks
- Logs all certificate verification attempts

### Request Tracking

- Unique request ID for each poll
- Complete request/response logging
- SHA-256 hashing of responses
- Timestamp tracking for audit trails

### Database Security

- Bot token stored as SHA-256 hash only
- All sensitive data hashed before storage
- SQL injection prevention with parameterized queries
- **Endpoint URLs sanitized** - bot tokens replaced with `<BOT_TOKEN>` placeholder

## Troubleshooting

### Certificate Verification Fails

If you see "Certificate pinning failed" errors:

1. Check if Telegram has renewed their certificate
2. Update the `PINNED_FINGERPRINT` in `src/telegram-poller.ts`
3. Run the POC to download the new certificate info

### Bot Token Issues

- Ensure your bot token is correct
- Check that the bot is active and not blocked
- Verify the token format: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`

### Database Issues

- The SQLite database is auto-created
- Check file permissions in the project directory
- Delete `proof_database.sqlite` to reset the database

## Development

### Build

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

### Clean Build

```bash
npm run clean
npm run build
```

## Dependencies

- **node-fetch**: HTTP requests with certificate pinning
- **sqlite3**: Database storage
- **uuid**: Unique ID generation
- **dotenv**: Environment variable management
- **TypeScript**: Type safety and compilation

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Security Notes

- This is a POC for educational purposes
- Certificate fingerprints should be updated regularly
- Production use requires additional security measures
- Always verify certificate fingerprints from official sources
