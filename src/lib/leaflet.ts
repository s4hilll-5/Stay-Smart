import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// leaflet.markercluster expects a global `L`. This module runs before it is imported.
(window as unknown as { L: typeof L }).L = L;

export default L;
