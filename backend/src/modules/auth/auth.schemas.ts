import { z } from 'zod';

const name = z.string().trim().min(1).max(100);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** 12 to 128 characters, with no composition rules. The upper bound limits the hashing cost. */
export const newPassword = z.string().min(12).max(128);

export const registerSchema = z.strictObject({
  firstName: name,
  lastName: name,
  email,
  password: newPassword,
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword,
});

export { email as emailSchema };
