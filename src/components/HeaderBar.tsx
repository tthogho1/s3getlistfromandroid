import { Appbar, Chip } from 'react-native-paper';

import { LABELS } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import type { AuthStatus } from '@/types';

interface Props {
  authStatus: AuthStatus;
  onMenu: () => void;
}

export function HeaderBar({ authStatus, onMenu }: Props) {
  const signedIn = authStatus === 'signedIn';
  return (
    <Appbar.Header>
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
