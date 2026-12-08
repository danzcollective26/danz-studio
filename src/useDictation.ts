import { useCallback, useEffect, useRef, useState } from 'react'

// Dictado con el reconocimiento de voz del navegador (gratis). Si el navegador no
// lo ofrece, el botón no aparece y se puede usar el micrófono del teclado.
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>; resultIndex: number }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}
type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const recognition = useRef<Recognition | null>(null)
  const callback = useRef(onText)
  callback.current = onText
  const Ctor = recognitionCtor()

  useEffect(() => () => recognition.current?.stop(), [])

  const toggle = useCallback(() => {
    if (!Ctor) return
    if (listening) {
      recognition.current?.stop()
      return
    }
    const instance = new Ctor()
    instance.lang = 'es-ES'
    instance.continuous = true
    instance.interimResults = false
    instance.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) callback.current(result[0].transcript.trim())
      }
    }
    instance.onend = () => setListening(false)
    instance.onerror = () => setListening(false)
    recognition.current = instance
    instance.start()
    setListening(true)
  }, [Ctor, listening])

  return { supported: Boolean(Ctor), listening, toggle }
}
