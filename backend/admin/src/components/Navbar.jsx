import PropTypes from "prop-types";
import { assets } from "../assets/assets"
import { storefrontUrl } from "../config";

const Navbar = ({setToken}) => {
  return (
    <div className='flex items-center py-2 px-[4%] justify-between'>
      <img className='w-[max(10%,80px)]' src={assets.logo} alt="NEVER"/>
      <div className="flex items-center gap-4">
        <a className="text-sm underline" href={storefrontUrl}>View storefront</a>
        <button onClick={()=> setToken('')} className='bg-gray-600 text-white px-5 py-2 sm:px-7 sm:py-2 rounded-full'>Sign out</button>
      </div>
    </div>
  )
}

Navbar.propTypes = { setToken: PropTypes.func.isRequired };

export default Navbar
