export const PORT_HUBS = [
  { name: 'ROTTERDAM', code: 'NLRTM', lat: 51.92, lon: 4.48, region: 'North Sea Gateway' },
  { name: 'LAGOS', code: 'NGLOS', lat: 6.45, lon: 3.39, region: 'West Africa Hub' },
  { name: 'SANTOS', code: 'BRSSZ', lat: -23.96, lon: -46.33, region: 'South Atlantic Terminal' },
  { name: 'SINGAPORE', code: 'SGSIN', lat: 1.29, lon: 103.85, region: 'Malacca Strait Relay' },
];

export const ROUTE_CORRIDORS = [
  { from: 0, to: 1, label: 'NLRTM → NGLOS' },
  { from: 0, to: 2, label: 'NLRTM → BRSSZ' },
  { from: 1, to: 2, label: 'NGLOS → BRSSZ' },
  { from: 0, to: 3, label: 'NLRTM → SGSIN' },
];

export const NAV_ITEMS = [
  { id: 'top', label: 'Network', href: '#top' },
  { id: 'about', label: 'Performance', href: '#about' },
  { id: 'services', label: 'Services', href: '#services' },
  { id: 'contact', label: 'Contact', href: '#contact' },
];
