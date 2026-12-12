import { z } from 'zod';
import { LEDGER_EVENTS } from '@/stellog/ledger-link';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';

const websiteLedgerRowSchema = z
  .object({
    id: z.string(),
    name: z.enum(LEDGER_EVENTS),
    title: z.string(),
    createdAt: z.string(),
    network: z.string(),
    asset: z.string(),
    success: z.string(),
    hash: z.string(),
    url: z.string().nullable(),
  })
  .meta({ id: 'WebsiteLedgerRow' });

const getWebsiteLedger = defineOperation({
  method: 'get',
  path: '/api/websites/{websiteId}/ledger',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'getWebsiteLedger',
    summary: 'Ledger events for one website',
    description: 'Wallet, trustline, and payment reports for a website the account can see.',
    tags: ['Websites'],
    requestParams: {
      path: z.object({
        websiteId: z.uuid(),
      }),
      query: z.object({
        startAt: z.coerce.number().optional(),
        endAt: z.coerce.number().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        period: z.string().optional(),
        timezone: z.string().optional(),
        unit: z.string().optional(),
        compare: z.enum(['prev', 'yoy']).optional(),
      }),
    },
    responses: {
      '200': jsonResponse(z.array(websiteLedgerRowSchema), 'Ledger events.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getWebsiteLedger];
