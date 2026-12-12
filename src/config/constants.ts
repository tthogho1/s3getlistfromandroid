// 固定のパラメータ（詳細設計 5-1）

/** ルートのフォルダのパス */
export const ROOT_PREFIX = '';
export const LIST_INITIAL_RENDER = 50;
export const UPLOAD_CONCURRENCY = 2;
export const DOWNLOAD_CONCURRENCY = 1;
export const PRESIGN_EXPIRES_SEC = 900;
export const PROGRESS_INTERVAL_MS = 250;
export const OAUTH_SCOPES = ['openid', 'email', 'profile'];
export const REDIRECT_SIGN_IN = 's3access://callback/';
export const REDIRECT_SIGN_OUT = 's3access://signout/';
/** Amplify.configure 用の仮のバケット名。S3 呼び出しでは必ず options.bucket を渡す（詳細設計 0 章 #1） */
export const PLACEHOLDER_BUCKET = 's3access-placeholder';
export const SETTINGS_STORAGE_KEY = 's3access.settings.v1';
export const SECURE_CHUNK_SIZE = 1800;
export const FILE_ROW_HEIGHT = 72;
