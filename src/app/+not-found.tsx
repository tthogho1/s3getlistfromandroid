// 未定義のディープリンクは一覧へ戻す（詳細設計 6-3）
import { Redirect, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { logger } from '@/utils/logger';

export default function NotFoundScreen() {
  const pathname = usePathname();
  useEffect(() => {
    logger.warn('未定義のパスを開いたため、一覧へ戻します', {
      event: 'route.notFound',
      path: pathname,
    });
  }, [pathname]);
  return <Redirect href="/" />;
}
