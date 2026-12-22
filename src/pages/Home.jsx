import Hero from '@/components/sections/Hero'
import HomeWelcome from '@/components/sections/HomeWelcome'
import HomeWorship from '@/components/sections/HomeWorship'
import HomeStory from '@/components/sections/HomeStory'
import Gallery from '@/components/sections/Gallery'
import HomeLocation from '@/components/sections/HomeLocation'
import HomePromoPopups from '@/components/home/HomePromoPopups'

function Home() {
  return (
    <>
      <HomePromoPopups />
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
