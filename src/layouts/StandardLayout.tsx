// Header + Center List + Footer

// This is a standard layout component which consists of Header + Center + Footer. The Centre here is a list of components rendered in a specific order. This layout is used in the Home page and can be used in other pages as well. The components rendered in the center are based on the Figma file and are designed to be global. However, the components themselves can be customized based on the region using the regional resolver. This design allows us to have a global structure while still providing the flexibility to customize the user experience for different regions. 

// The component carry there own CSS and appearances the layout act as a placement for those components and also using the media queries to make sure the components are placed correctly based on the device form factor. The layout itself is global but the components within it can be customized based on the region using the regional resolver. This design allows us to have a global structure while still providing the flexibility to customize the user experience for different regions.

// StandardLayout.tsx

import React from 'react';
import styles from '../styles/StandardLayout.module.css';

interface StandardLayoutProps {
  header: React.ReactNode;
  items: React.ReactNode[];
  footer: React.ReactNode;
}

function StandardLayout({ header, items, footer }: StandardLayoutProps) {
  return (
    <div className={styles.container}>
      <div className={styles.header}>{header}</div>

      <main className={styles.body}>
        {items.map((item, index) => (
          <div key={index}>{item}</div>
        ))}
      </main>

      <div className={styles.footer}>{footer}</div>
    </div>
  );
}

export default StandardLayout;
