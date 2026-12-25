import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { uniqBy } from 'lodash';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

dayjs.extend(utc);

@Injectable()
export class WritingStyleTool implements AgentToolInterface {
  constructor(
    private _postsService: PostsService,
    private _organizationService: OrganizationService
  ) {}
  name = 'writingStyleTool';

  run() {
    return createTool({
      id: 'writingStyleTool',
      mcp: {
        annotations: {
          title: 'Read Writing Style',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
How the user writes. Always call it before you write a caption, title or post for the user.
"style" is the user's own description and comes first, it is empty when the user did not write one.
"recentPosts" are the latest published posts: take language, tone, length, emojis and hashtags from them, but don't copy their content.
`,
      inputSchema: z.object({
        integrationId: z
          .string()
          .optional()
          .describe(
            'Only take the recent posts of this channel, from integrationList'
          ),
      }),
      outputSchema: z.object({
        output: z.object({
          style: z.string(),
          recentPosts: z.array(
            z.object({
              platform: z.string(),
              date: z.string(),
              content: z.string(),
            })
          ),
        }),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const [preferences, posts] = await Promise.all([
          this._organizationService.getPreferences(organizationId),
          this._postsService.getPosts(organizationId, {
            startDate: dayjs.utc().subtract(180, 'day').toISOString(),
            endDate: dayjs.utc().toISOString(),
          } as any),
        ]);

        const recentPosts = (posts || [])
          .filter(
            (p: any) =>
              p.state === 'PUBLISHED' &&
              (!inputData.integrationId ||
                p.integration?.id === inputData.integrationId)
          )
          .sort(
            (a: any, b: any) => +new Date(b.publishDate) - +new Date(a.publishDate)
          )
          .map((p: any) => ({
            platform: p.integration.providerIdentifier,
            date: new Date(p.publishDate).toISOString(),
            content: stripHtmlValidation('normal', p.content || '', true).trim(),
          }))
          .filter((p: { content: string }) => p.content);

        return {
          output: {
            style: preferences?.writingStyle || '',
            // the same text usually went to several channels
            recentPosts: uniqBy(recentPosts, 'content').slice(0, 8),
          },
        };
      },
    });
  }
}
