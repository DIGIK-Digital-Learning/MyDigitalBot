import { withSessionReadAccess } from "@/lib/db/readAccess";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import {
  createTagForOrg,
  deleteTagForOrg,
  listTagsForOrg,
  updateTagForOrg,
} from "@/lib/services/users/tags.service";
import {
  cleanPatch,
  handleApiError,
  requireOrgForTag,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

const ALLOWED_TAG_PATCH_FIELDS = [
  "name",
  "color",
  "is_archived",
];

const MAX_TAG_NAME_LENGTH = 100;
const MAX_COLOR_LENGTH = 50;

function validateName(value, { required = false } = {}) {
  if (value == null) {
    return required
      ? { error: "Tag name is required." }
      : { value: undefined };
  }

  if (typeof value !== "string") {
    return { error: "Tag name must be a string." };
  }

  const normalized = value.trim();

  if (!normalized) {
    return { error: "Tag name cannot be empty." };
  }

  if (normalized.length > MAX_TAG_NAME_LENGTH) {
    return {
      error: `Tag name must not exceed ${MAX_TAG_NAME_LENGTH} characters.`,
    };
  }

  return { value: normalized };
}

function validateColor(value) {
  if (value == null || value === "") {
    return { value: null };
  }

  if (typeof value !== "string") {
    return { error: "Tag color must be a string." };
  }

  const normalized = value.trim();

  if (normalized.length > MAX_COLOR_LENGTH) {
    return {
      error: `Tag color must not exceed ${MAX_COLOR_LENGTH} characters.`,
    };
  }

  return { value: normalized || null };
}

/*
 * O nome repete-se quando o slug já existe na organização (índice
 * tags_org_slug_uidx). É um erro de quem pede, não do servidor.
 */
function duplicateNameResponse(error) {
  if (error?.code !== "23505") return null;

  return NextResponse.json(
    {
      error: "A tag with this name already exists.",
      code: "tag_name_taken",
    },
    { status: 409 },
  );
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const rawOrgId = searchParams.get("orgId");

    if (rawOrgId == null || rawOrgId === "") {
      return NextResponse.json(
        { error: "Missing orgId" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(rawOrgId, { permission: [PERMISSIONS.USERS_VIEW, PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS, PERMISSIONS.AUTOMATIONS_EDIT] });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      return NextResponse.json(await listTagsForOrg(orgAuth));
    });
  } catch (error) {
    return handleApiError(
      error,
      "Failed to load tags",
    );
  }
}

export async function POST(req) {
  try {
    let body;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    const { orgId, name, color } = body;

    if (orgId == null || orgId === "") {
      return NextResponse.json(
        { error: "Missing orgId" },
        { status: 400 },
      );
    }

    const nameResult = validateName(name, {
      required: true,
    });

    if (nameResult.error) {
      return NextResponse.json(
        { error: nameResult.error },
        { status: 400 },
      );
    }

    const colorResult = validateColor(color);

    if (colorResult.error) {
      return NextResponse.json(
        { error: colorResult.error },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.USERS_GROUPS });
    if (orgAuth.error) return orgAuth.error;

    const tag = await createTagForOrg(orgAuth, {
      name: nameResult.value,
      color: colorResult.value,
    });

    return NextResponse.json(
      tag,
      { status: 201 },
    );
  } catch (error) {
    return (
      duplicateNameResponse(error) ??
      handleApiError(error, "Failed to create tag")
    );
  }
}

export async function PATCH(req) {
  try {
    let body;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    const { id, ...fields } = body;

    const orgAuth = await requireOrgForTag(id, { permission: PERMISSIONS.USERS_GROUPS });
    if (orgAuth.error) return orgAuth.error;

    const patch = cleanPatch(
      fields,
      ALLOWED_TAG_PATCH_FIELDS,
    );

    if (!Object.keys(patch).length) {
      return NextResponse.json(
        {
          error:
            "No valid fields provided to update.",
        },
        { status: 400 },
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "name",
      )
    ) {
      const nameResult = validateName(patch.name);

      if (nameResult.error) {
        return NextResponse.json(
          { error: nameResult.error },
          { status: 400 },
        );
      }

      patch.name = nameResult.value;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "color",
      )
    ) {
      const colorResult = validateColor(patch.color);

      if (colorResult.error) {
        return NextResponse.json(
          { error: colorResult.error },
          { status: 400 },
        );
      }

      patch.color = colorResult.value;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        patch,
        "is_archived",
      ) &&
      typeof patch.is_archived !== "boolean"
    ) {
      return NextResponse.json(
        {
          error:
            "is_archived must be a boolean.",
        },
        { status: 400 },
      );
    }

    const updated = await updateTagForOrg(orgAuth, patch);

    return NextResponse.json(updated);
  } catch (error) {
    return (
      duplicateNameResponse(error) ??
      handleApiError(error, "Failed to update tag")
    );
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get("id");

    if (rawId == null || rawId === "") {
      return NextResponse.json(
        { error: "Missing tag id" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOrgForTag(rawId, { permission: PERMISSIONS.USERS_GROUPS });
    if (orgAuth.error) return orgAuth.error;

    await deleteTagForOrg(orgAuth);

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Failed to delete tag",
    );
  }
}