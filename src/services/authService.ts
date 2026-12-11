// Amplify Auth のラッパー（詳細設計 2-2）。今回はログイン状態の判定だけを実装する。
// ログイン、ログアウト、Hub の購読は次の機能追加で実装する。

import { fetchAuthSession } from 'aws-amplify/auth';

import type { AuthState } from '@/types';
import { errorNameOf, logger } from '@/utils/logger';

/** 保存済みトークンがあれば signedIn、なければ guest。例外時も guest にする（SEQ-01） */
export async function getAuthState(): Promise<AuthState> {
  try {
    const session = await fetchAuthSession();
    const idToken = session.tokens?.idToken;
    if (!idToken) return { status: 'guest', email: null };
    const email = idToken.payload.email;
    return { status: 'signedIn', email: typeof email === 'string' ? email : null };
  } catch (e) {
    logger.warn('ログイン状態を取得できないため、ゲストとして扱います', {
      event: 'auth.restoreFailed',
      errorCode: errorNameOf(e),
    });
    return { status: 'guest', email: null };
  }
}
