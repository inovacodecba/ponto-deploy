/** @type {import('next').NextConfig} */
const config = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL:  process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON: process.env.NEXT_PUBLIC_SUPABASE_ANON,
    API_URL: process.env.API_URL ?? '',
  },
}
export default config
