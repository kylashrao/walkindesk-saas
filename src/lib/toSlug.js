export function toSlug(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export const slugPattern = '[a-z0-9]+(?:-[a-z0-9]+)*'
