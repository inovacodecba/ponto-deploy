'use client'

import { MotionConfig } from 'framer-motion'
import { ThemeProvider } from '@/lib/theme'
import { ConfirmProvider, ToastProvider } from '@/components/ui'

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    // reducedMotion="user": segue o "reduzir movimento" do aparelho
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  )
}
