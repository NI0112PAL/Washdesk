import { NextRequest, NextResponse } from "next/server";
import { AccessError, assertOrg, errorResponse, isId, requireUser } from "@/lib/access";
import { ensureOrdersKey } from "@/lib/customer-key";
import { Customer, Store } from "@/lib/mongodb/models";

/** For staff: the secret of a customer's "all my orders" link, to send to that customer's own number. */
export async function POST(request: NextRequest) {
  try {
    const a = await requireUser();
    const { customerId } = await request.json();
    const customer = isId(customerId) ? await Customer.findById(customerId).lean() : null;
    if (!customer) throw new AccessError(404, "Customer not found");
    assertOrg(a, String(customer.org_id), "customers.view");
    const store = (await Store.findById(customer.shop_id).lean()) ?? (await Store.findOne({ org_id: customer.org_id }).lean());
    if (!store) throw new AccessError(404, "Shop not found");
    return NextResponse.json({ key: await ensureOrdersKey(customerId), phone: customer.phone, name: customer.name, store: { name: store.name, slug: store.slug } });
  } catch (e) {
    return errorResponse(e);
  }
}
