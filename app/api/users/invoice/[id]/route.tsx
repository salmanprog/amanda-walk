export const runtime = "nodejs";
import UsersInvoiceController from "@/controllers/UsersInvoiceController";
import type { ExtendedInvoice } from "@/resources/AdminInvoiceResource";
import { NextResponse } from "next/server";
import { verifyToken } from "@/utils/jwt";
import { prisma } from "@/lib/prisma";
import { saveSafeUploadedImage } from "@/lib/security/safeUpload";
import { publicErrorMessage } from "@/lib/security/publicError";

interface DecodedToken {
  id: string;
  [key: string]: unknown;
}

async function getUserFromRequest(req: Request): Promise<DecodedToken | null> {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return null;

    const token = authHeader.split(" ")[1];
    const decoded = await verifyToken(token);

    if (!decoded || typeof decoded === "string") return null;
    return decoded as DecodedToken;
  } catch {
    return null;
  }
}

async function buildRequestWithUser(req: Request, userId: number) {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, userGroupId: true, userType: true },
  });

  if (!dbUser) return null;

  const headers = new Headers(req.headers);
  headers.set(
    "x-current-user",
    JSON.stringify({
      id: String(dbUser.id),
      userGroupId: dbUser.userGroupId ?? null,
      userType: dbUser.userType,
    })
  );

  return new Request(req.url, { method: req.method, headers });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      {
        code: 401,
        message: "Authorization failed",
        data: { authorization: "Missing or invalid token" },
      },
      { status: 401 }
    );
  }

  const params = await context.params;
  const invoiceId = Number(params.id);
  if (!invoiceId || Number.isNaN(invoiceId)) {
    return NextResponse.json(
      { code: 400, message: "Invalid invoice id" },
      { status: 400 }
    );
  }

  const reqWithUser = await buildRequestWithUser(request, Number(user.id));
  if (!reqWithUser) {
    return NextResponse.json({ code: 401, message: "User not found" }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") || "";
  let data: Partial<ExtendedInvoice> = {};

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();

      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          (data as Record<string, string>)[key] = value;
        } else if (value instanceof Blob && key === "image" && value.size > 0) {
          const file = value as File;
          const saved = await saveSafeUploadedImage(file, "invoice");
          if (!saved.ok) {
            return NextResponse.json(
              { code: saved.status, message: saved.message },
              { status: saved.status }
            );
          }
          (data as Record<string, string>).attachments = saved.relativeUrl;
        }
      }
    } else {
      return NextResponse.json(
        { code: 415, message: "Unsupported Media Type. Use multipart/form-data." },
        { status: 415 }
      );
    }

    const controller = new UsersInvoiceController(reqWithUser, data);
    controller.setInvoiceId(invoiceId);
    return controller.update(invoiceId, data);
  } catch (error: unknown) {
    return NextResponse.json(
      {
        code: 500,
        message: publicErrorMessage(error, "Internal Server Error"),
      },
      { status: 500 }
    );
  }
}
