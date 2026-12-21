import { useThree } from '@react-three/fiber'
import { useAppStore, useMotionEnabled } from '../../../lib/store'
import { AnimatedWater } from './AnimatedWater'
import { Birds } from './Birds'
import { Butterflies } from './Butterflies'
import { Clouds } from './Clouds'
import { Fireflies } from './Fireflies'
import { Leaves } from './Leaves'
import { SeaLife } from './SeaLife'
import { Smoke } from './Smoke'
import { Sparkles } from './Sparkles'

/**
 * Lapisan kehidupan pulau: air bergerak, buih pantai, awan melayang
 * beserta bayangannya, dua kawanan burung, kupu-kupu, daun jatuh,
 * asap cerobong, percikan kristal, dan kunang-kunang di Atlas Malam.
 * Semua animasi berjalan lewat ref/shader di useFrame; di layar sempit
 * jumlah partikel dan awan dikurangi. Gerakan berhenti total saat
 * pengaturan "Gerakan pulau" mati (atau perangkat meminta reduced-motion
 * pada mode Otomatis).
 */
export function AmbientLife() {
  const motionEnabled = useMotionEnabled()
  const night = useAppStore((state) => state.theme === 'night')
  const width = useThree((state) => state.size.width)
  const narrow = width < 640

  return (
    <group>
      <AnimatedWater motionEnabled={motionEnabled} night={night} />
      <SeaLife motionEnabled={motionEnabled} />
      <Clouds motionEnabled={motionEnabled} narrow={narrow} />
      <Birds motionEnabled={motionEnabled} />
      <Butterflies motionEnabled={motionEnabled} />
      <Leaves motionEnabled={motionEnabled} narrow={narrow} />
      <Smoke motionEnabled={motionEnabled} narrow={narrow} />
      <Sparkles motionEnabled={motionEnabled} narrow={narrow} />
      {night && <Fireflies motionEnabled={motionEnabled} narrow={narrow} />}
    </group>
  )
}
