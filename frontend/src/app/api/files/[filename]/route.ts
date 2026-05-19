import { NextRequest } from "next/server";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  try {
    const userId = request.nextUrl.searchParams.get("userId");
    if (!userId) {
      return new Response(JSON.stringify({ detail: "userId is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const backendResponse = await fetch(
      `${BACKEND_URL}/files/${encodeURIComponent(filename)}?userId=${encodeURIComponent(userId)}`,
      { method: "DELETE" }
    );
    const data = await backendResponse.json().catch(() => ({ detail: "Invalid response" }));
    return new Response(JSON.stringify(data), {
      status: backendResponse.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ detail: "Failed to connect to backend" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}
