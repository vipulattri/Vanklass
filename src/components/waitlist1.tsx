"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { BackgroundLines } from "@/components/ui/background-lines";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";

interface Waitlist1Props {
  className?: string;
}

const ENGLISH_LEVELS = ["Beginner", "Elementary", "Intermediate", "Upper Intermediate", "Advanced", "Proficient"] as const;

// ISO 639-1 language codes — covers the world's major languages
const LANGUAGE_CODES = [
  "af","sq","am","ar","hy","az","eu","be","bn","bs","bg","ca","zh","hr","cs",
  "da","nl","en","et","fi","fr","gl","ka","de","el","gu","ht","ha","he","hi",
  "hu","is","ig","id","ga","it","ja","kn","kk","km","ko","ku","ky","lo","lv",
  "lt","lb","mk","mg","ms","ml","mt","mi","mr","mn","my","ne","nb","ps","fa",
  "pl","pt","pa","ro","ru","sm","sr","sn","sd","si","sk","sl","so","es","su",
  "sw","sv","tl","tg","ta","te","th","tr","uk","ur","uz","vi","cy","xh","yi","yo","zu",
];

function buildLanguageList() {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "language" });
    return LANGUAGE_CODES
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return LANGUAGE_CODES.map((code) => ({ code, name: code }));
  }
}

function detectNativeLanguage(): string {
  if (typeof navigator === "undefined") return "";
  const tag = navigator.language ?? "";
  const base = tag.split("-")[0];
  try {
    const names = new Intl.DisplayNames(["en"], { type: "language" });
    return names.of(base) ?? "";
  } catch {
    return "";
  }
}

// ISO 3166-1 alpha-2 country codes
const COUNTRY_CODES = [
  "AF","AL","DZ","AD","AO","AG","AR","AM","AU","AT","AZ","BS","BH","BD","BB",
  "BY","BE","BZ","BJ","BT","BO","BA","BW","BR","BN","BG","BF","BI","CV","KH",
  "CM","CA","CF","TD","CL","CN","CO","KM","CG","CR","HR","CU","CY","CZ","DK",
  "DJ","DM","DO","EC","EG","SV","GQ","ER","EE","SZ","ET","FJ","FI","FR","GA",
  "GM","GE","DE","GH","GR","GD","GT","GN","GW","GY","HT","HN","HU","IS","IN",
  "ID","IR","IQ","IE","IL","IT","JM","JP","JO","KZ","KE","KI","KW","KG","LA",
  "LV","LB","LS","LR","LY","LI","LT","LU","MG","MW","MY","MV","ML","MT","MH",
  "MR","MU","MX","FM","MD","MC","MN","ME","MA","MZ","MM","NA","NR","NP","NL",
  "NZ","NI","NE","NG","NO","OM","PK","PW","PA","PG","PY","PE","PH","PL","PT",
  "QA","RO","RU","RW","KN","LC","VC","WS","SM","ST","SA","SN","RS","SC","SL",
  "SG","SK","SI","SB","SO","ZA","SS","ES","LK","SD","SR","SE","CH","SY","TW",
  "TJ","TZ","TH","TL","TG","TO","TT","TN","TR","TM","TV","UG","UA","AE","GB",
  "US","UY","UZ","VU","VE","VN","YE","ZM","ZW",
];

function buildCountryList() {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return COUNTRY_CODES
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return COUNTRY_CODES.map((code) => ({ code, name: code }));
  }
}

function detectCountry(): string {
  if (typeof navigator === "undefined") return "";
  const tag = navigator.language ?? "";
  const parts = tag.split("-");
  if (parts.length < 2) return "";
  const regionCode = parts[parts.length - 1].toUpperCase();
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return names.of(regionCode) ?? "";
  } catch {
    return "";
  }
}

const baseSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().optional(),
  email: z.string().email("Please enter a valid email"),
});

const fullSchema = baseSchema.extend({
  origin_language: z.string().optional(),
  english_level: z.enum(ENGLISH_LEVELS, { error: "Please select your English level" }).optional().or(z.literal("")),
  country: z.string().optional(),
  phone: z.string().optional().refine(
    (val) => !val || isValidPhoneNumber(val),
    { message: "Please enter a valid phone number" }
  ),
});

type BaseForm = z.infer<typeof baseSchema>;
type FullForm = z.infer<typeof fullSchema>;

const Waitlist1 = ({ className }: Waitlist1Props) => {
  const t = useTranslations("Waitlist");
  const languages = useMemo(() => buildLanguageList(), []);
  const countries = useMemo(() => buildCountryList(), []);

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [resultOpen, setResultOpen] = useState(false);

  const {
    register,
    handleSubmit,
    trigger,
    setValue,
    control,
    formState: { errors },
    reset,
  } = useForm<FullForm>({
    resolver: zodResolver(fullSchema),
    mode: "onTouched",
  });

  function handleStartNow(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setEmailError("Please enter your email");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError("Please enter a valid email");
      return;
    }
    setEmailError("");
    setExpanded(false);
    reset({
      email: email.trim(),
      first_name: "",
      last_name: "",
      origin_language: detectNativeLanguage(),
      english_level: undefined,
      country: detectCountry(),
      phone: "",
    });
    setFormOpen(true);
  }

  function handleGetStarted(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setExpanded(true);
  }

  async function onSubmit(data: FullForm) {
    if (!expanded) return;
    setStatus("loading");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: data.first_name,
          last_name: data.last_name,
          email: data.email,
          origin_language: data.origin_language,
          english_level: data.english_level,
          phone: data.phone || undefined,
          country: data.country || undefined,
        }),
      });
      if (res.ok) {
        setStatus("success");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
    setFormOpen(false);
    setResultOpen(true);
  }

  function handleDialogClose(open: boolean) {
    setFormOpen(open);
    if (!open) setExpanded(false);
  }

  return (
    <section
      className={cn(
        "relative flex h-full min-h-screen w-screen items-center justify-center overflow-hidden py-32",
        className,
      )}
    >
      <BackgroundLines className="container flex w-full flex-col items-center justify-center px-4 md:h-full">
        <img
          src="/vanklass-logo.svg"
          alt="Vanklass"
          className="relative z-20 mb-6 h-16 w-auto"
        />
        <h2 className="relative z-20 py-2 text-center font-sans text-5xl font-semibold tracking-tighter md:py-10 lg:text-8xl">
          {t("title")}
        </h2>
        <p className="text-md mx-auto max-w-xl text-center text-muted-foreground lg:text-lg">
          {t("description")}
        </p>
        <form
          onSubmit={handleStartNow}
          className="relative z-20 mt-10 flex w-full max-w-md flex-col gap-1"
        >
          <div className="flex items-center gap-3 rounded-full p-1">
            <Input
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(""); }}
              className={cn(
                "h-10 w-full rounded-xl border-none bg-muted shadow-none ring-0 focus-visible:ring-0 focus-visible:outline-none active:ring-0 active:outline-0",
                emailError && "ring-1 ring-destructive"
              )}
              placeholder={t("placeholder")}
              disabled={status === "success"}
            />
            <Button type="submit" className="h-10 rounded-xl shrink-0" disabled={status === "success"}>
              {t("cta")}
            </Button>
          </div>
          {emailError && <p className="text-xs text-destructive pl-2">{emailError}</p>}
        </form>
        <div className="mt-10 flex items-center gap-2">
          <span className="inline-flex items-center -space-x-2.5">
            {Array.from({ length: 6 }).map((_, index) => (
              <Avatar key={index} className="size-8">
                <AvatarImage
                  src={`https://deifkwefumgah.cloudfront.net/shadcnblocks/block/guri3/avatar${index + 1}.png`}
                  alt="placeholder"
                />
              </Avatar>
            ))}
          </span>
          <p className="tracking-tight text-muted-foreground/80">{t("social")}</p>
        </div>
      </BackgroundLines>

      <footer className="absolute bottom-0 w-full py-4 text-center text-sm text-muted-foreground">
        {t("footer", { year: new Date().getFullYear() })}{" "}
        <a href="https://odessos.biz" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground transition-colors">
          odessos.biz
        </a>
      </footer>

      {/* Full details modal */}
      <Dialog open={formOpen} onOpenChange={handleDialogClose}>
        <DialogContent className="overflow-hidden">
          <DialogHeader>
            <DialogTitle>{t("modalTitle")}</DialogTitle>
            <DialogDescription>{t("modalDescription")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 pt-2">
            {/* Always-visible fields */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="first_name">{t("firstName")}</Label>
                <Input id="first_name" {...register("first_name")} className={cn(errors.first_name && "border-destructive")} />
                {errors.first_name && <p className="text-xs text-destructive">{errors.first_name.message}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="last_name">{t("lastName")}</Label>
                <Input id="last_name" {...register("last_name")} className={cn(errors.last_name && "border-destructive")} />
                {errors.last_name && <p className="text-xs text-destructive">{errors.last_name.message}</p>}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="modal_email">{t("emailLabel")}</Label>
              <Input id="modal_email" type="email" {...register("email")} className={cn(errors.email && "border-destructive")} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            {/* Expandable fields */}
            <AnimatePresence>
              {expanded && (
                <motion.div
                  key="extra-fields"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="flex flex-col gap-4 overflow-hidden"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>{t("originLanguage")}</Label>
                      <Controller
                        name="origin_language"
                        control={control}
                        render={({ field }) => (
                          <SearchableSelect
                            options={languages.map(({ name }) => ({ value: name, label: name }))}
                            value={field.value ?? ""}
                            onChange={field.onChange}
                            placeholder={t("originLanguagePlaceholder")}
                            searchPlaceholder="Search language…"
                            className={cn(errors.origin_language && "border-destructive")}
                          />
                        )}
                      />
                      {errors.origin_language && <p className="text-xs text-destructive">{errors.origin_language.message}</p>}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="english_level">{t("englishLevel")}</Label>
                      <select
                        id="english_level"
                        {...register("english_level")}
                        className={cn(
                          "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                          errors.english_level && "border-destructive"
                        )}
                      >
                        <option value="">{t("englishLevelPlaceholder")}</option>
                        {ENGLISH_LEVELS.map((level) => (
                          <option key={level} value={level}>{level}</option>
                        ))}
                      </select>
                      {errors.english_level && <p className="text-xs text-destructive">{errors.english_level.message}</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>{t("country")}</Label>
                      <Controller
                        name="country"
                        control={control}
                        render={({ field }) => (
                          <SearchableSelect
                            options={countries.map(({ name }) => ({ value: name, label: name }))}
                            value={field.value ?? ""}
                            onChange={field.onChange}
                            placeholder={t("countryPlaceholder")}
                            searchPlaceholder="Search country…"
                          />
                        )}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="phone">{t("phone")}</Label>
                      <Controller
                        name="phone"
                        control={control}
                        render={({ field }) => (
                          <PhoneInput
                            id="phone"
                            international
                            defaultCountry="US"
                            value={field.value ?? ""}
                            onChange={field.onChange}
                            className={cn(
                              "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                              errors.phone && "border-destructive"
                            )}
                          />
                        )}
                      />
                      {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                {t("cancel")}
              </Button>
              {expanded ? (
                <Button type="submit" disabled={status === "loading"}>
                  {status === "loading" ? "…" : t("submit")}
                </Button>
              ) : (
                <Button type="button" onClick={handleGetStarted}>
                  {t("getStarted")}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Result modal */}
      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{status === "success" ? "🎉" : "⚠️"}</DialogTitle>
            <DialogDescription>
              {status === "success" ? t("success") : t("error")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setResultOpen(false)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export { Waitlist1 };
