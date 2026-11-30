import { zValidator } from '@hono/zod-validator';
import type { Context } from 'hono';
import { createFactory } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { messageSchema } from '../domain/message';
import { messageStore } from '../infrastructure/messages';

type WorkerContext = Context<{ Bindings: Env }>;

export async function listMessages(c: WorkerContext) {
  if (c.req.method === 'HEAD') return c.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
  return c.json(await messageStore(c.env.DB).list());
}

const invalidMessage = { error: 'Expected a JSON object with string fields from and message' };

export const createMessage = createFactory<{ Bindings: Env }>().createHandlers(
  async (c, next) => {
    if (c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return c.json({ error: 'Expected application/json' }, 415);
    }
    await next();
    // Hono reports malformed JSON before Zod receives a value.
    if (c.error instanceof HTTPException && c.error.status === 400) c.res = c.json(invalidMessage, 400);
  },
  zValidator('json', messageSchema, (result, c) => {
    if (!result.success) return c.json(invalidMessage, 400);
  }),
  async (c) => {
    const record = await messageStore(c.env.DB).create(c.req.valid('json'));
    return c.json(record, 201, { Location: c.req.path + '/' + record.id });
  },
);

export async function getMessage(c: WorkerContext) {
  const record = await messageStore(c.env.DB).find(Number(c.req.param('id')));
  return record ? c.json(record) : c.json({ error: 'Message not found' }, 404);
}
