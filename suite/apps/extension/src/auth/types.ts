import { z } from 'zod';

export const ExtensionSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number().finite().positive(),
  tokenType: z.literal('bearer'),
  user: z.object({
    email: z.string().email(),
    emailVerified: z.literal(true),
  }),
  lastAuthenticatedAt: z.number().finite().positive(),
  isMock: z.boolean().default(false),
  // Optional for compatibility with sessions created before public schedule
  // access was introduced. Parsed sessions treat an omitted
  // value as the normal authenticated flow because all checks are truthy.
  isPublic: z.boolean().optional(),
});

export type ExtensionSession = z.infer<typeof ExtensionSessionSchema>;

export type AuthStatus =
  | { state: 'checking' }
  | { state: 'signed-out'; message?: string }
  | { state: 'signing-in' }
  | { state: 'authenticated'; session: ExtensionSession };
