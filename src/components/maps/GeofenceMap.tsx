import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapOfficeMarker {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isSelected?: boolean;
}

interface GeofenceMapProps {
  offices: MapOfficeMarker[];
  userPosition?: { lat: number; lng: number; accuracy?: number } | null;
  heightClass?: string;
  onSelectOffice?: (id: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
}

export const GeofenceMap: React.FC<GeofenceMapProps> = ({
  offices,
  userPosition,
  heightClass = 'h-[300px]',
  onSelectOffice,
  onMapClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const center: [number, number] = offices[0]
      ? [offices[0].latitude, offices[0].longitude]
      : [-6.2088, 106.8229];

    const map = L.map(containerRef.current, {
      center,
      zoom: 16,
      zoomControl: true,
    });

    // Try several free, no-API-key tile providers in order. If one is blocked on
    // the user's network (common "access blocked" cause), fall back to the next.
    const tileProviders: Array<{ url: string; attribution: string; maxZoom?: number; subdomains?: string }> = [
      {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      },
      {
        url: 'https://{s}.tiles.openstreetmap.de/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
        subdomains: 'abc',
      },
      {
        url: 'https://{s}.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 20,
        subdomains: 'abcd',
      },
      {
        url: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
        attribution: '&copy; Google',
        maxZoom: 19,
        subdomains: 'mt0mt1mt2mt3',
      },
    ];

    // Only roll to the next provider when a burst of tiles fails (a provider is
    // blocked), not when an occasional single tile 404s.
    let tileErrors = 0;
    let rollTimer: number = 0;

    const attachTile = (idx: number): void => {
      if (idx >= tileProviders.length) return;
      const cfg = tileProviders[idx];
      const layer = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      });

      const onError = () => {
        tileErrors += 1;
        window.clearTimeout(rollTimer);
        rollTimer = window.setTimeout(() => {
          if (tileErrors >= 4) {
            tileErrors = 0;
            layer.off('tileerror', onError);
            if (map.hasLayer(layer)) map.removeLayer(layer);
            attachTile(idx + 1);
          } else {
            tileErrors = 0;
          }
        }, 1200);
      };
      layer.on('tileerror', onError);
      layer.addTo(map);
    };
    attachTile(0);

    // Neutral background so geofence circles and markers stay visible even if
    // every tile provider is blocked on the user's network.
    const containerEl = containerRef.current;
    containerEl.style.backgroundColor = '#E6F0EE';

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Fix cases where the container had zero size when the map was initialised
    // (e.g. inside a lazily-mounted/spinner subtree), which otherwise leaves the
    // map blank. Re-invalidate on window resize too.
    const invalidate = () => map.invalidateSize();
    window.setTimeout(invalidate, 250);
    window.addEventListener('resize', invalidate);
    map.on('load', invalidate);

    if (onMapClick) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onMapClick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    return () => {
      window.clearTimeout(rollTimer);
      map.remove();
      window.removeEventListener('resize', invalidate);
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-draw office markers, geofence circles & user position dynamically
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    for (const office of offices) {
      const center: [number, number] = [office.latitude, office.longitude];
      bounds.push(center);

      const circle = L.circle(center, {
        radius: office.radiusMeters,
        color: office.isSelected ? '#FF7A45' : '#0B4F4A',
        weight: office.isSelected ? 2.5 : 2,
        fillColor: office.isSelected ? '#FF7A45' : '#0B4F4A',
        fillOpacity: 0.14,
      }).addTo(group);

      const marker = L.circleMarker(center, {
        radius: 8,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: office.isSelected ? '#FF7A45' : '#0B4F4A',
        fillOpacity: 1,
      }).addTo(group);

      marker.bindTooltip(`${office.name} (radius ${office.radiusMeters} m)`, {
        direction: 'top',
      });

      if (onSelectOffice) {
        circle.on('click', () => onSelectOffice(office.id));
        marker.on('click', () => onSelectOffice(office.id));
      }
    }

    if (userPosition) {
      const uCenter: [number, number] = [userPosition.lat, userPosition.lng];
      bounds.push(uCenter);

      if (userPosition.accuracy && userPosition.accuracy > 0) {
        L.circle(uCenter, {
          radius: Math.min(userPosition.accuracy, 500),
          color: '#15803D',
          weight: 1,
          dashArray: '4 4',
          fillColor: '#15803D',
          fillOpacity: 0.1,
        }).addTo(group);
      }

      L.circleMarker(uCenter, {
        radius: 7,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#15803D',
        fillOpacity: 1,
      })
        .bindTooltip('Posisi Anda')
        .addTo(group);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 16);
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 17 });
    }
  }, [offices, userPosition, onSelectOffice]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-[14px] overflow-hidden border border-garis ${heightClass}`}
      aria-label="Peta radius kantor"
    />
  );
};

export default GeofenceMap;
