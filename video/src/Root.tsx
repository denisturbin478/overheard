import { Composition } from 'remotion'
import { Demo } from './Demo'
import { FPS, H, W } from './theme'
import { TOTAL } from './timeline'

export const Root = () => <Composition id="Demo" component={Demo} durationInFrames={TOTAL} fps={FPS} width={W} height={H} />
