import { notFound } from "next/navigation";

import { isSignupEnabled } from "@/lib/auth/signupEnabled";

import SignupForm from "./SignupForm";

/* Registo de empresas pelo site (#246), só com o interruptor ligado. */
export default function SignupPage() {
  if (!isSignupEnabled()) notFound();

  return (
    <SignupForm turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} />
  );
}
