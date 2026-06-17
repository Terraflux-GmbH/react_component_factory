// Each page is a 1:1 mapping of the actual page defined in the Figma File. Starting from name to the actual implementation is inspired from the Figma file. This page itself is a collection of component rendered using layouts. For the whole app we keep a sets of common layouts considering various device form factors. Each layout view is done for multiple form factors - desktop, tablet and mobile. The components are then rendered within these layouts. This allows us to have a consistent structure across the app and also gives us the flexibility to customize the components for different regions if needed. The pages are designed to be global but the components within them can be customized based on the region using the regional resolver. This design allows us to have a global structure while still providing the flexibility to customize the user experience for different regions.

import { useNavigate } from 'react-router-dom';
import StandardLayout from '../layouts/StandardLayout';
import Header from '../components/Header/Header';
import Footer from '../components/Footer/Footer';
import Hero from '../components/Hero/Hero';
import Feature from '../components/Feature/Feature';

function Home() {
  const navigate = useNavigate();

  // Header callbacks
  const handleLogin = () => navigate('/login');
  const handleSignup = () => navigate('/signup');

  // Hero callbacks
  const handleHeroPrimary = () => navigate('/signup');
  const handleHeroSecondary = () => navigate('/demo');

  // Feature callbacks
  const handleLearnMore = (itemIndex: number) => {
    const routes = [
      '/products/overview',
      '/products/destinations',
      '/products/optimize',
    ];
    navigate(routes[itemIndex]);
  };

  // Footer callbacks
  const handleHelp = () => navigate('/support');

  return (
    <StandardLayout
      header={
        <Header
          onLogin={handleLogin}
          onSignup={handleSignup}
        />
      }
      items={[
        <Hero
          key="hero"
          onPrimary={handleHeroPrimary}
          onSecondary={handleHeroSecondary}
        />,
        <Feature
          key="feature"
          onLearnMore={handleLearnMore}
        />,
      ]}
      footer={
        <Footer
          onHelpClick={handleHelp}
        />
      }
    />
  );
}

export default Home;
