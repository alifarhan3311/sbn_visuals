/** Filled in by the AI layer. Search falls back to text matching while this returns false. */
export async function embedDocument(_model: 'Project' | 'Service' | 'Faq', _id: string): Promise<boolean> {
  return false
}
