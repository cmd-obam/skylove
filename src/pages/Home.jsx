import Hero from '@/components/sections/Hero'
import HomeWelcome from '@/components/sections/HomeWelcome'
import HomeWorship from '@/components/sections/HomeWorship'
import HomeStory from '@/components/sections/HomeStory'
import Gallery from '@/components/sections/Gallery'
import HomeLocation from '@/components/sections/HomeLocation'
import ChristmasPromoPopup from '@/components/home/ChristmasPromoPopup'

function Home() {
  return (
    <>
      <ChristmasPromoPopup />
      <Hero />
      <HomeWelcome />
      <HomeWorship />
      <HomeStory />
      <Gallery />
      <HomeLocation />
    </>
  )
}

export default Home
