'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Slider } from '@gitroom/react/form/slider';

interface Preferences {
  aiDraftOnly: boolean;
  reconnectTimer: boolean;
  writingStyle: string | null;
}

export const usePreferences = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/settings/preferences')).json();
  }, []);

  return useSWR<Preferences>('preferences', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

const PreferencesComponent: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, isLoading, mutate } = usePreferences();

  const [style, setStyle] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStyle(data?.writingStyle || '');
  }, [data?.writingStyle]);

  const save = useCallback(
    async (preferences: Partial<Preferences>) => {
      const response = await fetch('/settings/preferences', {
        method: 'POST',
        body: JSON.stringify(preferences),
      });
      if (!response.ok) {
        toaster.show(
          t('settings_not_saved', 'Could not save the settings'),
          'warning'
        );
        return;
      }
      mutate(await response.json(), { revalidate: false });
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    [mutate, t]
  );

  const change = useCallback(
    (key: 'aiDraftOnly' | 'reconnectTimer') => (value: 'on' | 'off') =>
      save({ [key]: value === 'on' }),
    [save]
  );

  const saveStyle = useCallback(async () => {
    setSaving(true);
    await save({ writingStyle: style.trim() });
    setSaving(false);
  }, [save, style]);

  if (isLoading || !data) {
    return null;
  }

  return (
    <div className="my-[16px] mt-[16px] bg-sixth border-fifth border rounded-[4px] p-[24px] flex flex-col gap-[24px]">
      <div className="mt-[4px]">
        {t('channels_and_ai', 'Channels & AI assistants')}
      </div>
      {(
        [
          [
            'reconnectTimer',
            t('reconnect_timer', 'YouTube 7-day timer'),
            t(
              'reconnect_timer_description',
              'Shows on the channel when it has to be reconnected. Turn it off once your Google app is in production.'
            ),
          ],
          [
            'aiDraftOnly',
            t('ai_draft_only', 'AI assistants only create drafts'),
            t(
              'ai_draft_only_description',
              'Claude and other connected assistants can prepare and change drafts, but not schedule, publish or delete scheduled posts.'
            ),
          ],
        ] as const
      ).map(([key, title, description]) => (
        <div key={key} className="flex items-center justify-between gap-[24px]">
          <div className="flex flex-col flex-1">
            <div className="text-[14px]">{title}</div>
            <div className="text-[12px] text-customColor18">{description}</div>
          </div>
          <Slider
            value={data[key] ? 'on' : 'off'}
            onChange={change(key)}
            fill={true}
          />
        </div>
      ))}
      <div className="flex flex-col gap-[12px]">
        <div className="flex flex-col">
          <div className="text-[14px]">{t('writing_style', 'My style')}</div>
          <div className="text-[12px] text-customColor18">
            {t(
              'writing_style_description',
              'Claude and other connected assistants read this before they write a post for you.'
            )}
          </div>
        </div>
        <textarea
          value={style}
          maxLength={3000}
          onChange={(e) => setStyle(e.target.value)}
          placeholder={t(
            'writing_style_placeholder',
            'For example: Spanish, friendly and motivating, short sentences. At most 3 emojis. Always end with "Escríbeme PLAN por DM". Never promise medical results.'
          )}
          className="w-full min-h-[140px] p-[12px] text-[14px] rounded-[8px] bg-newBgColorInner border border-newTableBorder outline-none text-textColor placeholder-textColor/50"
        />
        <div>
          <Button
            onClick={saveStyle}
            loading={saving}
            disabled={style.trim() === (data.writingStyle || '')}
            className="rounded-[8px]"
          >
            {t('save', 'Save')}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default PreferencesComponent;
