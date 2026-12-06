import { normalizePhone } from './candidateMessaging.js'

export const maxResumeSize = 5_000_000

const skills = [
  'JavaScript', 'TypeScript', 'React', 'Angular', 'Vue', 'Node.js', 'Python',
  'Java', 'C++', 'C#', '.NET', 'PHP', 'Ruby', 'Kotlin', 'Swift', 'HTML', 'CSS',
  'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Supabase', 'AWS', 'Azure', 'Docker',
  'Kubernetes', 'Git', 'Excel', 'Power BI', 'Tableau', 'Salesforce', 'SAP',
  'Tally', 'Accounting', 'Bookkeeping', 'Data Entry', 'Customer Service',
  'Technical Support', 'Sales', 'Recruitment', 'Payroll', 'Digital Marketing',
  'Project Management', 'Team Leadership', 'Inventory Management', 'Logistics',
  'Procurement', 'Quality Assurance', 'Warehouse Operations', 'Food Safety',
]

function findName(lines) {
  for (const line of lines.slice(0, 8)) {
    const name = line.split(/\s+[|•·]\s+|\s{2,}/)[0].replace(/^name:\s*/i, '').trim()
    if (name.length > 80 || !/^\p{L}[\p{L}\p{M}.'’ -]*$/u.test(name)) continue
    if (/\b(resume|curriculum|vitae|profile|objective|summary|contact|experience|developer|engineer|manager|analyst|specialist|designer|assistant|intern)\b/i.test(name)) continue
    const words = name.split(/\s+/)
    if (words.length >= 2 && words.length <= 5 && words.every((word) => /^\p{Lu}/u.test(word))) return name
  }
  return ''
}

function addPdfLine(items) {
  let text = ''
  let lastY
  for (const item of items) {
    if (!('str' in item)) continue
    const y = item.transform[5]
    if (lastY != null && Math.abs(y - lastY) > 3) text += '\n'
    text += item.str + (item.hasEOL ? '\n' : ' ')
    lastY = item.hasEOL ? undefined : y
  }
  return text
}

async function extractPdf(file) {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
  try {
    const document = await task.promise
    const pages = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      pages.push(addPdfLine((await page.getTextContent()).items))
      page.cleanup()
    }
    return pages.join('\n')
  } finally {
    await task.destroy()
  }
}

export async function parseResume(file) {
  if (!file?.size || file.size > maxResumeSize) throw new Error('Choose a resume up to 5 MB.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  let rawText
  if (extension === 'pdf') {
    rawText = await extractPdf(file)
  } else if (extension === 'docx') {
    const { default: mammoth } = await import('mammoth/mammoth.browser.js')
    rawText = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
  } else if (extension === 'txt') {
    rawText = await file.text()
  } else {
    throw new Error('Choose a PDF, DOCX, or TXT file for auto-fill.')
  }

  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (!lines.length) throw new Error('This resume has no readable text.')
  const email = rawText.match(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i)?.[0] ?? ''
  const phoneMatches = rawText.matchAll(/(?<![\w+])(?:\+|00)?(?:\(?\d{1,4}\)?[ .-]?)?\d(?:[ ().-]*\d){7,14}(?!\w)/g)
  let phone = ''
  for (const match of phoneMatches) {
    const digits = match[0].replace(/\D/g, '')
    if (digits.length < 10 && !/^(?:\+|00)/.test(match[0])) continue
    phone = normalizePhone(match[0])
    if (phone) break
  }
  const experience = rawText.match(/\b(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b/i)
  return {
    fullName: findName(lines),
    email,
    phone,
    experienceYears: experience ? Number(experience[1]) : null,
    skills: skills.filter((skill) => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(?<![\\w.+#])${escaped}(?![\\w+#]|\\.\\w)`, 'i').test(rawText)
    }).join(', '),
    rawTextPreview: Array.from(lines.join('\n').replaceAll('\0', '')).slice(0, 600).join('').trim(),
  }
}
