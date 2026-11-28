import { z } from "zod";

export const sessionSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("Enter a valid email").max(254),
});

export const sendMessageSchema = z.object({
  contactId: z.string().trim().min(1),
  text: z.string().trim().min(1, "Message cannot be empty").max(4000),
});