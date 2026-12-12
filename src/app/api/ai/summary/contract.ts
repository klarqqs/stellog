import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  jsonResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';

const summarySchema = z
  .object({
    headline: z.string(),
    paragraphs: z.array(z.string()),
    table: z
      .object({
        columns: z.array(z.string()),
        rows: z.array(z.array(z.string())),
      })
      .nullable(),
    bars: z
      .array(
        z.object({
          label: z.string(),
          value: z.number(),
        }),
      )
      .nullable(),
  })
  .meta({ id: 'AiSummary' });

const postAiSummary = defineOperation({
  method: 'post',
  path: '/api/ai/summary',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'postAiSummary',
    summary: 'Write a short reading of one view',
    description:
      'The caller sends the range and a key for this request. The key is not stored.',
    tags: ['Projects'],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: z.object({
            scope: z.enum(['projects', 'overview', 'apis', 'website']),
            websiteId: z.uuid().optional(),
            startAt: z.number().int(),
            endAt: z.number().int(),
            apiKey: z.string(),
          }),
        },
      },
    },
    responses: {
      '200': jsonResponse(summarySchema, 'A short reading of the numbers.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
      '500': serverErrorResponse,
    },
  },
});

export const operations = [postAiSummary];
