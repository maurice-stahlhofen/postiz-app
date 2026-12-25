'use client';

import React, {
  FC,
  PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import {
  AUDIO_MIX_PRESETS,
  AudioMix,
  DEFAULT_AUDIO_MIX,
  useSongMix,
} from '@gitroom/frontend/components/launches/helpers/use.song.mix';

const BARS = 120;

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(
    2,
    '0'
  )}`;

// loudest sample of every bar, 0 to 1
const getPeaks = (buffer: AudioBuffer) => {
  const samples = buffer.getChannelData(0);
  const size = Math.max(1, Math.floor(samples.length / BARS));
  const peaks = Array.from({ length: BARS }, (_, bar) => {
    let peak = 0;
    for (let i = bar * size; i < (bar + 1) * size; i += 50) {
      peak = Math.max(peak, Math.abs(samples[i] || 0));
    }
    return peak;
  });
  const max = Math.max(...peaks, 0.01);
  return peaks.map((p) => p / max);
};

// Adds a song of the user to a video: choose the file, slide to the part that
// should play and set the volumes. The result is saved as a new video.
export const SongMixComponent: FC<{
  media: { id: string; path: string };
  onClose: () => void;
  onSelect: (media: { id: string; path: string }) => void;
}> = ({ media, onClose, onSelect }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const video = useRef<HTMLVideoElement>(null);
  const wave = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | undefined>();
  const [song, setSong] = useState<ArrayBuffer | undefined>();
  const [start, setStart] = useState(0);
  const [mix, setMix] = useState<AudioMix>(DEFAULT_AUDIO_MIX);
  const [length, setLength] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);
  const { buffer, failed, unlock } = useSongMix(
    video,
    media.path,
    song,
    mix,
    start
  );
  const duration = buffer?.duration || 0;

  useEffect(() => {
    setPeaks(buffer ? getPeaks(buffer) : []);
  }, [buffer]);

  const chooseFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const chosen = e.target.files?.[0];
      if (!chosen) {
        return;
      }
      if (chosen.size > 30 * 1024 * 1024) {
        toaster.show(
          t('song_too_large', 'The song can have up to 30 MB'),
          'warning'
        );
        return;
      }
      video.current?.pause();
      setStart(0);
      setFile(chosen);
      setSong(await chosen.arrayBuffer());
    },
    [t, toaster]
  );

  const changeStart = useCallback(
    (seconds: number) =>
      setStart(
        Math.round(Math.min(Math.max(0, seconds), Math.max(0, duration - 1)) * 10) /
          10
      ),
    [duration]
  );

  // tap or drag on the wave to move the part that plays
  const drag = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.type === 'pointermove' && !e.buttons) {
        return;
      }
      const box = wave.current!.getBoundingClientRect();
      changeStart(
        ((e.clientX - box.left) / box.width) * duration -
          Math.min(length, duration) / 2
      );
    },
    [changeStart, duration, length]
  );

  const toggle = useCallback(async () => {
    if (!video.current) {
      return;
    }
    if (!video.current.paused) {
      video.current.pause();
      return;
    }
    unlock();
    video.current.currentTime = 0;
    try {
      await video.current.play();
    } catch (err) {
      setPlaying(false);
    }
  }, [unlock]);

  const save = useCallback(async () => {
    if (!file) {
      return;
    }
    video.current?.pause();
    setSaving(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('start', String(start));
      body.append('audio_volume', String(mix.audio_volume));
      body.append('video_volume', String(mix.video_volume));
      const response = await fetch(`/media/${media.id}/music`, {
        method: 'POST',
        body,
      });
      const saved = await response.json();
      if (!response.ok || !saved?.path) {
        throw new Error(
          typeof saved?.message === 'string' ? saved.message : undefined
        );
      }
      onSelect(saved);
      onClose();
    } catch (err: any) {
      toaster.show(
        err?.message || t('song_mix_failed', 'Could not add the music'),
        'warning'
      );
      setSaving(false);
    }
  }, [file, start, mix, media.id, onSelect, onClose, t, toaster]);

  const percent = (seconds: number) =>
    duration ? `${Math.min(100, (seconds / duration) * 100)}%` : '0%';

  return (
    <div className="flex flex-col gap-[16px] w-full max-w-[420px] mx-auto">
      <div
        className="relative mx-auto w-full max-w-[200px] mobile:max-w-[max(110px,calc((100dvh-540px)*9/16))] aspect-[9/16] bg-black rounded-[16px] overflow-hidden cursor-pointer"
        onClick={toggle}
      >
        <video
          ref={video}
          src={media.path}
          playsInline={true}
          className="absolute inset-0 w-full h-full object-contain"
          onLoadedMetadata={(e) => setLength(e.currentTarget.duration || 0)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-[48px] h-[48px] rounded-full bg-black/50 flex items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="white">
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
          </div>
        )}
      </div>

      <label className="h-[44px] px-[16px] flex items-center justify-center cursor-pointer border-newTableBorder border rounded-[8px] text-[14px]">
        <span className="truncate">
          {file?.name || t('choose_song', 'Choose a music file')}
        </span>
        <input
          type="file"
          accept="audio/*,.mp3,.m4a,.wav"
          className="hidden"
          onChange={chooseFile}
        />
      </label>

      {!file && (
        <div className="text-[12px] text-[#A3A3A3] text-center">
          {t(
            'song_rights_hint',
            'Only use music you have the rights to. Songs from the Instagram library are added in the channel settings instead and always start at 0:00.'
          )}
        </div>
      )}
      {failed && (
        <div className="text-[12px] text-red-400 text-center">
          {t('song_unreadable', 'This file could not be read as music')}
        </div>
      )}

      {!!buffer && (
        <>
          <div className="flex flex-col gap-[6px]">
            <div className="flex justify-between text-[12px]">
              <span>
                {t('song_starts_at', 'Starts at')}{' '}
                <strong>{formatTime(start)}</strong>
              </span>
              <span className="opacity-70">{formatTime(duration)}</span>
            </div>
            <div
              ref={wave}
              className="relative h-[56px] flex items-center gap-[1px] cursor-pointer touch-none select-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag(e);
              }}
              onPointerMove={drag}
            >
              {peaks.map((peak, index) => (
                <div
                  key={index}
                  className="flex-1 bg-textColor opacity-40 rounded-[1px]"
                  style={{ height: `${Math.max(6, peak * 100)}%` }}
                />
              ))}
              <div
                className="absolute inset-y-0 border-2 border-[#FC69FF] bg-[#FC69FF]/20 rounded-[6px] pointer-events-none"
                style={{
                  left: percent(start),
                  width: percent(Math.min(length || 1, duration - start)),
                }}
              />
            </div>
            <input
              type="range"
              aria-label={t('song_starts_at', 'Starts at')}
              min={0}
              max={Math.max(0, Math.floor(duration - 1))}
              step={0.5}
              value={start}
              onChange={(e) => changeStart(+e.target.value)}
            />
          </div>

          {(
            [
              ['audio_volume', t('instagram_mix_music', 'Music')],
              ['video_volume', t('instagram_mix_video', 'Video')],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-[8px] text-[13px]">
              <span className="w-[44px]">{label}</span>
              <input
                type="range"
                min={0}
                max={100}
                className="flex-1 min-w-0"
                value={mix[key]}
                onChange={(e) => setMix({ ...mix, [key]: +e.target.value })}
              />
              <span className="w-[28px] text-end">{mix[key]}</span>
            </label>
          ))}
          <div className="flex flex-wrap justify-center gap-[6px]">
            {AUDIO_MIX_PRESETS.map((preset) => (
              <div
                key={preset.key}
                className={clsx(
                  'h-[32px] px-[12px] inline-flex items-center cursor-pointer border rounded-[8px] text-[12px]',
                  mix.audio_volume === preset.mix.audio_volume &&
                    mix.video_volume === preset.mix.video_volume
                    ? 'border-textColor'
                    : 'border-newTableBorder opacity-70 hover:opacity-100'
                )}
                onClick={() => setMix(preset.mix)}
              >
                {t(`instagram_audio_preset_${preset.key}`, preset.label)}
              </div>
            ))}
          </div>
          <Button onClick={save} loading={saving} className="rounded-[8px]">
            {t('add_music_to_video', 'Add music to the video')}
          </Button>
        </>
      )}
    </div>
  );
};
