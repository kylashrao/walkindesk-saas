import LegalPage, { LegalSection } from './LegalPage'

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms govern business use of WalkInDesk. If you use WalkInDesk on behalf of an employer or recruitment agency, you must be authorized to act for that organization."
    >
      <LegalSection title="Acceptable use">
        <p>Use WalkInDesk only for legitimate recruitment activities, including walk-in interviews, open interviews, job fairs, and other hiring events. Keep account credentials secure and grant access only to authorized staff.</p>
        <p>Do not post deceptive job openings, collect candidate data for unrelated purposes, upload malicious files, interfere with the service, or attempt to access another organization’s data.</p>
      </LegalSection>

      <LegalSection title="Employer responsibilities">
        <p>The employer is responsible for its hiring decisions and for complying with the employment and privacy laws that apply to its recruitment activities. This includes giving candidates the required notices, establishing a lawful basis for processing, obtaining valid consent where required, and responding to privacy requests.</p>
        <p>Collect only the information needed for recruitment, restrict access to staff who need it, and set retention periods that reflect the recruitment purpose and applicable law. Secure downloaded resumes and CSV exports. Delete or anonymize candidate records and copies when they are no longer needed, subject to legal retention obligations.</p>
      </LegalSection>

      <LegalSection title="Service availability">
        <p>WalkInDesk may be interrupted by maintenance, outages, or failures in third-party services. Any availability commitments are set out in a separate written agreement. WalkInDesk may restrict access to protect the service or in response to a material breach of these terms.</p>
      </LegalSection>

      <LegalSection title="Intellectual property">
        <p>WalkInDesk and its licensors retain their rights in the software, branding, and documentation. Your organization may use the service for its authorized recruitment activities under these terms.</p>
        <p>Submitting candidate or employer materials does not transfer ownership to WalkInDesk. Your organization must have permission to submit the materials it uploads and authorizes WalkInDesk to use them as needed to provide the service.</p>
      </LegalSection>
    </LegalPage>
  )
}
