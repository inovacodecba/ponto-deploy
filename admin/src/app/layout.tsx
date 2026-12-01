import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Ponto Code — Admin',
  description: 'Painel de gestão do sistema de ponto',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
