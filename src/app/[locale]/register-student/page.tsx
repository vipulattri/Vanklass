import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import RegisterStudentClient from "./_components/register-student-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "RegisterStudentPage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function RegisterStudentPage() {
  return <RegisterStudentClient />;
}
