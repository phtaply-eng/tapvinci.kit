import Link from 'next/link'
import Image from 'next/image'

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-[#2A2A2A] bg-[#121214] p-8 text-center space-y-5 shadow-2xl">
        <div className="flex justify-center">
          <Image
            src="/logo.png"
            alt="TapVinci"
            width={150}
            height={38}
            className="h-8 w-auto object-contain"
            priority
          />
        </div>

        <div className="w-12 h-12 mx-auto rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center">
          <i className="fa-regular fa-id-card" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            404 · Profile Not Found
          </p>
          <h1 className="text-xl font-bold text-white">
            This TapVinci profile does not exist yet.
          </h1>
          <p className="text-sm text-[#A1A1A1] leading-relaxed">
            Claim this handle for your own NFC digital business card and start sharing with one tap.
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-2.5">
          <Link
            href="/create"
            className="inline-flex h-11 px-5 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-black hover:bg-[#E8C766] transition"
          >
            Create Your TapVinci Card
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 px-5 items-center justify-center rounded-full border border-[#2A2A2A] text-xs font-semibold text-[#A1A1A1] hover:border-[#D4AF37]/45 hover:text-white transition"
          >
            Back to TapVinci
          </Link>
        </div>
      </div>
    </main>
  )
}
