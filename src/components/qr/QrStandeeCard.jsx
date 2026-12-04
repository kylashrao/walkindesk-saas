import { QRCodeSVG } from 'qrcode.react'

const appOrigin = 'https://www.walkindeskapp.com'

export default function QrStandeeCard({ company, job }) {
  const companyPath = `/apply/${encodeURIComponent(company.slug)}`
  const path = job ? `${companyPath}/${encodeURIComponent(job.slug)}` : companyPath
  const url = `${appOrigin}${path}`

  return (
    <section className="mx-auto w-full max-w-md rounded-2xl border border-slate-300 bg-white p-6 text-center text-slate-950 print:max-w-xl print:break-inside-avoid print:border-0 print:p-8">
      <p className="text-lg font-semibold">{company.name}</p>
      <h2 className="mt-2 text-3xl font-bold">{job?.title ?? 'General Walk-In'}</h2>
      <p className="mt-5 text-xl font-semibold">Scan to Apply</p>
      <p className="mt-1">Open your phone’s camera and point it at the QR code.</p>
      <QRCodeSVG
        value={url}
        size={240}
        marginSize={4}
        level="M"
        title="QR code for the walk-in application"
        className="mx-auto my-3 h-auto max-w-full"
      />
      <p className="text-sm">You can also visit</p>
      <a className="break-all text-sm font-semibold underline underline-offset-4" href={url}>{url}</a>
      <div className="mt-6 print:hidden">
        <button className="primary-button" type="button" onClick={() => window.print()}>
          Print / Save QR Standee
        </button>
      </div>
    </section>
  )
}
