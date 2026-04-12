"use client";

import Image from "next/image";
import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import LocaleSwitcher from "@/app/[locale]/_components/locale-switcher";
import { useMemo } from "react";

const appearance = {
  elements: {
    rootBox: "w-full max-w-xl mx-auto shadow-lg",
    cardBox: "w-full",
    card: "w-full",
  },
};

export default function SignUpClient() {
  // Full-URL fallback so redirect stays on current origin.
  const fallbackUrl = useMemo(
    () =>
      typeof window !== "undefined"
        ? `${window.location.origin}/register-student`
        : "/register-student",
    []
  );

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center gap-8 p-4"
      style={{ backgroundColor: "#F4F4F4" }}
    >
      <div className="absolute top-3 right-4">
        <LocaleSwitcher />
      </div>
      <Link
        href="/"
        className="flex shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7756fd] focus-visible:ring-offset-2 rounded-lg"
      >
        <Image
          src="/vanklass-logo.svg"
          alt="Vanklass"
          width={200}
          height={200}
          className="h-12 w-auto sm:h-14"
          priority
        />
      </Link>
      <SignUp
        appearance={appearance}
        signInUrl="/sign-in"
        fallbackRedirectUrl={fallbackUrl}
        signInFallbackRedirectUrl="/"
      />
    </div>
  );
}
