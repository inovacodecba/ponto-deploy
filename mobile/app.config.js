module.exports = ({ config }) => ({
  ...config,
  extra: {
    supabaseUrl:  process.env.EXPO_PUBLIC_SUPABASE_URL  ?? 'https://geonanqsxakngdfdnxer.supabase.co',
    supabaseAnon: process.env.EXPO_PUBLIC_SUPABASE_ANON ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdlb25hbnFzeGFrbmdkZmRueGVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDIxODIsImV4cCI6MjExMTY3ODE4Mn0.bnPa855-ixfSw9WHvid0rUYCaupPIogbSDiM2xZv06I',
    apiUrl:       process.env.EXPO_PUBLIC_API_URL       ?? 'https://ponto-deploy-teal.vercel.app',
  },
})
