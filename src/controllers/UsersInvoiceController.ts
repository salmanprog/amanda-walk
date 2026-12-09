import { prisma } from "@/lib/prisma";
import RestController from "@/core/RestController";
import { NextResponse } from "next/server";
import UsersInvoiceHook from "@/hooks/UsersInvoiceHook";
import AdminInvoiceResource, {
  type ExtendedInvoice,
} from "@/resources/AdminInvoiceResource";
import AdminTransactionController from "@/controllers/AdminTransactionController";
import { updateUserInvoice } from "@/validators/user.validation";
import { getStripe } from "@/lib/stripe";

export default class UsersInvoiceController extends RestController<
  typeof prisma.invoice,
  ExtendedInvoice
> {
  private invoiceId: number | null = null;

  constructor(req?: Request, data?: Partial<ExtendedInvoice>) {
    super(prisma.invoice as never, req);
    this.data = data ?? {};
    this.resource = AdminInvoiceResource;
    this.hook = UsersInvoiceHook;
  }

  setInvoiceId(id: number) {
    this.invoiceId = id;
  }

  protected async validation(action: string) {
    switch (action) {
      case "update":
        return await this.__validate(updateUserInvoice, this.data ?? {});
    }
  }

  protected async beforeUpdate(): Promise<void | NextResponse> {
    const user = this.getCurrentUser();
    const invoiceId = this.invoiceId;

    if (!user?.id || !invoiceId) {
      return this.sendError("Validation failed", { authorization: "Unauthorized" }, 401);
    }

    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        userId: Number(user.id),
      },
    });

    if (!invoice) {
      return this.sendError("Validation failed", { invoice: "Invoice not found" }, 404);
    }

    if (invoice.userPaid === 1) {
      return this.sendError(
        "Validation failed",
        { invoice: "Payment has already been submitted for this invoice." },
        422
      );
    }

    const mode = String(
      (this.data as { modeOfPayment?: string } | null)?.modeOfPayment || ""
    ).toLowerCase();
    const transactionId = String(
      (this.data as { transactionId?: string } | null)?.transactionId || ""
    ).trim();

    // Stripe card payments: verify PaymentIntent server-side (amount + status).
    // There is no separate webhook route in this app; client confirms then PATCHes invoice.
    if (mode === "stripe") {
      if (!transactionId.startsWith("pi_")) {
        return this.sendError(
          "Validation failed",
          { transactionId: "Invalid Stripe payment reference" },
          422
        );
      }

      try {
        const stripe = getStripe();
        const paymentIntent = await stripe.paymentIntents.retrieve(transactionId);

        if (paymentIntent.status !== "succeeded") {
          return this.sendError(
            "Validation failed",
            { transactionId: "Stripe payment has not succeeded" },
            422
          );
        }

        const metaInvoiceId = String(paymentIntent.metadata?.invoiceId || "");
        const metaUserId = String(paymentIntent.metadata?.userId || "");
        if (
          metaInvoiceId !== String(invoice.id) ||
          metaUserId !== String(user.id)
        ) {
          return this.sendError(
            "Validation failed",
            { transactionId: "Stripe payment does not match this invoice" },
            422
          );
        }

        const baseAmount = Number(invoice.invoiceAmount);
        const expectedTotal =
          Math.round((baseAmount + Math.round(baseAmount * 0.03 * 100) / 100) * 100) /
          100;
        const expectedCents = Math.round(expectedTotal * 100);
        if (paymentIntent.amount !== expectedCents) {
          return this.sendError(
            "Validation failed",
            { transactionId: "Stripe payment amount mismatch" },
            422
          );
        }

        // Idempotency: reject if this PaymentIntent was already applied to another invoice
        const alreadyUsed = await prisma.invoice.findFirst({
          where: {
            transactionId,
            id: { not: invoice.id },
            userPaid: 1,
          },
          select: { id: true },
        });
        if (alreadyUsed) {
          return this.sendError(
            "Validation failed",
            { transactionId: "This Stripe payment was already used" },
            422
          );
        }
      } catch {
        return this.sendError(
          "Validation failed",
          { transactionId: "Unable to verify Stripe payment" },
          422
        );
      }
    }

    if (!this.data) this.data = {};
    // userPaid: user submitted payment; isPaid: same admin confirmation previously done from invoices UI
    Object.assign(this.data, { userPaid: 1, isPaid: true });

    const attachments = (this.data as { attachments?: string | null }).attachments;
    if (!attachments || !String(attachments).trim()) {
      delete (this.data as Record<string, unknown>).attachments;
    }
  }

  protected async afterUpdate(record: ExtendedInvoice): Promise<ExtendedInvoice> {
    const transactionController = new AdminTransactionController(this.__request);
    await transactionController.syncUserTotalTransaction(Number(record.userId));
    return record;
  }
}
