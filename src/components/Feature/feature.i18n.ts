const featureKeys = {
  label: 'feature.label',
  heading: 'feature.heading',
  subtitle: 'feature.subtitle',
  items: {
    planning: {
      title: 'feature.items.planning.title',
      description: 'feature.items.planning.description',
      cta: 'feature.items.planning.cta',
    },
    destinations: {
      title: 'feature.items.destinations.title',
      description: 'feature.items.destinations.description',
      cta: 'feature.items.destinations.cta',
    },
    optimize: {
      title: 'feature.items.optimize.title',
      description: 'feature.items.optimize.description',
      cta: 'feature.items.optimize.cta',
    },
  },
} as const;

export default featureKeys;
