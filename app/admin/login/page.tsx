"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Field from "@/components/Field";
import { adminReturnPath } from "@/lib/adminReturn";

export default function AdminLoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    const formData = new FormData(event.currentTarget);
    try {
      const result = await signIn("credentials", {
        email: formData.get("email") as string,
        password: formData.get("password") as string,
        redirect: false,
      });

      if (!result?.error) {
        return router.push(adminReturnPath(new URLSearchParams(window.location.search).get("callbackUrl")));
      }
      setError("Invalid admin email or password.");
    } catch {
      setError("Could not reach the server. Please try again.");
    }
    setBusy(false);
  }

  return (
    <main className="wrap section max-w-sm">
      <h1 className="page-title">Admin login</h1>
      <form onSubmit={handleSubmit} className="card mt-6 space-y-4">
        <Field id="admin-email" name="email" type="email" label="Email" autoComplete="username" required />
        <Field id="admin-password" name="password" type="password" label="Password" autoComplete="current-password" required />
        {error && (
          <p role="alert" className="notice-error">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Log in"}
        </button>
      </form>
    </main>
  );
}
