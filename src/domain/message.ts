import { z } from 'zod';

export const messageSchema = z.object({
  from: z.string(),
  message: z.string(),
});

export type MessageData = z.infer<typeof messageSchema>;
