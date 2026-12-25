import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { pricing } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/pricing';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class ManageChannelTool implements AgentToolInterface {
  constructor(private _integrationService: IntegrationService) {}
  name = 'manageChannelTool';

  run() {
    return createTool({
      id: 'manageChannelTool',
      mcp: {
        annotations: {
          title: 'Manage Channel',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
Change a connected channel: its name in Postiz, pause or resume it, or its posting times.
Only what you pass changes. Pausing a channel keeps it connected but nothing new can be published on it, so confirm it with the user first.
Connecting, reconnecting and deleting a channel is only possible in Postiz itself.
`,
      inputSchema: z.object({
        integrationId: z
          .string()
          .describe('The id of the integration, from integrationList'),
        name: z
          .string()
          .optional()
          .describe('The name shown in Postiz, empty for the original name'),
        paused: z.boolean().optional(),
        postingTimes: z
          .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
          .min(1)
          .optional()
          .describe(
            'All the posting times of a day in UTC, for example ["07:30", "17:00"]. They replace the current ones'
          ),
      }),
      outputSchema: z.object({
        output: z
          .object({ id: z.string() })
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organization = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        );

        const { integrationId, name, paused, postingTimes } = inputData;
        const channel = await this._integrationService.getIntegrationById(
          organization.id,
          integrationId
        );
        if (!channel || channel.deletedAt) {
          return { output: { errors: 'Channel not found' } };
        }

        try {
          if (name !== undefined) {
            await this._integrationService.updateCustomName(
              organization.id,
              integrationId,
              name
            );
          }
          if (postingTimes) {
            await this._integrationService.setTimes(
              organization.id,
              integrationId,
              {
                time: [...new Set<string>(postingTimes)].sort().map((p) => ({
                  time: +p.slice(0, 2) * 60 + +p.slice(3),
                })),
              }
            );
          }
          if (paused === true) {
            await this._integrationService.disableChannel(
              organization.id,
              integrationId
            );
          }
          if (paused === false) {
            await this._integrationService.enableChannel(
              organization.id,
              organization.subscription?.totalChannels || pricing.FREE.channel!,
              integrationId
            );
          }
          return { output: { id: integrationId } };
        } catch (err: any) {
          return {
            output: { errors: err?.message || 'Failed to change the channel' },
          };
        }
      },
    });
  }
}
