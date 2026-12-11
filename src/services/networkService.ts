// 接続状態の取得（エラー分類の判定材料）

import NetInfo from '@react-native-community/netinfo';

/** 判定できないときは null（分類では「未接続」とみなさない） */
export async function isConnected(): Promise<boolean | null> {
  try {
    const state = await NetInfo.fetch();
    return state.isConnected;
  } catch {
    return null;
  }
}
