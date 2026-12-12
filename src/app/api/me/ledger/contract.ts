import { z } from 'zod';
import { LEDGER_EVENTS } from '@/stellog/ledger-link';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';

const ledgerRowSchema = z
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
  .meta({ id: 'LedgerRow' });

const getMyLedger = defineOperation({
  method: 'get',
  path: '/api/me/ledger',
  audience: 'internal',
  auth: 'bearer',
  operation: {
    operationId: 'getMyLedger',
    summary: 'Ledger events across my projects',
    description: 'Wallet, trustline, and payment reports the account can see, newest first.',
    tags: ['Projects'],
    requestParams: {
      query: z.object({
        startAt: z.coerce.number().int(),
        endAt: z.coerce.number().int(),
      }),
    },
    responses: {
      '200': jsonResponse(z.array(ledgerRowSchema), 'Ledger events.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getMyLedger];
