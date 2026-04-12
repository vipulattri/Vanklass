import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import SignInClient from "./_components/sign-in-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "SignInPage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function SignInPage() {
  return <SignInClient />;
}
