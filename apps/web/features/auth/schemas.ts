import { z } from "zod";

// Mirrors the API's rules (8-72 characters, a letter and a number). The API is the authority; this just saves a round trip.
const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include at least one letter and one number");

export const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const registerFields = z.object({
  full_name: z.string().trim().min(1, "Enter your name"),
  email: z.email("Enter a valid email address"),
  password,
  confirm: z.string(),
});
const passwordsMatch = { path: ["confirm"], message: "Passwords don't match" };

export const forgotSchema = z.object({ email: z.email("Enter a valid email address") });

export const resetSchema = z
  .object({ new_password: password, confirm: z.string() })
  .refine((v) => v.new_password === v.confirm, passwordsMatch);

export const registerSchema = registerFields.refine((v) => v.password === v.confirm, passwordsMatch);

export const adminRegisterSchema = registerFields
  .extend({ admin_code: z.string().trim().min(1, "Enter the admin code") })
  .refine((v) => v.password === v.confirm, passwordsMatch);

export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type AdminRegisterValues = z.infer<typeof adminRegisterSchema>;
