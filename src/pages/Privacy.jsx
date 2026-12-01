import LegalPage, { LegalSection } from './LegalPage'

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="This policy explains how WalkInDesk handles candidate information for employers that use the service to run interviews and hiring events."
    >
      <LegalSection title="Who is responsible for candidate data?">
        <p>The employer determines why candidate data is collected, how it is used in recruitment, and how long it is kept. The employer acts as the data controller, or the equivalent under applicable law. WalkInDesk acts as a data processor for candidate data and handles it on the employer’s behalf to provide the service, subject to applicable law and any agreement with the employer.</p>
      </LegalSection>

      <LegalSection title="What we collect at check-in">
        <p>Check-in collects your name, contact details, arrival information, and any application details you provide, including an optional resume. The hiring team can use this information to manage arrivals, evaluate applications, and follow up. The service also stores interview stages and evaluations entered by the hiring team.</p>
        <p>The check-in form presents an unchecked consent box. You must actively select it to submit through the form, and the service records the consent and its timestamp. The employer is responsible for providing any required notice and establishing an appropriate legal basis for its processing.</p>
      </LegalSection>

      <LegalSection title="How we restrict access">
        <p>Resumes are stored in a private bucket. Authorized hiring team members can request signed links that expire after 60 seconds. Anyone holding a signed link can use it during that time, so hiring teams should keep these links private.</p>
        <p>Multiple companies use the service. Database row-level security scopes hiring team access to records for companies where the user has an authorized membership. Employers are responsible for protecting copies they download or export.</p>
      </LegalSection>

      <LegalSection title="Retention and privacy requests">
        <p>The employer sets retention periods based on the recruitment purpose and applicable legal obligations. Contact the employer that ran your event to ask about retention, request access, correction or deletion, withdraw consent where it is the basis for processing, or raise a privacy concern. Available rights depend on applicable law. WalkInDesk assists the employer in responding as required by applicable law and the employer’s agreement.</p>
      </LegalSection>

      <LegalSection title="International privacy requirements">
        <p>The rules that apply depend on the employer, the candidate, and where processing occurs. Where the service involves cross-border processing, the employer and WalkInDesk are responsible for their respective obligations for transfers and safeguards under applicable law.</p>
        <ul className="list-disc space-y-2 pl-6 marker:text-blue-200">
          <li><strong className="text-white">European Union and United Kingdom.</strong> The GDPR and UK GDPR set out controller and processor duties, individual rights, and safeguards for restricted transfers.</li>
          <li><strong className="text-white">United States.</strong> Where the California Consumer Privacy Act (CCPA) applies, covered employers are responsible for applicable notices and candidate rights. WalkInDesk handles candidate information under the applicable service provider or contractor terms.</li>
          <li><strong className="text-white">Canada.</strong> Where the Personal Information Protection and Electronic Documents Act (PIPEDA) applies, employers remain accountable for personal information processed on their behalf. Provincial privacy laws may also apply.</li>
          <li><strong className="text-white">Australia.</strong> Where applicable, the Australian Privacy Principles govern how employers handle personal information, including security, access, correction, and overseas disclosure.</li>
          <li><strong className="text-white">India.</strong> Where the Digital Personal Data Protection Act (DPDP Act) and its rules apply, the employer acts as the Data Fiduciary for candidate data and WalkInDesk processes that data on the employer’s behalf.</li>
        </ul>
      </LegalSection>
    </LegalPage>
  )
}
