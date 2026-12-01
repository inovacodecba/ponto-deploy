import type { Metadata, Viewport } from 'next'
import './globals.css'
import { themeInitScript } from '@/lib/theme'
import Providers from './providers'

export const metadata: Metadata = {
  title: 'Ponto Code — Admin',
  description: 'Painel de gestão do sistema de ponto',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Cor da barra do navegador no celular: mesmo valor de --bg em tokens.css
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
