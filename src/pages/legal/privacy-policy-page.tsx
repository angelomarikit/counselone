import { useEffect } from 'react'
import { Link } from 'react-router-dom'

const SECTIONS = [
  { id: 'responsibility', label: 'Who handles your data' },
  { id: 'collection', label: 'Information we use' },
  { id: 'grounds', label: 'Why we use it' },
  { id: 'connections', label: 'Calendar and cookies' },
  { id: 'sharing', label: 'Who can see it' },
  { id: 'retention', label: 'Storage and deletion' },
  { id: 'rights', label: 'Your rights' },
  { id: 'contact', label: 'Make a request' },
] as const

export function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy | CounselOne'
  }, [])

  return (
    <div id="top" className="min-h-screen bg-white text-[#374e60]">
      <header className="mx-auto flex w-[min(1080px,89%)] flex-wrap items-center justify-between gap-3 py-5 text-sm">
        <a href="https://www.counselone.online" className="font-display text-3xl font-bold tracking-tight text-midnight-navy">
          Counsel<span className="text-muted-gold">One</span>
        </a>
        <a href="#contact" className="text-midnight-navy underline-offset-4 hover:text-[#856119] hover:underline">
          Privacy requests ↓
        </a>
      </header>

      <figure className="relative overflow-hidden bg-[#092d46] text-white">
        <div
          className="pointer-events-none absolute -right-[13vw] -top-[24vw] h-[42vw] w-[42vw] rounded-full border-[4vw] border-[#143e58] outline outline-1 outline-offset-[14px] outline-[#c69e4d] max-md:opacity-45"
          aria-hidden
        />
        <div className="relative z-10 mx-auto w-[min(1080px,89%)] py-9 md:py-[52px]">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#ebc67b]">19 December 2026</p>
          <h1 className="mt-3 font-display text-[clamp(2.75rem,6vw,4.75rem)] font-normal leading-[1.12] tracking-tight">
            Privacy Policy
          </h1>
          <p className="mt-4 max-w-[620px] text-[17px] leading-relaxed text-[#e3edf3]">
            This notice explains how CounselOne handles personal information when you visit our website, use a legal
            workspace or contact our team.
          </p>
        </div>
      </figure>

      <main className="mx-auto grid w-[min(1080px,89%)] gap-10 py-8 md:grid-cols-[235px_1fr] md:gap-[7%] md:py-[50px]">
        <nav
          aria-label="Policy sections"
          className="border-l-2 border-[#dfc48c] pl-[19px] md:sticky md:top-6 md:self-start"
        >
          <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.15em] text-[#856119]">On this page</p>
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="block py-1.5 text-[15px] text-midnight-navy no-underline hover:text-[#856119]"
            >
              {s.label}
            </a>
          ))}
        </nav>

        <article className="max-w-[735px] text-[16px] leading-[1.68] md:text-[17px]">
          <section id="responsibility" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Who handles your data?
            </h2>
            <p className="mb-4">
              <strong className="text-[#092d46]">For your CounselOne account, subscription or support request,</strong>{' '}
              we decide how to use the information needed to provide those services. In that role, we act as a personal
              information controller.
            </p>
            <p className="mb-4">
              <strong className="text-[#092d46]">For a legal matter,</strong> the lawyer or firm managing the workspace
              generally decides what to record, why to keep it and who may access it. When we handle those records on
              the firm’s instructions, we act as its personal information processor.
            </p>
            <p className="mb-4">
              If a lawyer entered your details, their privacy notice may apply even if you have never created a
              CounselOne account. Contact that lawyer or firm first about the contents of a matter.
            </p>
          </section>

          <section id="collection" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Information we use
            </h2>
            <ul className="list-disc space-y-2 pl-[22px] marker:text-[#a47928]">
              <li>
                <strong className="text-[#092d46]">Accounts and inquiries.</strong> You or your firm may provide your
                name, email, phone number, firm, role and sign-in details. We use these to set up access, verify your
                identity and respond to messages, including inquiries through our Facebook page.
              </li>
              <li>
                <strong className="text-[#092d46]">Legal work.</strong> Firm users may enter client and other parties’
                details, matter notes, documents, hearing dates, tasks, time entries and fees. These records may contain
                sensitive information or privileged communications. We process them to provide the workspace functions
                the firm uses.
              </li>
              <li>
                <strong className="text-[#092d46]">Billing.</strong> We use subscription details, invoices, transaction
                references and any proof of payment you submit to check payments and resolve billing questions. A firm’s
                invoices to its clients remain part of its workspace.
              </li>
              <li>
                <strong className="text-[#092d46]">Service activity.</strong> When you connect, technical records may
                include your IP address, browser, device type, sign-in times, actions and errors. These help us
                troubleshoot issues and investigate unauthorized access.
              </li>
            </ul>
          </section>

          <section id="grounds" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Why we use it
            </h2>
            <p className="mb-4">
              Under the Philippine Data Privacy Act of 2012, the legal basis depends on the purpose. We may need ordinary
              personal information to take steps you request before entering a contract, perform our agreement with you
              or meet a legal obligation. We may rely on legitimate interests, such as protecting accounts, where your
              rights do not override those interests.
            </p>
            <p className="mb-4">
              Where we rely on consent, you can withdraw it for future use. Without information needed to verify an
              account or payment, we may be unable to activate the service or resolve a request.
            </p>
            <p className="mb-4">
              Sensitive or privileged information requires a separate legal basis. The firm must establish the
              applicable basis, such as specific consent where required or a legal ground for establishing, exercising or
              defending legal claims. Professional confidentiality and privilege still apply.
            </p>
          </section>

          <section id="connections" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Calendar connections and cookies
            </h2>
            <p className="mb-4">
              If you connect Google Calendar or Microsoft Outlook, the permissions you grant determine which calendar
              details CounselOne can read or update. Event titles, dates, times and descriptions may pass between
              services. Check who can see the destination calendar before adding confidential matter details.
            </p>
            <p className="mb-4">
              You can revoke access in your Google or Microsoft account. Revoking permission stops future access through
              that authorization. Existing copies may remain in either service until removed.
            </p>
            <p className="mb-4">
              Cookies or browser storage may keep you signed in and remember settings. You can clear or block them in
              your browser, which may sign you out or prevent sign-in.
            </p>
          </section>

          <section id="sharing" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Who can see your information?
            </h2>
            <p className="mb-4">
              Access depends on workspace permissions. Your firm’s administrators and authorized colleagues may be able
              to view records you enter. Support personnel may need limited access to investigate an issue.
            </p>
            <p className="mb-4">
              Providers that handle hosting, storage, authentication, communications or payment processing may receive
              data needed for their tasks. Connected services also handle information under their own privacy terms. We
              may disclose information when lawfully required, subject to applicable confidentiality and privilege
              protections.
            </p>
            <p className="mb-4">
              Some providers may process data outside the Philippines. Where we control the information, we remain
              accountable for its protection and must use appropriate safeguards, including contractual protections for
              outsourced processing.
            </p>
          </section>

          <section id="retention" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Storage, security and deletion
            </h2>
            <p className="mb-4">
              We keep account details while needed to provide the account and resolve closure requests. Billing records
              may remain for required accounting and tax periods. Support and security records may be retained while
              needed to resolve an issue, investigate an incident or address a legal claim.
            </p>
            <p className="mb-4">
              Your firm sets retention instructions for matter files, subject to its legal and professional duties.
              Closing a user account does not automatically erase a firm’s records. After applicable retention periods,
              records should be securely deleted or anonymized. Backup copies may remain until the next applicable
              rotation.
            </p>
            <p className="mb-4">
              Access controls and account verification help limit unauthorized access. If you suspect someone has
              accessed your account, contact us promptly. If a breach requires notification, we will notify the relevant
              firm, affected individuals and the National Privacy Commission as applicable to our role.
            </p>
          </section>

          <section id="rights" className="mb-9 scroll-mt-6">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Your privacy rights
            </h2>
            <p className="mb-4">
              Depending on the circumstances, you can ask how your information is used, access it, correct errors, object
              to processing, request blocking or deletion, or obtain a portable copy of eligible electronic records. You
              may also seek compensation for harm where the law allows.
            </p>
            <p className="mb-4">
              Legal duties, privilege and other people’s rights may limit what can be disclosed or deleted. You may raise
              concerns with the{' '}
              <a href="https://privacy.gov.ph/" className="text-[#092d46] underline underline-offset-4 hover:text-[#856119]">
                National Privacy Commission
              </a>{' '}
              and file a complaint under its procedures.
            </p>
            <p className="mb-4">
              We will update this notice when our practices change and highlight material changes before they take
              effect. See the{' '}
              <a
                href="https://privacy.gov.ph/data-privacy-act/"
                className="text-[#092d46] underline underline-offset-4 hover:text-[#856119]"
              >
                Data Privacy Act
              </a>{' '}
              and its{' '}
              <a
                href="https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/"
                className="text-[#092d46] underline underline-offset-4 hover:text-[#856119]"
              >
                implementing rules
              </a>{' '}
              for more information.
            </p>
          </section>

          <section id="contact" className="scroll-mt-6 border-t-[3px] border-[#c69e4d] bg-[#f8f6ef] p-[18px] md:p-[26px]">
            <h2 className="mb-3.5 font-display text-[27px] font-normal leading-tight text-[#092d46] md:text-[31px]">
              Make a privacy request
            </h2>
            <p className="mb-4">
              Call{' '}
              <a href="tel:+639472301286" className="text-[#092d46] underline underline-offset-4 hover:text-[#856119]">
                +63 947 230 1286
              </a>{' '}
              and ask for the person handling CounselOne privacy requests. Tell us whether your request concerns your
              account or a firm’s workspace and what you want to do.
            </p>
            <p className="mb-4">
              We may ask you to verify your identity or authority before releasing or changing information. For firm
              records, we may direct you to the responsible lawyer or assist the firm with your request.
            </p>
            <p>
              <strong className="text-[#092d46]">Keep your first message brief.</strong> Please leave out passwords,
              identification documents and confidential matter details.
            </p>
          </section>
        </article>
      </main>

      <footer className="mx-auto flex w-[min(1080px,89%)] flex-wrap items-center justify-between gap-3 border-t border-[#dbe2e7] py-5 text-sm">
        <a href="https://www.counselone.online" className="text-[#092d46] underline-offset-4 hover:text-[#856119] hover:underline">
          www.counselone.online
        </a>
        <div className="flex flex-wrap gap-4">
          <Link to="/terms" className="text-[#092d46] underline-offset-4 hover:text-[#856119] hover:underline">
            Terms of Service
          </Link>
          <a href="#top" className="text-[#092d46] underline-offset-4 hover:text-[#856119] hover:underline">
            Back to top ↑
          </a>
        </div>
      </footer>
    </div>
  )
}
