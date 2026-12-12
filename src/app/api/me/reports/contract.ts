import { z } from 'zod';
import { PROJECT_REPORT_SECTIONS } from '@/stellog/project-nav';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { metricRowSchema } from '../../websites/[websiteId]/analytics-schema';

const projectReportSchema = z
  .object({
    section: z.string(),
    rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))),
    lists: z.record(z.string(), z.array(metricRowSchema)).optional(),
    stats: z.record(z.string(), z.number().nullable()).optional(),
  })
  .meta({ id: 'ProjectReport' });

const getMyReport = defineOperation({
  method: 'get',
  path: '/api/me/reports',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'getMyReport',
    summary: 'One report section for my projects',
    description: 'A single report for the sites the account can see.',
    tags: ['Projects'],
    requestParams: {
      query: z.object({
        section: z.enum(PROJECT_REPORT_SECTIONS),
        startAt: z.coerce.number().int(),
        endAt: z.coerce.number().int(),
      }),
    },
    responses: {
      '200': jsonResponse(projectReportSchema, 'Rows for the requested section.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getMyReport];
