import jwt from "jsonwebtoken";
import { getJwtSecret } from "@/lib/env";

export function generateToken(payload: object) {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: "7d",
    algorithm: "HS256",
  });
}

export function verifyToken(token: string) {
  try {
    return jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });
  } catch {
    return null;
  }
}
