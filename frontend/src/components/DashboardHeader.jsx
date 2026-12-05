import Navbar from "./Navbar";

/**
 * Compatibility wrapper preserving existing DashboardHeader imports across pages.
 */
const DashboardHeader = (props) => <Navbar {...props} />;

export default DashboardHeader;
