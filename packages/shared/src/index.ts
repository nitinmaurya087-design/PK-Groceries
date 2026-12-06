import { z } from 'zod';

export const emailSchema = z.string().trim().email().max(254);
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{9,14}$/, 'Enter a valid phone number');
export const passwordSchema = z.string().min(10).max(128);
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
});
export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
});
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  phone: phoneSchema,
  currentPassword: z.string().min(1).max(128).optional(),
});
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});
export const productQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().cuid().optional(),
  brand: z.string().trim().max(80).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['featured', 'price_asc', 'price_desc', 'newest', 'name']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(24),
});
export const addressSchema = z.object({
  label: z.string().trim().min(1).max(30).default('Home'),
  recipient: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  line1: z.string().trim().min(4).max(150),
  line2: z.string().trim().max(150).optional(),
  locality: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100).default('Uttar Pradesh'),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  isDefault: z.boolean().default(false),
});
export const categoryInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  description: z.string().trim().max(500).optional(),
  parentId: z.string().cuid().optional(),
  isActive: z.boolean().default(true),
  imageUrl: z.string().url().max(500).optional(),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});
export const deliverySettingsSchema = z
  .object({
    serviceablePincodes: z
      .array(z.string().regex(/^\d{6}$/))
      .max(100)
      .transform((values) => [...new Set(values)]),
    deliveryChargePaise: z.number().int().min(0).max(100_000_000),
    minimumOrderPaise: z.number().int().min(0).max(100_000_000),
    freeDeliveryAbovePaise: z.number().int().min(0).max(100_000_000).nullable().optional(),
    estimatedDeliveryText: z.string().trim().max(120).nullable().optional(),
    pickupEnabled: z.boolean(),
    deliveryEnabled: z.boolean(),
  })
  .superRefine((settings, context) => {
    if (settings.deliveryEnabled && settings.serviceablePincodes.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['serviceablePincodes'],
        message: 'Add at least one serviceable pincode before enabling delivery.',
      });
    }
  });
export const productInputSchema = z.object({
  name: z.string().trim().min(2).max(150),
  categoryId: z.string().cuid(),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().url().max(500).optional(),
  brand: z.string().trim().max(80).nullable().optional(),
  lowStockAt: z.number().int().min(0).max(100000).default(5),
  unitLabel: z.string().trim().min(1).max(30),
  pricePaise: z.number().int().nonnegative(),
  stockQty: z.number().int().nonnegative(),
  sku: z.string().trim().min(2).max(60),
  isActive: z.boolean().default(true),
});
export const productUpdateSchema = productInputSchema
  .omit({ stockQty: true })
  .extend({ isDemo: z.boolean().optional() })
  .partial();
export const addCartItemSchema = z.object({
  productId: z.string().cuid(),
  quantity: z.number().int().min(1).max(99),
});
export const setCartItemSchema = z.object({
  productId: z.string().cuid(),
  quantity: z.number().int().min(0).max(99),
});
export const posSaleSchema = z.object({
  items: z.array(addCartItemSchema).min(1).max(50),
  paymentMethod: z.enum(['CASH_AT_POS', 'UPI_MANUAL']).optional(),
  notes: z.string().trim().max(500).optional(),
});
export const createOrderSchema = z
  .object({
    addressId: z.string().cuid().optional(),
    paymentMethod: z.enum(['CASH_ON_DELIVERY', 'PAY_AT_STORE', 'UPI_MANUAL']),
    couponCode: z.string().trim().min(3).max(32).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((input, context) => {
    if (input.paymentMethod !== 'PAY_AT_STORE' && !input.addressId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['addressId'],
        message: 'Choose a delivery address for this payment method.',
      });
    }
  });
export const moneySchema = z.number().int().nonnegative();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProductQuery = z.infer<typeof productQuerySchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type DeliverySettingsInput = z.infer<typeof deliverySettingsSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type SetCartItemInput = z.infer<typeof setCartItemSchema>;
export type PosSaleInput = z.infer<typeof posSaleSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UserRole = 'CUSTOMER' | 'STAFF' | 'ADMIN';
export type ApiError = { code: string; message: string; requestId?: string };
