import { z } from "zod";
import { isHttpUrl } from "@/lib/safe-url";

/** An optional web address from a form: blank, or http(s) only (see
 * lib/safe-url.ts for why the plain URL check isn't enough). */
export const optionalHttpUrl = (message = "Enter a web address starting with https://") =>
  z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || isHttpUrl(v), { message })
    .optional();
