import { NextResponse } from "next/server";

const backendUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:5268").replace(/\/$/, "");

export async function GET() {
  try {
    const response = await fetch(`${backendUrl}/api/announcement-banner`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json({ isActive: false, message: "" }, { status: 200 });
    }

    return NextResponse.json(await response.json(), { status: 200 });
  } catch {
    return NextResponse.json({ isActive: false, message: "" }, { status: 200 });
  }
}
