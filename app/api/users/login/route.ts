// app/api/users/login/route.ts
import UsersController from "@/controllers/UsersController";
import { NextResponse } from "next/server";
import { checkLoginRateLimit } from "@/lib/security/rateLimit";
import { publicErrorMessage } from "@/lib/security/publicError";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    // Get form data (not JSON)
    const formData = await req.formData();
    const email = formData.get("email")?.toString() || "";
    const password = formData.get("password")?.toString() || "";

    if (!email || !password) {
      return NextResponse.json(
        { code: 422, message: "Email and password are required" },
        { status: 422 }
      );
    }

    const limit = checkLoginRateLimit(req, email);
    if (!limit.allowed) {
      return NextResponse.json(
        { code: 429, message: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000) || 60),
          },
        }
      );
    }

    const controller = new UsersController();
    const response = await controller.login(email, password);

    return response;
  } catch (err) {
    console.error("[users/login]", err);
    return NextResponse.json(
      { code: 500, message: publicErrorMessage(err) },
      { status: 500 }
    );
  }
}
