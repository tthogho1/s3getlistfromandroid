// Amplify の初期化（詳細設計 6-1）。ポリフィルはほかの Amplify の import より先に読み込む。
import 'react-native-get-random-values';
import '@aws-amplify/react-native';

import { Amplify } from 'aws-amplify';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';

import {
  OAUTH_SCOPES,
  PLACEHOLDER_BUCKET,
  REDIRECT_SIGN_IN,
  REDIRECT_SIGN_OUT,
} from '@/config/constants';
import { readEnv } from '@/config/env';
import { authStorage } from '@/services/authStorage';
import { logger, stackOf } from '@/utils/logger';

export type ConfigureResult = { ok: true } | { ok: false; missing: string[] };

let configured = false;

export function configureAmplify(): ConfigureResult {
  if (configured) return { ok: true };
  const r = readEnv();
  if (!r.ok) {
    logger.critical('必須の環境変数がありません', {
      event: 'config.envMissing',
      missing: r.missing,
    });
    return r;
  }
  const { env } = r;
  try {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: env.userPoolId,
          userPoolClientId: env.userPoolClientId,
          identityPoolId: env.identityPoolId,
          allowGuestAccess: true,
          loginWith: {
            oauth: {
              domain: env.oauthDomain,
              scopes: OAUTH_SCOPES,
              redirectSignIn: [REDIRECT_SIGN_IN],
              redirectSignOut: [REDIRECT_SIGN_OUT],
              responseType: 'code',
              providers: ['Google'],
            },
          },
        },
      },
      // 既定バケットは仮置き。S3 の呼び出しでは必ず options.bucket を渡す（詳細設計 0 章 #1）
      Storage: { S3: { bucket: PLACEHOLDER_BUCKET, region: env.region } },
    });
    // トークンは AsyncStorage（平文）ではなくセキュアストレージに保存する
    cognitoUserPoolsTokenProvider.setKeyValueStorage(authStorage);
  } catch (e) {
    logger.critical('Amplify の初期化に失敗しました', {
      event: 'config.amplifyFailed',
      stack: stackOf(e),
    });
    throw e;
  }
  configured = true;
  return { ok: true };
}
