export const normalizeText = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

export const tokenize = (text) => new Set(normalizeText(text))

// Compares two already-tokenized Sets. Prefer this over calculateTokenSimilarity
// whenever the same text gets compared against many candidates (duplicate
// detection) — re-tokenizing (regex + split + Set construction) on every
// single pairwise comparison is the dominant cost at real-dataset scale
// (profiled at ~4s for 500k comparisons vs negligible for pre-tokenized sets).
export const tokenSetSimilarity = (aTokens, bTokens) => {
  let overlap = 0
  const [smaller, larger] = aTokens.size <= bTokens.size ? [aTokens, bTokens] : [bTokens, aTokens]
  for (const token of smaller) {
    if (larger.has(token)) overlap += 1
  }
  const union = aTokens.size + bTokens.size - overlap || 1
  return overlap / union
}

export const calculateTokenSimilarity = (a, b) => tokenSetSimilarity(tokenize(a), tokenize(b))

export const getDistanceKm = (aLat, aLng, bLat, bLng) => {
  const toRad = (value) => (value * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLon = toRad(bLng - aLng)
  const lat1 = toRad(aLat)
  const lat2 = toRad(bLat)

  const haversine =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2

  return 2 * 6371 * Math.asin(Math.sqrt(haversine))
}
