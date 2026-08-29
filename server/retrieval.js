const byRiskDesc = (a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0)

// Picks the works actually relevant to a question instead of always sending a fixed
// top-N slice, so the Groq call is grounded in what the officer is asking about.
export const retrieveRelevantWorks = (question, works) => {
  const query = question.toLowerCase()
  const matched = new Set()

  // Matches both the old demo ID shape (MPL-4821) and real MPLADS portal IDs
  // (MP18041-2024-2025-142733) — both start "MP", optionally "L", then a
  // dash-separated digit run.
  const workIdMatch = question.match(/MPL?-?\d+(?:-\d+)*/gi) ?? []
  for (const id of workIdMatch) {
    const work = works.find((entry) => entry.id.toLowerCase() === id.toLowerCase())
    if (work) matched.add(work)
  }

  for (const work of works) {
    if (query.includes(work.district.toLowerCase())) matched.add(work)
    if (query.includes(work.vendor.toLowerCase())) matched.add(work)
    if (query.includes(work.category.toLowerCase())) matched.add(work)
  }

  if (query.includes('delay')) {
    works.filter((work) => work.isDelayed).forEach((work) => matched.add(work))
  }
  if (query.includes('duplicate') || query.includes('overlap')) {
    works.filter((work) => work.isDuplicateCandidate).forEach((work) => matched.add(work))
  }
  if (query.includes('cost') || query.includes('anomaly') || query.includes('financial')) {
    works.filter((work) => work.isCostAnomaly).forEach((work) => matched.add(work))
  }
  if (query.includes('critical') || query.includes('high risk') || query.includes('high-risk')) {
    works.filter((work) => work.riskLevel === 'High' || work.riskLevel === 'Critical').forEach((work) => matched.add(work))
  }
  if (query.includes('vendor')) {
    const vendorCounts = new Map()
    works.forEach((work) => vendorCounts.set(work.vendor, (vendorCounts.get(work.vendor) ?? 0) + 1))
    works.filter((work) => (vendorCounts.get(work.vendor) ?? 0) > 1).forEach((work) => matched.add(work))
  }

  const results = matched.size > 0 ? [...matched] : [...works]
  return results.sort(byRiskDesc).slice(0, 8)
}
