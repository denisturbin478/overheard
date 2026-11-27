import '@fontsource/doto/500.css'
import '@fontsource/doto/700.css'
import '@fontsource/doto/900.css'
import { useEffect, useState } from 'react'
import { continueRender, delayRender } from 'remotion'

const FACES = ['500 40px Doto', '700 40px Doto', '900 40px Doto']

/** Holds the render until the dot-matrix face is ready in every weight used. */
export function useFonts(): boolean {
  const [ready, setReady] = useState(false)
  const [handle] = useState(() => delayRender('fonts'))
  useEffect(() => {
    Promise.all(FACES.map(face => document.fonts.load(face, 'Aaéèàçûœ’“” 0123'))).then(() => {
      setReady(true)
      continueRender(handle)
    })
  }, [handle])
  return ready
}
