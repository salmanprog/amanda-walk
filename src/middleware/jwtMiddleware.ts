// src/middleware/jwtMiddleware.ts
"use server";

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken } from "../utils/jwt";
import { getUserByToken } from "../utils/token";

export async function jwtMiddleware(req: NextRequest) {
  const authHeader = req.headers.get("Authorization");
  const token = authHeader?.split(" ")[1] || req.cookies.get("token")?.value;
  const isApi = req.nextUrl.pathname.startsWith("/api/");

  if (!token) {
    if (isApi) {
      return NextResponse.json(
        {
          code: 401,
          message: "Authorization failed",
          data: { authorization: "Missing or invalid token" },
        },
        { status: 401 }
      );
    }
    const url = req.nextUrl.clone();
    url.pathname = "/admin/login";
    return NextResponse.redirect(url);
  }

  try {
    const decoded = await verifyToken(token);
    if (!decoded || typeof decoded === "string") {
      throw new Error("Invalid token");
    }

    const user = await getUserByToken(token);
    if (!user) {
      throw new Error("User not found");
    }

    const userJson = JSON.stringify(user);
    const res = NextResponse.next();
    res.headers.set("x-current-user", userJson);
    return res;
  } catch {
    if (isApi) {
      const res = NextResponse.json(
        {
          code: 401,
          message: "Authorization failed",
          data: { authorization: "Missing or invalid token" },
        },
        { status: 401 }
      );
      res.cookies.set("token", "", { maxAge: 0, path: "/" });
      return res;
    }

    const url = req.nextUrl.clone();
    url.pathname = "/admin/login";
    const res = NextResponse.redirect(url);
    res.cookies.set("token", "", { maxAge: 0, path: "/" });
    return res;
  }
}
