import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class DeleteMediaTool implements AgentToolInterface {
  constructor(private _mediaService: MediaService) {}
  name = 'deleteMediaTool';

  run() {
    return createTool({
      id: 'deleteMediaTool',
      mcp: {
        annotations: {
          title: 'Delete Media',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
Delete an image or video from the media library, by its "id" from mediaListTool.
Confirm it with the user first, it cannot be undone. Posts that already use the file keep it.
`,
      inputSchema: z.object({
        id: z.string().describe('The media "id"'),
      }),
      outputSchema: z.object({
        output: z
          .object({ id: z.string() })
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const media = await this._mediaService.getMediaById(inputData.id);
        if (
          !media ||
          media.organizationId !== organizationId ||
          media.deletedAt
        ) {
          return { output: { errors: 'Media not found' } };
        }

        await this._mediaService.deleteMedia(organizationId, inputData.id);
        return { output: { id: inputData.id } };
      },
    });
  }
}
