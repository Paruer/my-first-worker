import { Hono } from 'hono';
import { createMessage, getMessage, listMessages } from './messages';

const app = new Hono<{ Bindings: Env }>();
const item = '/api/message/:id{[1-9][0-9]*}';

app.all('/api/hello', (c) => c.text('Hello World!'));
app.get('/api/message', listMessages);
app.post('/api/message', ...createMessage);
app.all('/api/message', (c) => c.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' }));

// Vaidate the ID parameter and dispatch to the appropriate handler.
app.use(item, async (c, next) => {
  if (!Number.isSafeInteger(Number(c.req.param('id')))) return c.json({ error: 'ID exceeds safe integer range' }, 422);
  return next();
});
app.get(item, getMessage);

// Handlers for invalid methods and paths.
app.all(item, (c) => c.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' }));
app.all('/api/message/*', (c) => c.json({ error: 'ID must be an integer' }, 400));
app.notFound((c) => c.text('Not found', 404));

export default app;
