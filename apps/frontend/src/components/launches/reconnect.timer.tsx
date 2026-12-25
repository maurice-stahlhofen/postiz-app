'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { useInterval } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

const HOUR = 60 * 60 * 1000;

// How long the login of a channel still works: green, yellow with the hours
// left during the last two days, red when it is over
export const ReconnectTimer: FC<{ reconnectAt?: string }> = ({
  reconnectAt,
}) => {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  const { start, stop } = useInterval(() => setNow(Date.now()), 60 * 1000);

  useEffect(() => {
    start();
    return stop;
  }, []);

  if (!reconnectAt) {
    return null;
  }

  const left = new Date(reconnectAt).getTime() - now;
  const hours = Math.ceil(left / HOUR);
  const expired = left <= 0;
  const soon = !expired && left <= 48 * HOUR;

  return (
    <div
      className="flex items-center gap-[4px] text-[11px] shrink-0"
      data-tooltip-id="tooltip"
      data-tooltip-content={
        expired
          ? t('login_expired', 'The login has expired, reconnect the channel')
          : t(
              'login_expires',
              'Reconnect this channel before {{date}}',
              { date: new Date(reconnectAt).toLocaleString() }
            )
      }
    >
      <span
        className={clsx(
          'w-[8px] h-[8px] rounded-full',
          expired ? 'bg-red-500' : soon ? 'bg-yellow-400' : 'bg-green-500'
        )}
      />
      {soon && <span>{t('hours_left', '{{hours}} h', { hours })}</span>}
      {expired && <span>{t('expired', 'Expired')}</span>}
    </div>
  );
};
