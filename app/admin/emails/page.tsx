"use client";

import { Suspense, useState } from "react";
import { ListSkeleton, LoadError, Pager } from "@/components/admin/ListStates";
import { sendJson } from "@/components/admin/sendJson";
import useAdminList, { type ListPage } from "@/components/admin/useAdminList";
import { indiaTime } from "@/lib/format";

type Email = {
  id: string;
  kind: string;
  recipient: string;
  subject: string | null;
  time: string;
  failed: boolean;
  reason: string | null;
  mayHaveSent: boolean;
  canResend: boolean;
};

function Emails() {
  const list = useAdminList<ListPage & { items: Email[] }>("/admin/emails", "/api/admin/emails", "Failed to load emails.");
  const { result } = list;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  function clearMessages() {
    setMessage("");
    setError("");
  }

  async function send({ id, mayHaveSent }: Email) {
    if (mayHaveSent && !window.confirm("This email may already have been sent, so it may arrive twice. Send it again?")) {
      return;
    }
    clearMessages();
    setBusyId(id);
    try {
      const { ok, data } = await sendJson("/api/admin/emails", "POST", { id });
      if (ok && data.status === "SENT") setMessage("Email sent.");
      else setError(ok ? `Not sent. ${data.reason}.` : data.error || "Failed to send the email.");
      // Loads again: a sent email leaves the list, and the rest show how they stand now.
      list.retry();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="sticky top-2 z-10" aria-live="polite">
        {message && <p className="notice-success mt-4">{message}</p>}
      </div>
      {error && (
        <p role="alert" className="notice-error sticky top-2 z-10 mt-4">
          {error}
        </p>
      )}
      {list.loading && <ListSkeleton label="Loading emails…" />}
      {list.error && <LoadError message={list.error} onRetry={list.retry} />}

      {result && (
        <>
          {result.total === 0 ? (
            <p role="status" className="notice mt-4">
              No emails need attention.
            </p>
          ) : (
            <p role="status" className="mt-4 text-sm font-semibold text-mist-700">
              {result.total.toLocaleString("en-IN")} {result.total === 1 ? "email" : "emails"}
            </p>
          )}

          <div className="mt-2 space-y-3">
            {result.items.map((email) => (
              <article key={email.id} className="card break-words">
                <span className="badge">{email.failed ? "Failed" : "Not known if it was sent"}</span>
                <h2 id={`email-${email.id}`} className="mt-3 text-lg">
                  {email.kind}
                </h2>
                <p className="mt-1 text-sm">{email.subject}</p>
                <dl className="mt-2 space-y-1 text-sm text-mist-700">
                  <div>
                    <dt className="inline font-semibold">To: </dt>
                    <dd className="inline">{email.recipient || "No address"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Last tried: </dt>
                    <dd className="inline">{indiaTime(email.time)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Reason: </dt>
                    <dd className="inline">{email.reason ?? "Sending was cut off before it finished"}</dd>
                  </div>
                </dl>
                {email.canResend && (
                  <button
                    type="button"
                    className="btn-outline mt-3 w-full sm:w-auto"
                    aria-describedby={`email-${email.id}`}
                    disabled={busyId !== null}
                    onClick={() => send(email)}
                  >
                    {busyId === email.id ? "Sending…" : "Send again"}
                  </button>
                )}
              </article>
            ))}
          </div>

          <Pager
            result={result}
            onPage={(page) => {
              clearMessages();
              list.goToPage(page);
            }}
          />
        </>
      )}
    </>
  );
}

export default function AdminEmailsPage() {
  return (
    <main className="wrap max-w-3xl py-8">
      <h1 className="page-title">Emails</h1>
      <p className="mt-2 text-sm text-mist-700">
        Emails that did not go out, or may not have. Orders and requests are saved even when an email fails. Fix the cause,
        then send it again.
      </p>
      <Suspense fallback={<ListSkeleton label="Loading emails…" />}>
        <Emails />
      </Suspense>
    </main>
  );
}
