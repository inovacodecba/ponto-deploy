import type { NextConfig } from 'next'

const config: NextConfig = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL:  process.env.NEXT_PUBLIC_SUPABASE_URL!,
    NEXT_PUBLIC_SUPABASE_ANON: process.env.NEXT_PUBLIC_SUPABASE_ANON!,
    API_URL: process.env.API_URL ?? 'https://ponto-backend.vercel.app',
  },
}
export default config
