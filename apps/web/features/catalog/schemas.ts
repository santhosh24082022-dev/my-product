import { z } from "zod";
import { toMinor } from "../../lib/money";

const money = (label: string) =>
  z.string().refine((v) => v === "" || toMinor(v) !== null, `${label} must be a valid amount`);

export const productSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a product name").max(255),
    sku: z.string().trim().max(64), // blank = the server generates one
    description: z.string(),
    price: money("Price").refine((v) => v !== "", "Enter a price"),
    discount_price: money("Sale price"),
    stock: z.string().regex(/^\d+$/, "Stock must be a whole number"),
    category_id: z.string(),
    is_active: z.boolean(),
    is_featured: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const price = toMinor(v.price);
    const sale = v.discount_price ? toMinor(v.discount_price) : null;
    if (price !== null && sale !== null && sale >= price) {
      ctx.addIssue({ code: "custom", path: ["discount_price"], message: "Sale price must be lower than the price" });
    }
  });
export type ProductFormValues = z.infer<typeof productSchema>;

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Enter a category name").max(120),
  parent_id: z.string(),
  is_active: z.boolean(),
});
export type CategoryFormValues = z.infer<typeof categorySchema>;
