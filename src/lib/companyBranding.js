import { supabase } from './supabase'

const extensions = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

export const logoAccept = Object.keys(extensions).join(',')

export function validateLogo(file) {
  if (!Object.hasOwn(extensions, file.type) || !file.size || file.size > 2 * 1024 * 1024) {
    return 'Choose a PNG, JPG, WebP, or SVG image up to 2 MB.'
  }
  return ''
}

export async function saveCompanyLogo(company, file) {
  const storage = supabase.storage.from('company-logos')
  let path = null
  let url = null

  if (file) {
    const invalid = validateLogo(file)
    if (invalid) throw new Error(invalid)

    path = `${company.id}/logo-${Date.now()}-${crypto.randomUUID()}.${extensions[file.type]}`
    const { error } = await storage.upload(path, file, { contentType: file.type })
    if (error) throw error
    url = storage.getPublicUrl(path).data.publicUrl
  }

  const previous = company.logo_path
  let query = supabase.from('companies').update({ logo_path: path, logo_url: url }).eq('id', company.id)
  query = previous != null ? query.eq('logo_path', previous) : query.is('logo_path', null)
  query = company.logo_url != null ? query.eq('logo_url', company.logo_url) : query.is('logo_url', null)

  const { data, error } = await query.select('logo_path, logo_url').maybeSingle()
  if (error) {
    // Database validation and permission errors confirm the write did not commit.
    // Keep the upload on ambiguous network failures to avoid breaking a saved logo.
    if (path && /^(22|23|42501)/.test(error.code ?? '')) await storage.remove([path])
    throw error
  }
  if (!data) {
    if (path) await storage.remove([path])
    throw new Error('The logo could not be saved. Reload the page to check the current logo and your permissions.')
  }

  let warning = ''
  if (previous?.startsWith(`${company.id}/`)) {
    try {
      const { error: cleanupError } = await storage.remove([previous])
      if (cleanupError) throw cleanupError
    } catch {
      warning = 'Branding was saved, but the previous file could not be deleted from Storage.'
    }
  }

  return { branding: data, warning }
}
