import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class AddMusicTool implements AgentToolInterface {
  constructor(private _mediaService: MediaService) {}
  name = 'addMusicTool';

  run() {
    return createTool({
      id: 'addMusicTool',
      mcp: {
        annotations: {
          title: 'Add Music To Video',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      description: `
Mix a music file into a video of the media library, for every channel. The result is a new video, use its path as the attachment.
The song needs a public https link to the audio file (mp3, m4a, wav). Only use music the user has the rights to.
Songs of the Instagram library don't need this: search them with triggerTool (audioSearch) and pass them in the "audio" setting of an Instagram post, they always start at the beginning.
`,
      inputSchema: z.object({
        id: z.string().describe('The media "id" of the video'),
        songUrl: z.string().describe('Public https link to the audio file'),
        start: z
          .number()
          .min(0)
          .optional()
          .describe('The second of the song to start at, default 0'),
        musicVolume: z
          .number()
          .min(0)
          .max(100)
          .optional()
          .describe('Default 20, good below a speaking voice'),
        videoVolume: z
          .number()
          .min(0)
          .max(100)
          .optional()
          .describe('Volume of the original sound, default 100'),
      }),
      outputSchema: z.object({
        output: z
          .object({ id: z.string(), path: z.string() })
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        try {
          const { id, path } = await this._mediaService.mixMusicFromUrl(
            organizationId,
            inputData.id,
            inputData.songUrl,
            {
              start: inputData.start ?? 0,
              audio_volume: inputData.musicVolume ?? 20,
              video_volume: inputData.videoVolume ?? 100,
            }
          );
          return { output: { id, path } };
        } catch (err: any) {
          return {
            output: { errors: err?.message || 'Could not add the music' },
          };
        }
      },
    });
  }
}
