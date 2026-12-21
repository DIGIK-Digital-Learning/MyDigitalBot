import { NextResponse } from "next/server";
import { parsePositiveInt } from "@/lib/auth/guards";
import { syncBirdReadReceipts } from "@/lib/services/broadcast/readChains/syncBirdReadReceipts";

export const runtime = "nodejs";

function isAuthorized(req) {
  const secret = process.env.CRON_SECRET;

  if (!secret) return false;

  const authHeader = req.headers.get("authorization");
  const cronHeader = req.headers.get("x-cron-secret");

  return authHeader === `Bearer ${secret}` || cronHeader === secret;
}

function parseUuid(value) {
  if (typeof value !== "string") return null;

  const normalized = value.trim();

  const isValidUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      normalized,
    );

  return isValidUuid ? normalized : null;
}

export async function POST(req) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => ({}));

    const {
      organizationId: rawOrganizationId = null,
      threadId: rawThreadId = null,
      scheduledBroadcastId: rawScheduledBroadcastId = null,
      limit: rawLimit = 50,
      maxAgeHours: rawMaxAgeHours = 168,
    } = body;

    const organizationId =
      rawOrganizationId == null || rawOrganizationId === ""
        ? null
        : parsePositiveInt(rawOrganizationId);

    const threadId =
      rawThreadId == null || rawThreadId === ""
        ? null
        : parsePositiveInt(rawThreadId);

    const scheduledBroadcastId =
      rawScheduledBroadcastId == null ||
      rawScheduledBroadcastId === ""
        ? null
        : parseUuid(rawScheduledBroadcastId);

    const limit = parsePositiveInt(rawLimit);
    const maxAgeHours = parsePositiveInt(rawMaxAgeHours);

    if (
      rawOrganizationId != null &&
      rawOrganizationId !== "" &&
      !organizationId
    ) {
      return NextResponse.json(
        { error: "Invalid organization id" },
        { status: 400 },
      );
    }

    if (
      rawThreadId != null &&
      rawThreadId !== "" &&
      !threadId
    ) {
      return NextResponse.json(
        { error: "Invalid thread id" },
        { status: 400 },
      );
    }

    if (
      rawScheduledBroadcastId != null &&
      rawScheduledBroadcastId !== "" &&
      !scheduledBroadcastId
    ) {
      return NextResponse.json(
        { error: "Invalid scheduled broadcast id" },
        { status: 400 },
      );
    }

    if (!limit || limit > 500) {
      return NextResponse.json(
        { error: "Invalid limit" },
        { status: 400 },
      );
    }

    if (!maxAgeHours || maxAgeHours > 8760) {
      return NextResponse.json(
        { error: "Invalid maxAgeHours" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      await syncBirdReadReceipts({
        organizationId,
        threadId,
        scheduledBroadcastId,
        limit,
        maxAgeHours,
      }),
    );
  } catch (error) {
    console.error("[sync-read-receipts] failed:", error);

    const status =
      Number.isInteger(error?.status) &&
      error.status >= 400 &&
      error.status <= 599
        ? error.status
        : 500;

    return NextResponse.json(
      {
        ok: false,
        error:
          status >= 500
            ? "Failed to sync read receipts"
            : error.message,
      },
      { status },
    );
  }
}
