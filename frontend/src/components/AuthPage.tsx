"use client";

import { FormEvent, useState } from "react";

const USER_API_BASE = process.env.NEXT_PUBLIC_USER_API_BASE || "http://localhost:5000/api/users";

export type AuthUser = {
  id: string;
  email: string;
  createdAt?: string;
};

type AuthMode = "signin" | "signup";
type SubmitStatus = "idle" | "submitting" | "error";

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [message, setMessage] = useState("");

  const isSignup = mode === "signup";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setMessage("");

    try {
      const response = await fetch(`${USER_API_BASE}/${isSignup ? "signup" : "signin"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.message || "Authentication failed.");
      }

      onAuthenticated(data);
      setEmail("");
      setPassword("");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not connect to the auth server.");
    } finally {
      setStatus((currentStatus) => (currentStatus === "submitting" ? "idle" : currentStatus));
    }
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setStatus("idle");
    setMessage("");
  }

  return (
    <main className="min-h-full bg-[#f0f0f3] px-4 py-6">
      <section className="mx-auto flex min-h-[calc(100vh-48px)] w-full max-w-md flex-col justify-center">
        <div className="border border-[#d9d9e0] bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h1 className="text-xl font-bold text-[#1c2024]">RAG-LMX</h1>
            <p className="mt-1 text-sm text-[#60646c]">
              {isSignup ? "Create an account to start using the app." : "Sign in to continue to your workspace."}
            </p>
          </div>

          <div className="mb-4 grid grid-cols-2 border border-[#d9d9e0] p-1">
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className={`h-9 text-sm font-semibold transition ${
                !isSignup ? "bg-[#1c2024] text-white" : "text-[#60646c] hover:bg-[#f8f8fa]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`h-9 text-sm font-semibold transition ${
                isSignup ? "bg-[#1c2024] text-white" : "text-[#60646c] hover:bg-[#f8f8fa]"
              }`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-4">
            <label className="grid gap-1.5 text-xs font-medium text-[#3f444b]">
              Email
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value.trim())}
                type="email"
                autoComplete="email"
                required
                className="h-11 border border-[#c7c9d1] bg-white px-3 text-sm text-[#1c2024] outline-none transition focus:border-[#007a5a] focus:ring-2 focus:ring-[#007a5a]/15"
                placeholder="name@example.com"
              />
            </label>

            <label className="grid gap-1.5 text-xs font-medium text-[#3f444b]">
              Password
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={isSignup ? 8 : undefined}
                required
                className="h-11 border border-[#c7c9d1] bg-white px-3 text-sm text-[#1c2024] outline-none transition focus:border-[#007a5a] focus:ring-2 focus:ring-[#007a5a]/15"
                placeholder={isSignup ? "8+ characters" : "Your password"}
              />
            </label>

            <button
              type="submit"
              disabled={status === "submitting"}
              className="h-11 bg-[#007a5a] px-4 text-sm font-semibold text-white transition hover:bg-[#00684d] disabled:cursor-not-allowed disabled:bg-[#8ab6a8]"
            >
              {status === "submitting" ? "Please wait" : isSignup ? "Create account" : "Sign in"}
            </button>
          </form>

          <p
            aria-live="polite"
            className={`mt-4 min-h-5 text-sm ${
              status === "error" ? "text-[#c62a2f]" : "text-[#60646c]"
            }`}
          >
            {message}
          </p>
        </div>
      </section>
    </main>
  );
}
