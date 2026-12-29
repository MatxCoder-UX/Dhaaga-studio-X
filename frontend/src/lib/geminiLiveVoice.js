const INPUT_SAMPLE_RATE = 16000
const OUTPUT_SAMPLE_RATE = 24000
const PROCESSOR_BUFFER_SIZE = 4096
const VOICE_ACTIVITY_THRESHOLD = 0.035

export const resampleToPcm16 = (samples, sourceSampleRate, targetSampleRate = INPUT_SAMPLE_RATE) => {
  if (!Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0) {
    throw new TypeError('The microphone sample rate is invalid.')
  }
  const outputLength = Math.floor(samples.length * targetSampleRate / sourceSampleRate)
  const pcm = new Int16Array(outputLength)
  const sampleRatio = sourceSampleRate / targetSampleRate
  for (let index = 0; index < outputLength; index += 1) {
    const position = index * sampleRatio
    const lowerIndex = Math.floor(position)
    const upperIndex = Math.min(lowerIndex + 1, samples.length - 1)
    const fraction = position - lowerIndex
    const sample = samples[lowerIndex] * (1 - fraction) + samples[upperIndex] * fraction
    pcm[index] = Math.max(-1, Math.min(1, sample)) * (sample < 0 ? 32768 : 32767)
  }
  return pcm
}

const pcmToBase64 = (pcm) => {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

const base64ToBytes = (encoded) => {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export const guardLiveTranscriptScript = (text, responseLanguage = 'auto') => {
  if (!text) return ''
  if (/[\u0900-\u097F]/.test(text) && ['ur-PK', 'roman-urdu', 'pa-IN'].includes(responseLanguage)) {
    return ''
  }
  return text
}

export const resolveGeminiLiveFunctionCalls = async (functionCalls, onToolCall, onError = () => {}) => (
  Promise.all(functionCalls.map(async (functionCall) => {
    const { id, name } = functionCall
    if (typeof id !== 'string' || !id || typeof name !== 'string' || !name) {
      throw new Error('Gemini returned a shopping tool call without an id or name.')
    }
    try {
      const result = await onToolCall(name, functionCall.args || {})
      return { id, name, response: { result } }
    } catch (toolError) {
      const message = toolError.message || `The ${name} shopping action failed.`
      onError(message)
      return { id, name, response: { error: message } }
    }
  }))
)

export const startGeminiLiveVoice = async ({
  token,
  model,
  config,
  responseLanguage = 'auto',
  onStatus = () => {},
  onTranscript = () => {},
  onToolCall = async () => {
    throw new Error('Shopping tools are not available in this assistant session.')
  },
  onDevanagariTranscript = async () => {},
  onUserActivity = () => {},
  onError = () => {},
}) => {
  if (!token || !model || !config) throw new TypeError('Gemini Live session settings are incomplete.')
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not supported by this browser.')
  }

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext
  if (!AudioContextConstructor) throw new Error('Audio playback is not supported by this browser.')

  const microphone = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const audioContext = new AudioContextConstructor()
  const source = audioContext.createMediaStreamSource(microphone)
  const processor = audioContext.createScriptProcessor(PROCESSOR_BUFFER_SIZE, 1, 1)
  const silentOutput = audioContext.createGain()
  silentOutput.gain.value = 0
  const playbackNodes = new Set()
  let scheduledPlaybackEnd = 0
  let session = null
  let closed = false
  let transportOpen = false
  let transportFailed = false
  let muted = false
  let userActivityTimer = 0
  let userActivityActive = false

  const failTransport = (message) => {
    if (closed || transportFailed) return
    transportOpen = false
    transportFailed = true
    stopPlayback()
    if (userActivityActive) {
      window.clearTimeout(userActivityTimer)
      userActivityActive = false
      onUserActivity(false)
    }
    onError(message || 'Gemini Live connection failed.')
    onStatus('idle')
  }

  const stopPlayback = () => {
    scheduledPlaybackEnd = audioContext.currentTime
    for (const node of playbackNodes) {
      try {
        node.stop()
      } catch {
        // A node may have naturally ended between scheduling and interruption.
      }
      node.disconnect()
    }
    playbackNodes.clear()
  }

  const playPcmAudio = (encoded) => {
    const bytes = base64ToBytes(encoded)
    const sampleCount = Math.floor(bytes.byteLength / 2)
    if (!sampleCount) return
    const pcm = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const buffer = audioContext.createBuffer(1, sampleCount, OUTPUT_SAMPLE_RATE)
    const channel = buffer.getChannelData(0)
    for (let index = 0; index < sampleCount; index += 1) {
      channel[index] = pcm.getInt16(index * 2, true) / 32768
    }
    const node = audioContext.createBufferSource()
    node.buffer = buffer
    node.connect(audioContext.destination)
    const startAt = Math.max(audioContext.currentTime, scheduledPlaybackEnd)
    scheduledPlaybackEnd = startAt + buffer.duration
    playbackNodes.add(node)
    node.onended = () => {
      playbackNodes.delete(node)
      node.disconnect()
      if (!playbackNodes.size && !closed) onStatus('listening')
    }
    onStatus('speaking')
    node.start(startAt)
  }

  try {
    await audioContext.resume()
    const { GoogleGenAI } = await import('@google/genai')
    const ai = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: 'v1beta' },
    })
    session = await ai.live.connect({
      model,
      config,
      callbacks: {
        onopen: () => {
          if (closed) return
          transportOpen = true
          onStatus('listening')
        },
        onmessage: (message) => {
          if (closed || transportFailed) return
          const functionCalls = message.toolCall?.functionCalls || []
          if (functionCalls.length) {
            void resolveGeminiLiveFunctionCalls(functionCalls, onToolCall, onError).then((functionResponses) => {
              if (closed || transportFailed || !transportOpen || !session) return undefined
              try {
                return session.sendToolResponse({ functionResponses })
              } catch (sendError) {
                failTransport(sendError.message || 'Gemini Live could not receive the shopping result.')
                return undefined
              }
            }).catch((toolResponseError) => {
              failTransport(toolResponseError.message || 'Gemini could not receive the shopping result.')
            })
          }
          const serverContent = message.serverContent
          if (!serverContent) return
          if (serverContent.interrupted) {
            stopPlayback()
            onStatus('listening')
          }
          const inputText = serverContent.inputTranscription?.text
          if (inputText) {
            if (/[\u0900-\u097F]/.test(inputText) && ['ur-PK', 'roman-urdu', 'pa-IN'].includes(responseLanguage)) {
              void onDevanagariTranscript(inputText)
            } else {
              onTranscript('user', guardLiveTranscriptScript(inputText, responseLanguage))
            }
          }
          const outputText = serverContent.outputTranscription?.text
          if (outputText) onTranscript('assistant', outputText)
          for (const part of serverContent.modelTurn?.parts || []) {
            if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/pcm')) {
              playPcmAudio(part.inlineData.data)
            }
          }
          if (serverContent.turnComplete && !playbackNodes.size) onStatus('listening')
        },
        onerror: (event) => {
          failTransport(event.message || 'Gemini Live connection failed.')
        },
        onclose: () => {
          transportOpen = false
          if (!closed) {
            transportFailed = true
            stopPlayback()
            if (userActivityActive) {
              window.clearTimeout(userActivityTimer)
              userActivityActive = false
              onUserActivity(false)
            }
            onStatus('idle')
          }
        },
      },
    })

    processor.onaudioprocess = (event) => {
      if (closed || muted || transportFailed || !transportOpen || !session) return
      const samples = event.inputBuffer.getChannelData(0)
      let total = 0
      for (let index = 0; index < samples.length; index += 1) total += samples[index] ** 2
      const rms = Math.sqrt(total / samples.length)
      if (rms >= VOICE_ACTIVITY_THRESHOLD) {
        window.clearTimeout(userActivityTimer)
        if (!userActivityActive) {
          userActivityActive = true
          onUserActivity(true)
        }
        if (playbackNodes.size) stopPlayback()
        userActivityTimer = window.setTimeout(() => {
          userActivityActive = false
          onUserActivity(false)
        }, 350)
      }
      const pcm = resampleToPcm16(samples, audioContext.sampleRate)
      if (pcm.length) {
        try {
          const sendResult = session.sendRealtimeInput({
            audio: { data: pcmToBase64(pcm), mimeType: 'audio/pcm;rate=16000' },
          })
          sendResult?.catch?.((sendError) => {
            failTransport(sendError.message || 'Gemini Live could not receive microphone audio.')
          })
        } catch (sendError) {
          failTransport(sendError.message || 'Gemini Live could not receive microphone audio.')
        }
      }
    }
    source.connect(processor)
    processor.connect(silentOutput)
    silentOutput.connect(audioContext.destination)

    return {
      setMuted: (nextMuted) => {
        muted = Boolean(nextMuted)
        microphone.getAudioTracks().forEach((track) => {
          track.enabled = !muted
        })
        if (muted && userActivityActive) {
          window.clearTimeout(userActivityTimer)
          userActivityActive = false
          onUserActivity(false)
        }
        return muted
      },
      close: async () => {
        if (closed) return
        closed = true
        window.clearTimeout(userActivityTimer)
        if (userActivityActive) onUserActivity(false)
        stopPlayback()
        processor.onaudioprocess = null
        processor.disconnect()
        source.disconnect()
        silentOutput.disconnect()
        microphone.getTracks().forEach((track) => track.stop())
        try {
          session?.close()
        } catch (closeError) {
          console.warn('Gemini Live transport could not close cleanly.', closeError)
        }
        if (audioContext.state !== 'closed') await audioContext.close()
      },
    }
  } catch (error) {
    closed = true
    window.clearTimeout(userActivityTimer)
    processor.disconnect()
    source.disconnect()
    silentOutput.disconnect()
    microphone.getTracks().forEach((track) => track.stop())
    if (audioContext.state !== 'closed') await audioContext.close()
    throw error
  }
}
