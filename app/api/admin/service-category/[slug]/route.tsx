export const runtime = "nodejs";
import AdminServiceCategoryController from "@/controllers/AdminServiceCategoryController";
import type { ExtendedAdminServiceCategory } from "@/resources/AdminServiceCategoryResources";
import { NextResponse } from "next/server";
import { saveSafeUploadedImage } from "@/lib/security/safeUpload";

// ------------------- GET (show) -------------------
export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const params = await context.params;
  try {
    const controller = new AdminServiceCategoryController(_req);
    const slug = params.slug;
    return await controller.showSlug(String(slug));
  } catch (error: unknown) {
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}

// ------------------- PATCH (update) -------------------
export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const params = await context.params;
  const slug = params.slug;

  const contentType = request.headers.get("content-type") || "";
  let data: Partial<ExtendedAdminServiceCategory> = {};

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      let hasImage = false;
      
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          (data as Record<string, any>)[key] = value;
        } else if (value instanceof Blob && key === "image" && value.size > 0) {
          hasImage = true;
          const saved = await saveSafeUploadedImage(value as File, "service-category", (value as File).name);
          if (!saved.ok) {
            return NextResponse.json(
              { code: saved.status, message: saved.message },
              { status: saved.status }
            );
          }
          (data as Record<string, any>).imageUrl = saved.relativeUrl;
        }
      }
      // imageUrl is only included in data if a new image was uploaded
    } else if (contentType.includes("application/json")) {
      data = await request.json();
      // If imageUrl is explicitly set to null/empty in JSON, it will be included
      // Otherwise, imageUrl won't be in the data object, so it won't be updated
    } else {
      return NextResponse.json(
        { code: 415, message: "Unsupported Media Type. Use JSON or form-data." },
        { status: 415 }
      );
    }

    const controller = new AdminServiceCategoryController(request, data);
    return controller.updateBySlug(slug, data);
  } catch (error: unknown) {
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}

// ------------------- DELETE (destroy) -------------------
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const params = await context.params;
  try {
    const slug = params.slug;
    const controller = new AdminServiceCategoryController(_req);
    return await controller.destroyBySlug(slug);
  } catch (error: unknown) {
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}

