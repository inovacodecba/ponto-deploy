/** @type {import('next').NextConfig} */
const config = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ??
      'https://geonanqsxakngdfdnxer.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON:
      process.env.NEXT_PUBLIC_SUPABASE_ANON ??
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdlb25hbnFzeGFrbmdkZmRueGVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDIxODIsImV4cCI6MjExMTY3ODE4Mn0.bnPa855-ixfSw9WHvid0rUYCaupPIogbSDiM2xZv06I',
    API_URL: process.env.API_URL ?? '',
  },
}
export default config
