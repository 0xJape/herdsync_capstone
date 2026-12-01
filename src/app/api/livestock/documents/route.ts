import { requireRole } from "@/lib/auth";
import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { uploadDirectory } from "@/lib/uploads";
import path from "node:path";

const types = {
  "application/pdf": { extension: "pdf", signature: (bytes: Buffer) => bytes.subarray(0, 5).toString() === "%PDF-" },
  "image/jpeg": { extension: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  "image/webp": { extension: "webp", signature: (bytes: Buffer) => bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" },
} as const;

function safeName(name: unknown, fallback: string) {
  if (typeof name !== "string") return fallback;
  const cleaned = path.basename(name).replace(/[\u0000-\u001f<>:"/\\|?*]/g, "").trim().slice(0, 255);
  return cleaned || fallback;
}

export async function POST(request: NextRequest) {
  const auth = await requireRole("admin", "veterinarian", "farm_aide");
  if ("response" in auth) return auth.response;
  const { document, name } = await request.json() as { document?: unknown; name?: unknown };
  if (typeof document !== "string") return NextResponse.json({ error: "Document is required" }, { status: 400 });
  const match = document.match(/^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return NextResponse.json({ error: "Document must be a PDF, JPEG, PNG, or WebP file" }, { status: 400 });
  const type = match[1] as keyof typeof types;
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) return NextResponse.json({ error: "Document must be 10 MB or smaller" }, { status: 400 });
  if (!types[type].signature(bytes)) return NextResponse.json({ error: "Document content does not match its file type" }, { status: 400 });
  const filename = `${randomUUID()}.${types[type].extension}`;
  const directory = uploadDirectory("cattle");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, filename), bytes, { flag: "wx" });
  return NextResponse.json({ url: `/uploads/cattle/${filename}`, name: safeName(name, `document.${types[type].extension}`), size: bytes.length, type }, { status: 201 });
}
