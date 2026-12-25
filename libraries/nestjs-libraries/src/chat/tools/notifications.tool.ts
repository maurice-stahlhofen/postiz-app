import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class NotificationsTool implements AgentToolInterface {
  constructor(private _notificationService: NotificationService) {}
  name = 'notificationsTool';

  run() {
    return createTool({
      id: 'notificationsTool',
      mcp: {
        annotations: {
          title: 'List Notifications',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
The latest notifications of Postiz, newest first: published posts, failed posts with the reason, channels that need to be reconnected.
Use it when the user asks what happened or why something was not published.
`,
      inputSchema: z.object({
      }),
      outputSchema: z.object({
        output: z.array(
          z.object({
            date: z.string(),
            content: z.string(),
            link: z.string().optional(),
          })
        ),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const { notifications } =
          await this._notificationService.getNotificationsPaginated(
            organizationId,
            0
          );

        return {
          output: notifications.slice(0, 30).map((p) => ({
            date: p.createdAt.toISOString(),
            content: p.content,
            link: p.link || undefined,
          })),
        };
      },
    });
  }
}
