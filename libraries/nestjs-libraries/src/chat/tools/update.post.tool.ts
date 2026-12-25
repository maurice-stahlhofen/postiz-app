import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { AI_DRAFT_ONLY } from '@gitroom/nestjs-libraries/chat/draft.only';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

dayjs.extend(utc);

@Injectable()
export class UpdatePostTool implements AgentToolInterface {
  constructor(
    private _postsService: PostsService,
    private _organizationService: OrganizationService
  ) {}
  name = 'updatePostTool';

  run() {
    return createTool({
      id: 'updatePostTool',
      mcp: {
        annotations: {
          title: 'Update Post',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
Change the text, the date and / or the status of an existing post (draft or scheduled) that was NOT published yet.
Find the post first (list your posts) and pass its "id" here, a post created for several channels has a separate id on each channel.
Only what you pass changes: media, settings and comments stay as they are. Use postSettingsTool for the settings.
A draft stays a draft until you pass a status: "schedule" publishes it at its date, "now" publishes it right away, "draft" takes a scheduled post back.
Only schedule or publish when the user asked for it, and tell the user which channel and time it is.
When you write the text yourself, call writingStyleTool first.
If the post cannot be updated, the result contains output.errors explaining why.
`,
      inputSchema: z.object({
        id: z.string().describe('The "id" of the post to update'),
        content: z
          .string()
          .optional()
          .describe(
            'The new text of the post, HTML, each line must be wrapped in <p>'
          ),
        date: z
          .string()
          .optional()
          .describe('The new date in UTC, for example 2026-08-20T17:00:00'),
        status: z
          .enum(['draft', 'schedule', 'now'])
          .optional()
          .describe('Leave it out to keep the status'),
      }),
      outputSchema: z.object({
        output: z
          .object({
            postId: z.string(),
            publishDate: z.string(),
            status: z.string(),
          })
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const { content, status } = inputData;
        if (content === undefined && !inputData.date && !status) {
          return {
            output: { errors: 'Pass a content, a date or a status to change' },
          };
        }

        const date =
          status === 'now'
            ? dayjs.utc()
            : inputData.date
            ? dayjs.utc(inputData.date)
            : undefined;
        if (date && !date.isValid()) {
          return { output: { errors: 'The date is not valid' } };
        }

        const post = await this._postsService.getPostById(
          inputData.id,
          organizationId
        );
        if (!post || post.deletedAt) {
          return { output: { errors: 'Post not found' } };
        }

        if (
          (post.state !== 'DRAFT' || (status && status !== 'draft')) &&
          (await this._organizationService.getPreferences(organizationId))
            ?.aiDraftOnly
        ) {
          return { output: { errors: AI_DRAFT_ONLY } };
        }

        // what the post is after this call
        const scheduled = status
          ? status !== 'draft'
          : post.state !== 'DRAFT';
        if (
          status === 'schedule' &&
          (date || dayjs.utc(post.publishDate)).isBefore(dayjs.utc())
        ) {
          return {
            output: {
              errors:
                'The date of this post is in the past, pass a new date or the status "now"',
            },
          };
        }

        try {
          // also checks that the post is the main one and was not published
          const output = await this._postsService.updatePostSettings(
            organizationId,
            inputData.id,
            {},
            'MCP',
            content,
            scheduled
          );

          const publishDate = date
            ? date.format('YYYY-MM-DDTHH:mm:ss')
            : output.publishDate;
          if (date) {
            await this._postsService.changeDate(
              organizationId,
              inputData.id,
              publishDate,
              post.state === 'DRAFT' || status ? 'update' : 'schedule'
            );
          }

          if (status) {
            await this._postsService.changePostStatus(
              organizationId,
              inputData.id,
              scheduled ? 'schedule' : 'draft'
            );
          }

          return {
            output: {
              postId: output.postId,
              publishDate,
              status: scheduled ? 'QUEUE' : 'DRAFT',
            },
          };
        } catch (err: any) {
          return {
            output: { errors: err?.message || 'Failed to update the post' },
          };
        }
      },
    });
  }
}
