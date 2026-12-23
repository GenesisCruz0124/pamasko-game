import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Not allowed." });
  let email = "", password = "";
  try {
    const b = await req.json();
    email = String(b.email ?? "").trim().toLowerCase();
    password = String(b.password ?? "");
  } catch { return reply(400, { error: "Invalid request." }); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return reply(400, { error: "Enter a valid email." });
  if (password.length < 8 || password.length > 72) return reply(400, { error: "Use a password of 8 to 72 characters." });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Mobile networks share addresses, so the hourly limit is generous.
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pamasko:" + ip)))]
    .map((x) => x.toString(16).padStart(2, "0")).join("");
  const { count, error: logError } = await db.from("signup_log").select("*", { count: "exact", head: true })
    .eq("ip_hash", hash).gte("at", new Date(Date.now() - 3600_000).toISOString());
  if (logError) return reply(500, { error: "Sign-up is unavailable. Please try again." });
  if ((count ?? 0) >= 30) return reply(429, { error: "Too many sign-ups. Please try again in an hour." });
  await db.from("signup_log").insert({ ip_hash: hash });

  const { error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    return error.code === "email_exists"
      ? reply(409, { error: "That email already has an account. Please log in." })
      : reply(400, { error: error.code === "weak_password" ? "Please choose a stronger password." : "Could not create the account." });
  }
  return reply(200, { ok: true });
});
