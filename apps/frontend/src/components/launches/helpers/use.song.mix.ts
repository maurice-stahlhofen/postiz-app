'use client';

import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

export interface AudioMix {
  audio_volume: number;
  video_volume: number;
}

// Starting points that keep a speaking voice understandable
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

const isSameOrigin = (src: string) => {
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch (err) {
    return false;
  }
};

// Plays the song along with the video. The volumes go through Web Audio
// because iPhones ignore the volume property of video and audio elements.
export const useSongMix = (
  video: RefObject<HTMLVideoElement | null>,
  src: string,
  song: ArrayBuffer | undefined,
  mix: AudioMix,
  // the second of the song that plays when the video starts
  start = 0
) => {
  const context = useRef<AudioContext | undefined>(undefined);
  const songGain = useRef<GainNode | undefined>(undefined);
  const videoGain = useRef<GainNode | undefined>(undefined);
  const source = useRef<AudioBufferSourceNode | undefined>(undefined);
  const [buffer, setBuffer] = useState<AudioBuffer | undefined>();
  const [failed, setFailed] = useState(false);

  const getContext = useCallback(() => {
    if (!context.current) {
      context.current = new AudioContext();
      songGain.current = context.current.createGain();
      songGain.current.connect(context.current.destination);
    }
    return context.current;
  }, []);

  const stopSong = useCallback(() => {
    source.current?.stop();
    source.current?.disconnect();
    source.current = undefined;
  }, []);

  const startSong = useCallback(() => {
    stopSong();
    const offset = start + (video.current?.currentTime || 0);
    if (!buffer || offset >= buffer.duration) {
      return;
    }
    source.current = getContext().createBufferSource();
    source.current.buffer = buffer;
    source.current.connect(songGain.current!);
    source.current.start(0, offset);
  }, [buffer, stopSong, getContext, start]);

  // Has to run inside the click, browsers keep audio locked otherwise
  const unlock = useCallback(() => {
    const ctx = getContext();
    // @ts-ignore - Safari only, plays even when the iPhone is on silent
    if (navigator.audioSession) {
      // @ts-ignore
      navigator.audioSession.type = 'playback';
    }
    // A video from another domain would turn silent inside Web Audio
    if (video.current && !videoGain.current && isSameOrigin(src)) {
      videoGain.current = ctx.createGain();
      videoGain.current.gain.value = mix.video_volume / 100;
      ctx.createMediaElementSource(video.current).connect(videoGain.current);
      videoGain.current.connect(ctx.destination);
      video.current.volume = 1;
    }
    return ctx.resume();
  }, [src, mix.video_volume, getContext]);

  useEffect(() => {
    setBuffer(undefined);
    setFailed(false);
    if (!song) {
      return;
    }
    let cancelled = false;
    getContext()
      // decodeAudioData empties what it gets, keep the cached song intact
      .decodeAudioData(song.slice(0))
      .then((decoded) => !cancelled && setBuffer(decoded))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [song, getContext]);

  // Follow the video, so pausing, buffering and seeking stay in sync
  useEffect(() => {
    const element = video.current;
    if (!element) {
      return;
    }
    if (!element.paused) {
      startSong();
    }
    element.addEventListener('playing', startSong);
    element.addEventListener('pause', stopSong);
    element.addEventListener('waiting', stopSong);
    element.addEventListener('ended', stopSong);
    return () => {
      element.removeEventListener('playing', startSong);
      element.removeEventListener('pause', stopSong);
      element.removeEventListener('waiting', stopSong);
      element.removeEventListener('ended', stopSong);
      stopSong();
    };
  }, [startSong, stopSong]);

  useEffect(() => {
    if (songGain.current) {
      songGain.current.gain.value = mix.audio_volume / 100;
    }
    if (videoGain.current) {
      videoGain.current.gain.value = mix.video_volume / 100;
    } else if (video.current) {
      video.current.volume = mix.video_volume / 100;
    }
  }, [mix.audio_volume, mix.video_volume, buffer]);

  useEffect(
    () => () => {
      context.current?.close();
      context.current = undefined;
      videoGain.current = undefined;
    },
    []
  );

  return { buffer, ready: !!buffer, failed, unlock };
};
