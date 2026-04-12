"use client";

import { Waitlist1 } from "@/components/waitlist1";
import LocaleSwitcher from "./locale-switcher";

export default function HomeClient() {
  return (
    <>
      <div className="absolute top-8 right-4 z-50">
        <LocaleSwitcher />
      </div>
      <Waitlist1 />
    </>
  );
}
