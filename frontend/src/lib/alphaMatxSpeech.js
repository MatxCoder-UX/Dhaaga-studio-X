export const normalizeTranscript = (text) => text
  .replace(/\s+/g, ' ')
  .replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1')
  .trim()

export const extractSpeechChunks = (text, flush = false) => {
  const chunks = []
  const sentenceBoundary = /[.!?؟۔।](?:["'”’)\]]*)\s+|\n+/g
  let start = 0
  for (const match of text.matchAll(sentenceBoundary)) {
    const end = match.index + match[0].length
    const chunk = text.slice(start, end).trim()
    if (chunk) chunks.push(chunk)
    start = end
  }

  const remainder = text.slice(start).trimStart()
  if (flush && remainder) chunks.push(remainder)

  return { chunks, remainder: flush ? '' : remainder }
}

export const parseSseFrames = (buffer) => {
  const frames = buffer.split(/\r?\n\r?\n/)
  const remainder = frames.pop() || ''
  const events = frames.map((frame) => {
    let event = 'message'
    const data = []
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
    }
    return data.length ? { event, data: data.join('\n') } : null
  }).filter(Boolean)

  return { events, remainder }
}
