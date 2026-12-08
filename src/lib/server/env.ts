/** Reads a required setting, failing with its name (never its value). */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting ${name}. Add it to .env.local (see .env.example).`);
  return value;
}

export const supabaseConfigured = () =>
  !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
