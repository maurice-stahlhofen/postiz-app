import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class AnalyticsTool implements AgentToolInterface {
  constructor(
    private _postsService: PostsService,
    private _integrationService: IntegrationService
  ) {}
  name = 'analyticsTool';

  run() {
    return createTool({
      id: 'analyticsTool',
      mcp: {
        annotations: {
          title: 'Read Analytics',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      description: `
Read the statistics of a channel (pass "integrationId") or of one published post (pass "postId").
Every item of the output is one metric, like views or likes, with its value per day.
An empty output means the platform has no statistics for it.
`,
      inputSchema: z.object({
        integrationId: z
          .string()
          .optional()
          .describe('The id of the integration, from integrationList'),
        postId: z
          .string()
          .optional()
          .describe('The "id" of a published post, from the posts list'),
        days: z
          .number()
          .int()
          .min(1)
          .max(90)
          .optional()
          .describe('How many days back, default 7'),
      }),
      outputSchema: z.object({
        output: z
          .array(z.record(z.string(), z.any()))
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;
        const days = inputData.days || 7;

        if (!inputData.postId && !inputData.integrationId) {
          return { output: { errors: 'Pass an integrationId or a postId' } };
        }

        try {
          const output = inputData.postId
            ? await this._postsService.checkPostAnalytics(
                organizationId,
                inputData.postId,
                days
              )
            : await this._integrationService.checkAnalytics(
                { id: organizationId } as Organization,
                inputData.integrationId!,
                String(days)
              );

          return {
            output: Array.isArray(output)
              ? output
              : { errors: 'Postiz does not know the published post' },
          };
        } catch (err: any) {
          return {
            output: { errors: err?.message || 'Failed to read the analytics' },
          };
        }
      },
    });
  }
}
