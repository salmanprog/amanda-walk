export const runtime = "nodejs";
import UsersController, { ExtendedUser } from "@/controllers/UsersController";
import { NextResponse } from "next/server";
import { saveSafeUploadedImage } from "@/lib/security/safeUpload";

// ------------------- GET (show) -------------------
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const controller = new UsersController(_req);
    const id = parseInt(params.id, 10);
    return await controller.show(id);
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
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ code: 400, message: "Invalid user ID" }, { status: 400 });
  }

  const contentType = request.headers.get("content-type") || "";
  let data: Partial<ExtendedUser> = {};

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();

      // 🧠 Handle text fields + image upload
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          (data as Record<string, any>)[key] = value;
        } else if (value instanceof Blob && key === "image") {
          const saved = await saveSafeUploadedImage(value as File, "", (value as File).name);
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
        { code: 415, message: "Unsupported Media Type. Use JSON or form-data." },
        { status: 415 }
      );
    }

// 🔹 Update using controller
    const controller = new UsersController(request, data);
    return await controller.update(id, data);
  } catch (error: unknown) {
    console.error("❌ Error in PATCH:", error);
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}



// ------------------- DELETE (destroy) -------------------
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const id = parseInt(params.id, 10);
    const controller = new UsersController();
    return await controller.destroy(id);
  } catch (error: unknown) {
    return NextResponse.json(
      { code: 500, message: "Internal Server Error" },
      { status: 500 }
    );
  }
}
