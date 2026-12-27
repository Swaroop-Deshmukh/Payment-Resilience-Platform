import { z } from "zod";

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

export const transferSchema = z.object({
  sourceWalletId: z.number().int().positive(),
  destinationWalletId: z.number().int().positive(),
  amountPaise: z.number().int().positive("Amount must be greater than zero"),
}).refine((data) => data.sourceWalletId !== data.destinationWalletId, {
  message: "Source and destination wallets must be different",
  path: ["destinationWalletId"],
});
