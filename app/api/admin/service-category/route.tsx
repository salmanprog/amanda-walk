export const runtime = "nodejs";
import AdminServiceCategoryController from "@/controllers/AdminServiceCategoryController";
import type { ExtendedBlog } from "@/resources/AdminBlogResource";
import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { verifyToken } from "@/utils/jwt";
import { ExtendedAdminServiceCategory } from "@/resources/AdminServiceCategoryResources";
import { saveSafeUploadedImage } from "@/lib/security/safeUpload";

interface DecodedToken {
  id: string;
  [key: string]: unknown;
}

// ------------------- POST (store) -------------------
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  let data: Partial<ExtendedAdminServiceCategory> = {};

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const folderName = 'service-category';
      const uploadDir = path.join(process.cwd(), "public", "uploads", folderName);
      await fs.mkdir(uploadDir, { recursive: true });

      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          (data as Record<string, any>)[key] = value;
        } else if (value instanceof Blob && key === "image") {
          const file = value as File;
          const saved = await saveSafeUploadedImage(file, folderName);
          if (!saved.ok) {
            return NextResponse.json(
              { code: saved.status, message: saved.message },
              { status: saved.status }
            );
          }
          (data as Record<string, any>).imageUrl = saved.relativeUrl;
        }
      }
    } else if (contentType.includes("application/json")) {
      data = await request.json();
    } else {
      return NextResponse.json(
        { code: 415, message: "Unsupported Media Type" },
        { status: 415 }
      );
    }

    const controller = new AdminServiceCategoryController(request, data);
    return await controller.store(data);
  } catch (error: unknown) {
    console.error("Error uploading service category image:", error);
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}

// ------------------- GET (list all service categories) -------------------
async function getUserFromRequest(req: Request): Promise<DecodedToken | null> {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return null;
    
    const token = authHeader.split(" ")[1]; // Bearer token
    const decoded = await verifyToken(token);

    if (!decoded || typeof decoded === "string") return null; // invalid token
    return decoded as DecodedToken;
  } catch (err) {
    return null; // catch any verify error
  }
}

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
 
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

  const controller = new AdminServiceCategoryController(req, { id: Number(user.id) });
  return controller.index();
}

