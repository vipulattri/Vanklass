"use client";

import Image from "next/image";
import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import LocaleSwitcher from "@/app/[locale]/_components/locale-switcher";

const appearance = {
  elements: {
    rootBox: "w-full max-w-xl mx-auto shadow-lg",
    cardBox: "w-full",
    card: "w-full",
  },
};

export default function SignInClient() {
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
      <SignIn
        appearance={appearance}
        routing="hash"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
      />
    </div>
  );
}
