import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { PRODUCT } from "@/config/product";
import { sessionIsOwner } from "@/lib/owner";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await auth();
  if (sessionIsOwner(session)) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="grid w-full max-w-sm gap-8 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface)] p-8">
        <Link className="brand" href="/" aria-label={`${PRODUCT.name} — home`}>
          {PRODUCT.name}
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Sign in</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            This is a private, single-owner workspace.
          </p>
        </div>
        {error ? (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] bg-[var(--surface-2)] px-3.5 py-3 text-sm text-[var(--danger)]"
          >
            {error === "AccessDenied"
              ? "This account is not allowed."
              : "Sign-in failed. Try again."}
          </p>
        ) : null}
        <form
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: "/" });
          }}
        >
          <Button className="w-full" type="submit">
            Continue with GitHub
          </Button>
        </form>
      </div>
    </main>
  );
}
