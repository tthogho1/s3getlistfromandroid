import { Snackbar } from 'react-native-paper';

import { TEST_IDS } from '@/constants/testIds';
import { useSnackbarStore } from '@/stores/snackbarStore';

export function AppSnackbar() {
  const current = useSnackbarStore((s) => s.current);
  const dismiss = useSnackbarStore((s) => s.dismiss);
  return (
    <Snackbar
      testID={TEST_IDS.snackbar}
      visible={current !== null}
      onDismiss={dismiss}
      duration={4000}
    >
      {current?.text ?? ''}
    </Snackbar>
  );
}
