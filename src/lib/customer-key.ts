import crypto from "crypto";
import { Customer } from "@/lib/mongodb/models";

/**
 * Secret of a customer's "all my orders" link, made the first time it is needed. Customers have no login: the shop
 * sends this link only to the WhatsApp number on file, so having it shows that the number is theirs.
 * Never put it on paper or in anything another person may read, and never give it out for a typed phone number.
 */
export async function ensureOrdersKey(customerId: string): Promise<string> {
  // Only when missing, so two staff members pressing at once end up with the same link.
  await Customer.updateOne({ _id: customerId, orders_key: { $exists: false } }, { $set: { orders_key: crypto.randomBytes(16).toString("hex") } });
  const c = await Customer.findById(customerId).select("orders_key").lean();
  if (!c?.orders_key) throw new Error("Customer not found");
  return c.orders_key;
}
