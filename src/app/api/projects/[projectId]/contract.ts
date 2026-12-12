import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { operatorProjectSchema } from '../../operator/schema';

const projectPropertySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    domain: z.string().nullable(),
    kind: z.enum(['site', 'api']),
    status: z.enum(['active', 'pending']),
    pageviews: z.number(),
    visitors: z.number(),
    requests: z.number(),
    errors: z.number(),
    errorRate: z.number(),
  })
  .meta({ id: 'ProjectProperty' });

const projectViewSchema = z
  .object({
    project: operatorProjectSchema,
    sites: z.array(projectPropertySchema),
    apis: z.array(projectPropertySchema),
  })
  .meta({ id: 'ProjectView' });

const getProject = defineOperation({
  method: 'get',
  path: '/api/projects/{projectId}',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'getProject',
    summary: 'One project the account can open',
    description: 'The project summary, its sites, and its APIs.',
    tags: ['Projects'],
    requestParams: {
      path: z.object({
        projectId: z.uuid(),
      }),
      query: z.object({
        startAt: z.coerce.number().int(),
        endAt: z.coerce.number().int(),
        unit: z.string().optional(),
        q: z.string().optional(),
        status: z.enum(['active', 'pending', 'all']).optional(),
        sort: z
          .enum([
            'name',
            'pageviews',
            'visitors',
            'requests',
            'errors',
            'errorRate',
            'p95',
            'pageviewsGrowth',
            'visitorsGrowth',
            'requestsGrowth',
          ])
          .optional(),
        order: z.enum(['asc', 'desc']).optional(),
      }),
    },
    responses: {
      '200': jsonResponse(projectViewSchema, 'The project.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
      '404': notFoundResponse,
    },
  },
});

export const operations = [getProject];
