export const normalizeTranscript = (text) => text
  .replace(/\s+/g, ' ')
  .replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1')
  .trim()

export const isNonSpeechTranscript = (text) => {
  const transcript = normalizeTranscript(text)
    .toLowerCase()
    .replace(/^[<[(]+|[>\])]+$/g, '')
    .trim()
  return ['noise', 'silence', 'inaudible', 'unintelligible', 'no speech'].includes(transcript)
}

export const extractSpeechChunks = (text, flush = false) => {
  const chunks = []
  const sentenceBoundary = /[.!?؟۔](?:["'”’)\]]*)\s+|\n+/g
  let start = 0
  for (const match of text.matchAll(sentenceBoundary)) {
    const end = match.index + match[0].length
    const chunk = text.slice(start, end).trim()
    if (chunk) chunks.push(chunk)
    start = end
  }

  let remainder = text.slice(start).trimStart()
  if (!flush && remainder.length >= 180) {
    const boundary = remainder.lastIndexOf(' ', 180)
    if (boundary >= 80) {
      chunks.push(remainder.slice(0, boundary).trim())
      remainder = remainder.slice(boundary + 1).trimStart()
    }
  }
  if (flush && remainder) chunks.push(remainder)

  return { chunks, remainder: flush ? '' : remainder }
}

const normalizeSpeechForComparison = (text) => normalizeTranscript(
  text.toLowerCase().replace(/[.,!?;:'"(){}]/g, ' '),
)

export const isAssistantSpeechEcho = (transcript, assistantSpeech) => {
  const heard = normalizeSpeechForComparison(transcript)
  const spoken = normalizeSpeechForComparison(assistantSpeech)
  if (!heard || !spoken) return false
  if (spoken.includes(heard)) return true
  const heardWords = heard.split(' ').filter((word) => word.length > 1)
  if (heardWords.length < 2) return false
  const spokenWords = new Set(spoken.split(' '))
  return heardWords.every((word) => spokenWords.has(word))
}

export const mergeSpeechTranscript = (current, incoming) => {
  const previousWords = normalizeTranscript(current).split(' ').filter(Boolean)
  const nextWords = normalizeTranscript(incoming).split(' ').filter(Boolean)
  if (!previousWords.length) return nextWords.join(' ')
  if (!nextWords.length) return previousWords.join(' ')
  const previous = previousWords.join(' ').toLowerCase()
  const next = nextWords.join(' ').toLowerCase()
  if (previous === next || previous.startsWith(`${next} `)) return previousWords.join(' ')
  if (next.startsWith(`${previous} `)) return nextWords.join(' ')
  let overlap = Math.min(previousWords.length, nextWords.length)
  while (overlap > 0) {
    const tail = previousWords.slice(-overlap).join(' ').toLowerCase()
    const head = nextWords.slice(0, overlap).join(' ').toLowerCase()
    if (tail === head) break
    overlap -= 1
  }
  return [...previousWords, ...nextWords.slice(overlap)].join(' ')
}
