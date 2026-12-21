import { useThree } from '@react-three/fiber'
import { useAppStore, useReducedMotion } from '../../../lib/store'
import { AnimatedWater } from './AnimatedWater'
import { Birds } from './Birds'
import { Clouds } from './Clouds'
import { Smoke } from './Smoke'
import { Sparkles } from './Sparkles'

/**
 * Lapisan kehidupan pulau: air bergerak, buih pantai, awan melayang,
 * burung berputar, asap cerobong, dan percikan kristal.
 * Semua animasi berjalan lewat ref/shader di useFrame; di layar sempit
 * jumlah partikel dan awan dikurangi. prefers-reduced-motion menghentikan
 * seluruh gerakan (scene statis).
 */
export function AmbientLife() {
  const reducedMotion = useReducedMotion()
  const night = useAppStore((state) => state.theme === 'night')
  const width = useThree((state) => state.size.width)
  const narrow = width < 640

  return (
    <group>
      <AnimatedWater reducedMotion={reducedMotion} night={night} />
      <Clouds reducedMotion={reducedMotion} narrow={narrow} />
      <Birds reducedMotion={reducedMotion} />
      <Smoke reducedMotion={reducedMotion} narrow={narrow} />
      <Sparkles reducedMotion={reducedMotion} narrow={narrow} />
    </group>
  )
}
