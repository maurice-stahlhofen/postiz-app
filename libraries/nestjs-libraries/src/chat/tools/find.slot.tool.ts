import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class FindSlotTool implements AgentToolInterface {
  constructor(private _postsService: PostsService) {}
  name = 'findSlotTool';

  run() {
    return createTool({
      id: 'findSlotTool',
      mcp: {
        annotations: {
          title: 'Find Free Slot',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `Find the next free posting time of a channel, based on the posting times the user set in Postiz and the posts already on the calendar. Use it to suggest a date when the user did not give one`,
      inputSchema: z.object({
        integrationId: z
          .string()
          .describe('The id of the integration, from integrationList'),
      }),
      outputSchema: z.object({
        output: z.object({
          date: z.string().describe('The free time, in UTC'),
        }),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        return {
          output: {
            date: await this._postsService.findFreeDateTime(
              organizationId,
              inputData.integrationId
            ),
          },
        };
      },
    });
  }
}
