// utils/jwt.ts
import { SignJWT, jwtVerify, JWTPayload } from "jose";
import { getJwtSecret } from "@/lib/env";

function getSecretKey() {
  return new TextEncoder().encode(getJwtSecret());
}

export async function signToken(payload: object) {
  return new SignJWT(payload as JWTPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    return payload;
  } catch {
    return null;
  }
}
