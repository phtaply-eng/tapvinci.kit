import Link from 'next/link'
import Image from 'next/image'

export default function SiteFooter({ copyright = '' }: { copyright?: string }) {
  return (
    <footer className="tv-footer">
      <div className="tv-footer-mark" aria-hidden="true">TapVinci</div>
      <div className="tv-wrap tv-footer-inner">
        <div className="tv-logo tv-logo-sm flex flex-col items-center">
          <Image src="/logo.png" alt="TapVinci" width={220} height={56} className="h-10 md:h-12 w-auto object-contain mx-auto" />
        </div>
        <p className="tv-tagline">A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026</p>
        <div className="tv-footer-actions">
          <Link href="/create" className="tv-btn tv-btn-gold tv-btn-sm">Create a Profile</Link>
          <a href="mailto:hello.tapvinci@gmail.com" className="tv-btn tv-btn-glass tv-btn-sm">Contact</a>
        </div>
        <div className="mt-6 flex items-center justify-center gap-4 text-[11px] font-medium text-white/45">
          <Link href="/privacy" className="transition hover:text-[#D4AF37]">Privacy Policy</Link>
          <span aria-hidden="true" className="text-white/20">•</span>
          <Link href="/terms" className="transition hover:text-[#D4AF37]">Terms of Service</Link>
        </div>
        <p className="tv-copy" style={{ marginTop: '14px' }}>{copyright}</p>
      </div>
    </footer>
  )
}
