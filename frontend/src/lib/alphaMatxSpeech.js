export const normalizeTranscript = (text) => text
  .replace(/\s+/g, ' ')
  .replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1')
  .trim()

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
