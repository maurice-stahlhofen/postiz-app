import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class SaveWritingStyleTool implements AgentToolInterface {
  constructor(private _organizationService: OrganizationService) {}
  name = 'saveWritingStyleTool';

  run() {
    return createTool({
      id: 'saveWritingStyleTool',
      mcp: {
        annotations: {
          title: 'Save Writing Style',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
Save how the user wants posts to be written ("My style" in the Postiz settings), read later by writingStyleTool.
It replaces the whole text: read the current one with writingStyleTool first and keep what still applies.
Only use it when the user asked to save or change the style, and show the user the text.
`,
      inputSchema: z.object({
        style: z.string().max(3000),
      }),
      outputSchema: z.object({
        output: z.object({ style: z.string() }),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const { writingStyle } =
          await this._organizationService.updatePreferences(organizationId, {
            writingStyle: inputData.style.trim(),
          });

        return { output: { style: writingStyle || '' } };
      },
    });
  }
}
