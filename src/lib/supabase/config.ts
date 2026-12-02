export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return false;
  }

  if (!url.startsWith("https://") || url === "your-supabase-project-url") {
    return false;
  }

  if (anonKey === "your-supabase-publishable-or-anon-key") {
    return false;
  }

  return true;
}

export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase environment variables are missing or invalid. Please update .env.local."
    );
  }

  return { url, anonKey };
}
