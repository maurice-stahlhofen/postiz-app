'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface AudioMix {
  audio_volume: number;
  video_volume: number;
}

// Instagram mixes the song itself when the Reel is published, so these are
// starting points that keep a speaking voice understandable.
export const AUDIO_MIX_PRESETS: Array<{
  key: string;
  label: string;
  mix: AudioMix;
}> = [
  { key: 'voice', label: 'Voice', mix: { audio_volume: 20, video_volume: 100 } },
  {
    key: 'balanced',
    label: 'Balanced',
    mix: { audio_volume: 50, video_volume: 100 },
  },
  {
    key: 'music_only',
    label: 'Music only',
    mix: { audio_volume: 100, video_volume: 0 },
  },
];

export const DEFAULT_AUDIO_MIX = AUDIO_MIX_PRESETS[0].mix;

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

// Plays the post's video and the song together with the chosen volumes.
// Volumes follow the sliders live while playing. If the song cannot be
// loaded (expired link, blocked by the CDN) the video still plays and
// songFailed tells the UI to say so.
export const useAudioMixPlayer = (
  videoSrc: string | undefined,
  songSrc: string | undefined,
  mix: Partial<AudioMix> | undefined
) => {
  const video = useRef<HTMLVideoElement | undefined>(undefined);
  const song = useRef<HTMLAudioElement | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [songFailed, setSongFailed] = useState(false);

  const audioVolume = (mix?.audio_volume ?? 100) / 100;
  const videoVolume = (mix?.video_volume ?? 100) / 100;

  const stop = useCallback(() => {
    video.current?.pause();
    song.current?.pause();
    video.current = undefined;
    song.current = undefined;
    setPlaying(false);
  }, []);

  useEffect(() => stop, [videoSrc, songSrc]);

  useEffect(() => {
    if (video.current) {
      video.current.volume = videoVolume;
    }
    if (song.current) {
      song.current.volume = audioVolume;
    }
  }, [audioVolume, videoVolume]);

  const play = useCallback(async () => {
    stop();
    setSongFailed(false);
    if (!videoSrc && !songSrc) {
      return;
    }
    const newVideo = videoSrc ? document.createElement('video') : undefined;
    const newSong = songSrc ? new Audio(songSrc) : undefined;
    if (newVideo) {
      newVideo.src = videoSrc!;
      newVideo.playsInline = true;
      newVideo.volume = videoVolume;
      newVideo.onended = stop;
    }
    if (newSong) {
      newSong.volume = audioVolume;
      if (!newVideo) {
        newSong.onended = stop;
      }
    }
    video.current = newVideo;
    song.current = newSong;
    setPlaying(true);

    const [videoResult, songResult] = await Promise.allSettled([
      newVideo ? newVideo.play() : Promise.resolve(),
      newSong ? newSong.play() : Promise.resolve(),
    ]);
    if (songResult.status === 'rejected') {
      setSongFailed(true);
      song.current = undefined;
    }
    if (
      videoResult.status === 'rejected' &&
      (songResult.status === 'rejected' || !newSong)
    ) {
      stop();
    }
  }, [videoSrc, songSrc, audioVolume, videoVolume, stop]);

  const toggle = useCallback(() => {
    if (playing) {
      stop();
    } else {
      play();
    }
  }, [playing, play, stop]);

  return { playing, songFailed, toggle, stop };
};
