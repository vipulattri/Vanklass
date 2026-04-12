import { NextRequest } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import {
  validateApiAuthWithRetry,
  createSuccessResponse,
  handleBackendError,
  makeBackendCallWithRetry,
} from "@/lib/server-auth-utils";
import { serverApi } from "@/lib/server-api-client";

/**
 * After registration: save studentId and userRole to Clerk publicMetadata.
 */
async function applyPostRegistrationClerkUpdates(
  userId: string,
  studentId: string | null
): Promise<void> {
  if (!studentId) return;

  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  await client.users.updateUserMetadata(userId, {
    publicMetadata: {
      ...(user.publicMetadata as Record<string, unknown>),
      studentId,
      userRole: "student",
    },
  });
}

export async function POST(request: NextRequest) {
  const authResult = await validateApiAuthWithRetry();
  if (!authResult.success) return authResult.response!;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const response = await makeBackendCallWithRetry(
      (token) =>
        serverApi.post<{ studentId?: string; id?: string }>(
          "/student-profiles/register",
          body,
          token
        ),
      authResult
    );
    if (!response.success) {
      throw new Error(response.error ?? "Failed to register student profile");
    }

    const rawId = response.data?.studentId ?? response.data?.id;
    const studentId = rawId != null ? String(rawId) : null;
    if (authResult.userId) {
      await applyPostRegistrationClerkUpdates(authResult.userId, studentId);
    }
    return createSuccessResponse(
      response.data,
      "Student profile registered successfully"
    );
  } catch (error) {
    return handleBackendError(error, "register student profile");
  }
}
