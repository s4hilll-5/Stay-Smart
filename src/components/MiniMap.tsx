import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';

const pin = L.divIcon({
  className: '',
  html: '<div class="ss-pin" style="width:28px;height:28px;background:#1B2559"><svg width="14" height="14" viewBox="0 0 24 24" fill="#F5A524"><path d="M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

export default function MiniMap({ lat, lng, zoom = 14 }: { lat: number; lng: number; zoom?: number }) {
  return (
    <MapContainer center={[lat, lng]} zoom={zoom} scrollWheelZoom={false} className="h-full w-full" attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <Marker position={[lat, lng]} icon={pin} />
    </MapContainer>
  );
}
