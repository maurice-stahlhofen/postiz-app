import { BadRequestException } from '@nestjs/common';

// What whisper writes down for silence or music instead of nothing
const NO_WORDS = [
  /^thank(s| you)( so much)? for watching[.!]?$/i,
  /^subt[ií]tulos (realizados )?por la comunidad de amara\.org\.?$/i,
  /^untertitel (im auftrag des zdf|der amara\.org-community).*$/i,
];

const cleanTranscript = (raw: string) => {
  const text = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(
      /\((m[uú]si[ck]a?|musik|music|applause|applaus|aplausos|risas|lachen|laughter)\)/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  return NO_WORDS.some((pattern) => pattern.test(text)) ? '' : text;
};

// Speech to text by a whisper.cpp server next to Postiz (WHISPER_URL)
export const transcribeAudio = async (wav: Buffer) => {
  const url = (process.env.WHISPER_URL || 'http://whisper:8080').replace(
    /\/+$/,
    ''
  );
  const body = new FormData();
  body.append(
    'file',
    new Blob([new Uint8Array(wav)], { type: 'audio/wav' }),
    'audio.wav'
  );
  body.append('response_format', 'json');
  body.append('language', 'auto');
  body.append('temperature', '0.0');

  let response: Response;
  try {
    response = await fetch(`${url}/inference`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(15 * 60 * 1000),
    });
  } catch (err) {
    console.log('Whisper is not reachable:', err);
    throw new BadRequestException(
      'The speech to text server (whisper) is not reachable'
    );
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result?.text !== 'string') {
    console.log('Whisper failed:', response.status, result?.error);
    throw new BadRequestException('The speech to text server (whisper) failed');
  }
  return cleanTranscript(result.text);
};
