# Service-Oriented Architecture

## 🏗️ Architecture Overview

The Telegram Proof POC has been restructured into a clean, service-oriented architecture with clear separation of concerns and dependency injection.

## 📊 Service Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Main Application                        │
│                         (index.ts)                            │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PollingService                              │
│              (Orchestrates the entire flow)                    │
└─────┬───────────────┬───────────────┬───────────────┬───────────┘
      │               │               │               │
      ▼               ▼               ▼               ▼
┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│Certificate  │ │TelegramApi  │ │ProofService │ │Database     │
│Service      │ │Service      │ │             │ │Service      │
│             │ │             │ │             │ │             │
│• Download   │ │• HTTP       │ │• Generate   │ │• SQLite     │
│  certs      │ │  requests   │ │  proofs     │ │  operations │
│• Verify     │ │• Certificate│ │• Hash       │ │• Store      │
│  pinning    │ │  pinning    │ │  responses  │ │  requests   │
│• Extract    │ │• API calls  │ │• Offset     │ │• Store      │
│  fingerprints│ │• Sanitize   │ │  management │ │  responses  │
└─────────────┘ │  endpoints  │ │• Validation │ │• Export     │
                └─────────────┘ └─────────────┘ │  proofs     │
                                                └─────────────┘
```

## 🔧 Service Responsibilities

### 1. **CertificateService** 🔐

**Purpose**: Handle all certificate-related operations

**Responsibilities**:

- Download Telegram certificates
- Verify certificate fingerprints
- Extract certificate information
- Manage pinned fingerprints

**Key Methods**:

```typescript
downloadTelegramCertificate(): Promise<CertificateInfo>
verifyCertificate(cert: any): Error | undefined
getPinnedFingerprint(): string
updatePinnedFingerprint(newFingerprint: string): void
```

### 2. **TelegramApiService** 📡

**Purpose**: Handle all Telegram API communication

**Responsibilities**:

- Make HTTP requests to Telegram API
- Implement certificate pinning
- Handle API responses
- Sanitize endpoints (remove tokens)

**Key Methods**:

```typescript
pollUpdates(config: PollingConfig, offset: number): Promise<PollResponse>
testConnection(botToken: string): Promise<boolean>
getSanitizedEndpoint(): string
```

### 3. **ProofService** 📄

**Purpose**: Handle proof generation and validation

**Responsibilities**:

- Generate unique request IDs
- Create polling cycle proofs
- Calculate response hashes
- Manage update offsets
- Validate proofs

**Key Methods**:

```typescript
generateRequestId(): string
createPollingCycleProof(request: PollRequest, response: PollResponse): PollingCycleProof
generateResponseHash(updates: any[]): string
calculateNextOffset(updates: any[]): number
validateProof(proof: PollingCycleProof): boolean
```

### 4. **DatabaseService** 🗄️

**Purpose**: Handle all database operations

**Responsibilities**:

- Initialize database tables
- Store polling requests and responses
- Manage polling sessions
- Export proofs
- Retrieve polling history

**Key Methods**:

```typescript
startPollingSession(sessionId: string, botTokenHash: string): void
storePollRequest(request: PollRequest): void
storePollResponse(response: PollResponse): void
exportPollingProof(requestId: string): Promise<string>
getPollingHistory(sessionId: string): Promise<PollingCycleProof[]>
```

### 5. **PollingService** 🔄

**Purpose**: Orchestrate the entire polling process

**Responsibilities**:

- Coordinate all other services
- Manage polling lifecycle
- Handle errors and security alerts
- Provide session management

**Key Methods**:

```typescript
startPolling(config: PollingConfig): Promise<void>
stopPolling(): Promise<void>
performSinglePoll(config: PollingConfig): Promise<PollingCycleProof>
getSessionId(): string
isCurrentlyPolling(): boolean
```

## 🔄 Data Flow

### Single Polling Cycle:

```
1. PollingService.performSinglePoll()
   ↓
2. ProofService.generateRequestId()
   ↓
3. DatabaseService.storePollRequest()
   ↓
4. TelegramApiService.pollUpdates()
   ↓
5. CertificateService.verifyCertificate()
   ↓
6. ProofService.generateResponseHash()
   ↓
7. ProofService.calculateNextOffset()
   ↓
8. DatabaseService.storePollResponse() (if messages)
   ↓
9. ProofService.createPollingCycleProof()
   ↓
10. ProofService.validateProof()
```

## 🎯 Benefits of Service Architecture

### **1. Separation of Concerns**

- Each service has a single, well-defined responsibility
- Easy to understand and maintain
- Clear boundaries between different functionalities

### **2. Testability**

- Services can be unit tested independently
- Easy to mock dependencies
- Isolated testing of certificate verification, API calls, etc.

### **3. Reusability**

- Services can be reused in different contexts
- CertificateService could be used for other APIs
- DatabaseService could be extended for different storage backends

### **4. Maintainability**

- Changes to one service don't affect others
- Easy to add new features or modify existing ones
- Clear dependency relationships

### **5. Scalability**

- Services can be easily extended or replaced
- Could easily add caching, retry logic, etc.
- Database service could be swapped for different databases

## 🔧 Dependency Injection

The architecture uses dependency injection for loose coupling:

```typescript
// Services are injected into PollingService
const pollingService = new PollingService(
  certificateService, // Injected
  telegramApiService, // Injected
  proofService, // Injected
  databaseService // Injected
);
```

This allows for:

- Easy testing with mock services
- Flexible service composition
- Runtime service replacement

## 🚀 Usage Examples

### **Starting Polling**:

```typescript
const pollingService = new PollingService(
  certificateService,
  telegramApiService,
  proofService,
  databaseService
);

await pollingService.startPolling(config);
```

### **Testing Certificate**:

```typescript
const certificateService = new CertificateService();
const certInfo = await certificateService.downloadTelegramCertificate();
console.log(`Fingerprint: ${certInfo.fingerprint}`);
```

### **Exporting Proof**:

```typescript
const databaseService = new DatabaseService();
const proofJson = await databaseService.exportPollingProof(requestId);
console.log(proofJson);
```

## 🔮 Future Enhancements

### **Potential Service Extensions**:

1. **CachingService**: Cache certificates and API responses
2. **MetricsService**: Track performance and usage statistics
3. **NotificationService**: Send alerts for certificate changes
4. **ConfigService**: Manage configuration and environment variables
5. **LoggingService**: Centralized logging with different levels
6. **RetryService**: Handle API failures with exponential backoff

### **Service Communication Patterns**:

- Event-driven communication between services
- Service discovery and health checks
- Circuit breaker patterns for API resilience
- Message queues for async processing

This service-oriented architecture provides a solid foundation for building a robust, maintainable, and scalable Telegram polling system with comprehensive proof generation and certificate pinning security.
