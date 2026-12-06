/** Opens the screen a reminder points to (content.data.url) when the student taps it. Web: see .web.ts. */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

export function useNotificationTaps(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !last) return;
    const url = last.notification.request.content.data?.url;
    if (url === '/practice' || url === '/classes') router.push(url);
    Notifications.clearLastNotificationResponse();
  }, [ready, last]);
}
