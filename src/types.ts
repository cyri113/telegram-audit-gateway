export interface PollingConfig {
  botToken: string;
  intervalMs: number;
  timeout: number;
  limit: number;
}

export interface PollRequest {
  requestId: string;
  timestamp: number;
  endpoint: string;
  offset: number;
  limit: number;
  timeout: number;
}

export interface PollResponse {
  requestId: string;
  responseTimestamp: number;
  statusCode: number;
  updates: any[];
  updateCount: number;
  responseHash: string;
  certVerified: boolean;
  certFingerprint: string;
  nextOffset: number;
}

export interface PollingCycleProof {
  requestId: string;
  pollRequest: PollRequest;
  pollResponse: PollResponse;
  messagesReceived: number;
}

export interface PollingSession {
  sessionId: string;
  startTimestamp: number;
  endTimestamp?: number;
  totalPolls: number;
  totalMessagesReceived: number;
  botTokenHash: string;
}

export interface CertificateInfo {
  fingerprint: string;
  subject: string;
  issuer: string;
  validFrom: Date;
  validTo: Date;
}

export interface TelegramUpdate {
  update_id: number;
  message?: any;
  edited_message?: any;
  channel_post?: any;
  edited_channel_post?: any;
  inline_query?: any;
  chosen_inline_result?: any;
  callback_query?: any;
  shipping_query?: any;
  pre_checkout_query?: any;
  poll?: any;
  poll_answer?: any;
  my_chat_member?: any;
  chat_member?: any;
  chat_join_request?: any;
} 