import { Link } from 'react-router-dom'
import Hero from '../components/Hero'
import LatestCollection from '../components/LatestCollection'
import BestSeller from '../components/BestSeller'
import OurPolicy from '../components/OurPolicy'

const Home = () => {
  return (
    <div>
      <Hero/>
      <nav aria-label="Shop clothing by department" className="mt-6 grid grid-cols-3 gap-2 sm:gap-4">
        {["Women", "Men", "Kids"].map((department) => (
          <Link key={department} className="border border-stone-200 bg-stone-50 px-3 py-4 text-center font-medium hover:bg-stone-100"
            to={"/collection?category=" + department}>{department}</Link>
        ))}
      </nav>
      <LatestCollection/>
      <BestSeller/>
      <OurPolicy/>
    </div>
  )
}

export default Home

