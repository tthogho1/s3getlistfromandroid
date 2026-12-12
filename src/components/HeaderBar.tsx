import { Appbar, Chip } from 'react-native-paper';

import { LABELS } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import type { AuthStatus } from '@/types';

interface Props {
  authStatus: AuthStatus;
  onMenu: () => void;
  /** 渡されたときだけ「上へ」ボタンを表示する（ルート以外のフォルダを表示中） */
  onUp?: () => void;
}

export function HeaderBar({ authStatus, onMenu, onUp }: Props) {
  const signedIn = authStatus === 'signedIn';
  return (
    <Appbar.Header>
      {onUp && (
        <Appbar.BackAction
          testID={TEST_IDS.listUpButton}
          accessibilityLabel={LABELS.up}
          onPress={onUp}
        />
      )}
      <Appbar.Content title={LABELS.appTitle} />
      <Chip
        testID={TEST_IDS.listHeaderBadge}
        compact
        icon={signedIn ? 'account-check' : 'account-outline'}
        style={{ marginRight: 4 }}
      >
        {signedIn ? LABELS.badgeSignedIn : LABELS.badgeGuest}
      </Chip>
      <Appbar.Action
        testID={TEST_IDS.listMenuButton}
        icon="dots-vertical"
        accessibilityLabel={LABELS.menu}
        onPress={onMenu}
      />
    </Appbar.Header>
  );
}
