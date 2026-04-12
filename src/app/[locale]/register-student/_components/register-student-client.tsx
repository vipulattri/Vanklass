"use client";

import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

function buildRegisterPayload(user: {
  firstName: string | null;
  lastName: string | null;
  emailAddresses: { emailAddress: string }[];
  primaryEmailAddress?: { emailAddress: string } | null;
}) {
  const email =
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    "";
  const fallbackName =
    email.split("@")[0]?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 50) || "User";
  const firstName =
    user.firstName && user.firstName.length >= 2
      ? user.firstName.slice(0, 50)
      : fallbackName.length >= 2
        ? fallbackName
        : "User";
  const lastName =
    user.lastName && user.lastName.length >= 2
      ? user.lastName.slice(0, 50)
      : "User";
  return { firstName, lastName, email };
}

async function registerStudentViaApi(
  user: Parameters<typeof buildRegisterPayload>[0]
): Promise<{ ok: true; studentId?: string } | { ok: false; error: string }> {
  const body = buildRegisterPayload(user);
  const res = await fetch("/api/student-profiles/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error:
        (data as { message?: string }).message ??
        (data as { error?: string }).error ??
        "Failed to register.",
    };
  }
  const studentId =
    (data as { data?: { studentId?: string; id?: string } }).data?.studentId ??
    (data as { data?: { studentId?: string; id?: string } }).data?.id;
  return studentId != null ? { ok: true, studentId: String(studentId) } : { ok: true };
}

export default function RegisterStudentClient() {
  const { user } = useUser();
  const router = useRouter();
  const t = useTranslations("RegisterStudentPage");
  const [error, setError] = useState("");
  const hasRun = useRef(false);

  useEffect(() => {
    if (!user || hasRun.current) return;
    hasRun.current = true;

    const metadata = user.publicMetadata as { studentId?: string } | undefined;
    if (metadata?.studentId) {
      router.replace("/");
      return;
    }

    let cancelled = false;
    registerStudentViaApi(user).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        router.replace("/");
      } else {
        setError(result.error);
        hasRun.current = false;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, router]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4">
        <p className="text-sm text-destructive">{error}</p>
        <button
          type="button"
          onClick={async () => {
            setError("");
            if (user) {
              hasRun.current = true;
              const result = await registerStudentViaApi(user);
              if (result.ok) {
                router.replace("/");
              } else {
                setError(result.error);
                hasRun.current = false;
              }
            }
          }}
          className="text-sm underline"
        >
          {t("tryAgain")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <p className="text-muted-foreground">{t("settingUp")}</p>
    </div>
  );
}
