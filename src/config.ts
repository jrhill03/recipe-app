// These two values are public by design: they identify the project, and the
// database rules decide who can read or change anything. Never put a key marked
// "secret" or "service_role" here.
const PROJECT_URL = "https://ogdiryynwrscphdepqss.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_i7E8SgfI80cwjs3PlM_JKQ_b3gXwFOR";

export const supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL ?? PROJECT_URL;
export const supabaseKey: string = import.meta.env.VITE_SUPABASE_KEY ?? PUBLISHABLE_KEY;
export const isSample = import.meta.env.MODE === "sample";
