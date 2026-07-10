import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Departamento de Polícia La Mesa - Arquivos de Casos',
  description: 'Sistema de arquivos, relatorios e evidencias do Departamento de Policia La Mesa',
  icons: {
    icon: '/logo-la-mesa-128.png',
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="bg-background">
      <body className="font-sans antialiased min-h-screen">
        {children}
      </body>
    </html>
  )
}
