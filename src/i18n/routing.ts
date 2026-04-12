import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "es", "fr", "ja", "ko"],
  defaultLocale: "en",
});
