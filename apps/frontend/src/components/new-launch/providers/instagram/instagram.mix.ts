'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import {
  AudioMix,
  DEFAULT_AUDIO_MIX,
} from '@gitroom/frontend/components/launches/helpers/use.song.mix';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';

const storageKey = (integrationId?: string) =>
  `postiz.instagram.audioMix.${integrationId || 'default'}`;

const clamp = (value: unknown) => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.min(100, Math.max(0, Math.round(num))) : undefined;
};

// Remembers the last mix per channel in this browser. Storage can be missing
// or blocked (private mode), so every access is guarded.
export const loadAudioMix = (integrationId?: string): AudioMix => {
  try {
    const raw = window.localStorage.getItem(storageKey(integrationId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const audio_volume = clamp(parsed?.audio_volume);
      const video_volume = clamp(parsed?.video_volume);
      if (audio_volume !== undefined && video_volume !== undefined) {
        return { audio_volume, video_volume };
      }
    }
  } catch (err) {
    // fall back to the default
  }
  return { ...DEFAULT_AUDIO_MIX };
};

export const saveAudioMix = (integrationId: string | undefined, mix: AudioMix) => {
  try {
    window.localStorage.setItem(storageKey(integrationId), JSON.stringify(mix));
  } catch (err) {
    // not critical
  }
};

// The song comes through our own backend, the browser can't load it from Meta
export const useSongPreview = (songId?: string) => {
  const { integration } = useIntegration();
  const customFunc = useCustomProviderFunction();
  const load = useCallback(async (): Promise<ArrayBuffer> => {
    const song = await customFunc.get('audioPreview', { id: songId });
    if (!song?.content) {
      throw new Error(song?.error || 'failed');
    }
    return Uint8Array.from(atob(song.content), (c) => c.charCodeAt(0)).buffer;
  }, [songId, customFunc.get]);
  return useSWR(
    songId && integration?.id
      ? `instagram-song-${integration.id}-${songId}`
      : null,
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      shouldRetryOnError: false,
    }
  );
};
