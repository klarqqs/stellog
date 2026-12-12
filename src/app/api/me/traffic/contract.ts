import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { metricRowSchema, websiteStatsValuesSchema } from '../../websites/[websiteId]/analytics-schema';

const projectTrafficSchema = z
  .object({
    websites: z.array(z.object({ id: z.string(), name: z.string() })),
    stats: websiteStatsValuesSchema,
    previous: websiteStatsValuesSchema,
    pageviews: z.array(metricRowSchema),
    sessions: z.array(metricRowSchema),
    pages: z.object({
      path: z.array(metricRowSchema),
      url: z.array(metricRowSchema),
      entry: z.array(metricRowSchema),
      exit: z.array(metricRowSchema),
    }),
    sources: z.object({
      referrer: z.array(metricRowSchema),
      channel: z.array(metricRowSchema),
    }),
    environment: z.object({
      browser: z.array(metricRowSchema),
      os: z.array(metricRowSchema),
      device: z.array(metricRowSchema),
    }),
    location: z.object({
      country: z.array(metricRowSchema),
      region: z.array(metricRowSchema),
      city: z.array(metricRowSchema),
    }),
    weekly: z.array(z.array(z.number())),
    notes: z.array(
      z.object({
        id: z.string(),
        date: z.string(),
        note: z.string(),
        allDay: z.boolean(),
      }),
    ),
  })
  .meta({ id: 'ProjectTraffic' });

const getMyTraffic = defineOperation({
  method: 'get',
  path: '/api/me/traffic',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'getMyTraffic',
    summary: 'Website series for my projects',
    description: 'Totals and charts for the sites the account can see in the selected range.',
    tags: ['Projects'],
    requestParams: {
      query: z.object({
        startAt: z.coerce.number().int(),
        endAt: z.coerce.number().int(),
        unit: z.enum(['minute', 'hour', 'day', 'week', 'month', 'year']).optional(),
        timezone: z.string().optional(),
      }),
    },
    responses: {
      '200': jsonResponse(projectTrafficSchema, 'Series for the selected range.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getMyTraffic];
