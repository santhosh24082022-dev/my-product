import { z } from "zod";

export const addressSchema = z.object({
  full_name: z.string().trim().min(1, "Enter the recipient's name").max(255),
  phone: z.string().trim().max(30).optional(),
  line1: z.string().trim().min(1, "Enter the street address").max(255),
  line2: z.string().trim().max(255).optional(),
  city: z.string().trim().min(1, "Enter the city").max(100),
  state: z.string().trim().max(100).optional(),
  postal_code: z.string().trim().min(3, "Enter the postal code").max(20),
  is_default: z.boolean(),
});
export type AddressFormValues = z.infer<typeof addressSchema>;
