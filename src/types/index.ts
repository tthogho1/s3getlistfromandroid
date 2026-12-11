// 共通の型（詳細設計 2-1 / 2-2）

export type AuthStatus = 'initializing' | 'guest' | 'signedIn';
export type ListStatus = 'idle' | 'loading' | 'refreshing' | 'success' | 'error' | 'bucketNotSet';
export type FetchMode = 'initial' | 'refresh';
export type UploadStatus = 'pending' | 'running' | 'done' | 'failed' | 'canceled';
export type DownloadStatus = 'pending' | 'running';

export type AppErrorType =
  | 'NETWORK'
  | 'AUTH_EXPIRED'
  | 'ACCESS_DENIED'
  | 'BUCKET_NOT_FOUND'
  | 'OBJECT_NOT_FOUND'
  | 'CANCELED'
  | 'STORAGE_FULL'
  | 'STORAGE_PERMISSION_DENIED'
  | 'BUCKET_NOT_SET'
  | 'SIGN_IN_CANCELED'
  | 'SIGN_IN_FAILED'
  | 'UNSUPPORTED_PLATFORM'
  | 'UNKNOWN';

export interface FileItem {
  key: string;
  name: string;
  size: number;
  lastModified: Date;
}

export interface BucketSettings {
  guestBucket: string;
  userBucket: string;
}

export interface BucketRef {
  bucketName: string;
  region: string;
}

export interface AuthState {
  status: Exclude<AuthStatus, 'initializing'>;
  email: string | null;
}
